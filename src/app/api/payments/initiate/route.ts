// src/app/api/payments/initiate/route.ts
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentUserWithRole } from '@/lib/auth';
import { processPayment, type PaymentResult } from '@/services/paymentService';
import { addDonationToCampaignService, getCampaignByIdService } from '@/services/campaignService';
import { generateAutomatedReceipt } from '@/ai/flows/generate-receipt';
import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import type { Donation, RecurringDonationDetails } from '@/lib/types';
import { sendKafkaMessage, KAFKA_TOPIC_PAYMENT_EVENTS, publishRabbitMQMessage, RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_PAYMENT_CONFIRMED } from '@/lib/messageBroker';
import { sendDonationReceiptNotification } from '@/services/notificationService';
import { findUserByIdService } from '@/services/userService';


const logAuditApi = (
  actorId: string | null,
  actorRole: string,
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'INITIATED',
  entityType?: string,
  entityId?: string,
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorId: actorId || 'anonymous_or_system_api',
    actorRole,
    action: `PAYMENT_ORCHESTRATOR_API_${action}`,
    status,
    entityType,
    entityId,
    details,
    apiEndpoint: '/api/payments/initiate',
  };
  console.info(`[AUDIT_TRAIL_API] ${JSON.stringify(logEntry)}`);
};

const RecurringDonationDetailsSchema = z.object({
  frequency: z.enum(["weekly", "monthly"]),
  nextDonationDate: z.string().optional(),
  endDate: z.string().optional(),
  status: z.enum(["active", "paused", "cancelled", "completed"]).optional(),
}).optional();

const InitiatePaymentSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."),
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.string().min(3, "Payment method is required."),
  recurringDetails: RecurringDonationDetailsSchema,
  donorId: z.string().optional(), // Added donorId for registered users
});
type InitiatePaymentInput = z.infer<typeof InitiatePaymentSchema>;

/**
 * @openapi
 * /api/payments/initiate:
 *   post:
 *     summary: Initiate a new payment for a campaign.
 *     description: Processes a payment request, interacts with the payment gateway, records the donation, and sends notifications.
 *     tags:
 *       - Payments
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/InitiatePaymentInput'
 *     responses:
 *       '201':
 *         description: Payment successfully initiated and donation recorded.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/InitiatePaymentResponse'
 *       '400':
 *         description: Invalid request body or payment data.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Unauthorized (though this endpoint might be public or semi-public depending on auth strategy for donations).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: Campaign not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Server error during payment processing or donation recording.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function POST(request: NextRequest) {
  const { user, role } = await getCurrentUserWithRole();
  logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT_ATTEMPT', 'INITIATED', 'payment_initiation');

  let rawInput;
  try {
    rawInput = await request.json();
  } catch (error) {
    logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', undefined, { reason: 'Invalid JSON body'});
    // In a production system, this error might trigger an alert via a monitoring system.
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const validationResult = InitiatePaymentSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', undefined, { reason: 'Validation failed', errors: errorDetails });
    // In a production system, persistent validation failures might trigger an alert.
    return NextResponse.json({ success: false, error: 'Invalid payment data.', details: errorDetails }, { status: 400 });
  }
  const input = validationResult.data;

  const targetCampaign = await getCampaignByIdService(input.campaignId);
  if (!targetCampaign) {
    logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', input.campaignId, { reason: 'Campaign not found' });
    return NextResponse.json({ success: false, error: 'Campaign not found.' }, { status: 404 });
  }

  try {
    const paymentResult = await processPayment(
      input.paymentMethod,
      input.amount,
      input.currency,
      input.donorName,
      targetCampaign.name,
      undefined, // Assuming phoneNumber might be part of donor KYC/profile if needed, or direct input for some methods
      !!input.recurringDetails
    );

    const donationStatus = paymentResult.success ? (paymentResult.message?.toLowerCase().includes("waiting for confirmation") || paymentResult.message?.toLowerCase().includes("prompt has been sent") ? 'pending' : 'succeeded') : 'failed';

    if (!paymentResult.transactionId && donationStatus !== 'failed') {
      logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', input.campaignId, { reason: 'Payment processing failed to return a transaction ID', paymentError: paymentResult.error });
      // This is a critical error if payment was supposedly successful but no TX ID.
      // In a production system, this error would trigger an immediate alert.
      return NextResponse.json({ success: false, error: paymentResult.error || 'Payment processing failed to return a transaction ID.' }, { status: 500 });
    }

    const donationDate = new Date();
    let receiptImage = "https://picsum.photos/seed/defaultreceipt/300/450";
    if (donationStatus === 'succeeded') {
      try {
        const receiptInputGen = {
          donorName: input.donorName,
          amount: input.amount,
          campaignName: targetCampaign.name,
          transactionId: paymentResult.transactionId || 'N/A',
          date: donationDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
        };
        const receiptOutput = await generateAutomatedReceipt(receiptInputGen);
        if (receiptOutput.receiptImage) {
          receiptImage = receiptOutput.receiptImage;
        }
      } catch (receiptError: any) {
        console.error("[API_INITIATE_PAYMENT_ERROR] Error generating AI receipt:", { errorMessage: receiptError.message, transactionId: paymentResult.transactionId });
        // Log this error. Non-critical for payment processing, but should be monitored.
      }
    }

    const fees = paymentResult.fees !== undefined && paymentResult.fees !== null ? paymentResult.fees : Math.round(input.amount * 0.025);
    const netAmount = input.amount - fees;

    const donationDataForService: Omit<Donation, 'id'> = { // campaignId will be added by the service
      donorId: input.donorId || user?.id, // Use input.donorId if provided, else logged-in user
      donorName: input.donorName,
      amount: input.amount,
      fees: fees,
      netAmount: netAmount,
      status: donationStatus,
      transactionId: paymentResult.transactionId || `FAILED_${Date.now()}`,
      paymentMethod: input.paymentMethod,
      date: donationDate.toISOString(),
      receiptImage: receiptImage,
      currency: input.currency,
      paymentGatewayReference: paymentResult.paymentGatewayReference,
      recurringDetails: input.recurringDetails,
      reconciliationStatus: donationStatus === 'succeeded' ? 'unreconciled' : undefined,
      campaignId: input.campaignId, // Pass campaignId to service
      suspiciousActivityLog: (paymentResult as any).suspiciousActivityLog, // Capture AML log
    };

    const savedDonation = await addDonationToCampaignService(input.campaignId, donationDataForService);
    if (!savedDonation) {
      logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT_DB_SAVE', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Failed to save donation via service' });
      // Critical error: Payment processed but donation not saved. Needs immediate alerting.
      return NextResponse.json({ success: false, error: 'Failed to save donation details.' }, { status: 500 });
    }

    // Publish payment event
    const eventType = savedDonation.status === 'succeeded' ? 'PaymentSucceeded' :
                      savedDonation.status === 'pending' ? 'PaymentPending' : 'PaymentFailed';
    const paymentEventPayload = {
      eventType,
      timestamp: new Date().toISOString(),
      payload: {
        donationId: savedDonation.id,
        campaignId: savedDonation.campaignId,
        donorId: savedDonation.donorId,
        donorName: savedDonation.donorName,
        amount: savedDonation.amount,
        netAmount: savedDonation.netAmount,
        currency: savedDonation.currency,
        paymentMethod: savedDonation.paymentMethod,
        transactionId: savedDonation.transactionId,
        status: savedDonation.status,
        suspiciousActivityLog: savedDonation.suspiciousActivityLog, // Include in event
        paymentResult, // Include original payment gateway result for more context
      }
    };
    // Send to Kafka
    await sendKafkaMessage(KAFKA_TOPIC_PAYMENT_EVENTS, [{ value: JSON.stringify(paymentEventPayload) }]);
    // Send to RabbitMQ (example, choose one or both based on architecture)
    await publishRabbitMQMessage(RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_PAYMENT_CONFIRMED, paymentEventPayload);


    if (savedDonation.status === 'succeeded') {
        const donorProfile = savedDonation.donorId ? await findUserByIdService(savedDonation.donorId) : null;
        await sendDonationReceiptNotification(savedDonation, targetCampaign, donorProfile);
    }
    
    // Handle WhatsApp notifications if applicable (copied from makeDonationAction - should be refactored to be event-driven if using message queue fully)
    // For now, direct call remains for immediate user feedback
    if (donationStatus === 'succeeded' && !savedDonation.suspiciousActivityLog) { // Only send if not suspicious
      if (targetCampaign.isGroupOnly && targetCampaign.whatsAppGroupId && targetCampaign.sendDonationUpdatesToGroup) {
        const updateMessage = `🎉 New donation for "${targetCampaign.name}"!\nAmount: ${input.amount} ${input.currency}\nFrom: ${input.donorName}\nThank you for your support! 🙏`;
        try {
          await sendWhatsAppMessage({ phoneNumber: targetCampaign.whatsAppGroupId, message: updateMessage });
        } catch (notificationError: any) {
          console.error(`[API_INITIATE_PAYMENT_ERROR] Failed to send WhatsApp donation update to group ${targetCampaign.whatsAppGroupId}:`, notificationError.message);
          // Log this error, potentially alert if WhatsApp notifications are critical.
        }
      }
      // Goal reached notification
      const updatedCampaignAfterDonation = await getCampaignByIdService(input.campaignId); // Fetch latest state
      if (updatedCampaignAfterDonation && updatedCampaignAfterDonation.currentAmount >= updatedCampaignAfterDonation.goalAmount && (updatedCampaignAfterDonation.currentAmount - netAmount) < updatedCampaignAfterDonation.goalAmount) {
        if (targetCampaign.isGroupOnly && targetCampaign.whatsAppGroupId) {
          const goalMessage = `🎉🎉 Goal Reached for "${targetCampaign.name}"! 🎉🎉\nAmazing news! The campaign has reached its fundraising goal of ${targetCampaign.goalAmount} ${targetCampaign.currency}. Thank you to everyone who contributed!`;
          try {
            await sendWhatsAppMessage({ phoneNumber: targetCampaign.whatsAppGroupId, message: goalMessage });
          } catch (notificationError: any) {
             console.error(`[API_INITIATE_PAYMENT_ERROR] Failed to send WhatsApp goal reached update to group ${targetCampaign.whatsAppGroupId}:`, notificationError.message);
          }
        }
      }
    } else if (savedDonation.suspiciousActivityLog) {
        console.info(`[API_INITIATE_PAYMENT_INFO] WhatsApp updates skipped for donation ${savedDonation.id} due to AML flag.`);
    }
     // Handle recurring donation creation notification (simplified)
    if (savedDonation.recurringDetails && savedDonation.recurringDetails.status === 'active') {
        const donorMessage = `Thank you for setting up a ${savedDonation.recurringDetails.frequency} recurring donation of ${savedDonation.amount} ${savedDonation.currency} to "${targetCampaign.name}". Your next donation is scheduled for ${new Date(savedDonation.recurringDetails.nextDonationDate!).toLocaleDateString()}.`;
        console.log(`[API_INITIATE_PAYMENT_INFO] Recurring donation setup notification (simulated): ${donorMessage}`);
    }


    logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT', 'SUCCESS', 'donation', savedDonation.transactionId, { campaignId: input.campaignId, amount: input.amount, finalStatus: donationStatus, amlFlag: !!savedDonation.suspiciousActivityLog });
    return NextResponse.json({ success: true, donation: savedDonation, paymentResult }, { status: 201 });

  } catch (error: any) {
    logAuditApi(user?.id || null, role, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', input.campaignId, { reason: 'Server error', error: error.message, stack: error.stack });
    // In a production system, this error would trigger an alert via a monitoring system.
    
    // Publish PaymentFailed event
    const paymentFailedEvent = {
      eventType: 'PaymentFailedGlobal',
      timestamp: new Date().toISOString(),
      payload: {
        campaignId: input.campaignId,
        donorName: input.donorName,
        amount: input.amount,
        currency: input.currency,
        paymentMethod: input.paymentMethod,
        error: error.message,
      }
    };
    await sendKafkaMessage(KAFKA_TOPIC_PAYMENT_EVENTS, [{ value: JSON.stringify(paymentFailedEvent) }]);
    // await publishRabbitMQMessage(RABBITMQ_EXCHANGE_MAIN, 'payment.failed', paymentFailedEvent);


    return NextResponse.json({ success: false, error: `Server error: ${error.message}` }, { status: 500 });
  }
}
