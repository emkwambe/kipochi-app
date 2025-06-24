
// src/app/api/payments/initiate/route.ts
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentUserWithRole } from '@/lib/auth';
import { processPayment, type PaymentResult } from '@/services/paymentService';
import { campaignService } from '@/services/campaignService';
import { userService } from '@/services/userService';
import { sendKafkaMessage, KAFKA_TOPIC_PAYMENT_EVENTS, publishRabbitMQMessage, RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_PAYMENT_CONFIRMED } from '@/lib/messageBroker';
import { sendDonationReceiptNotification } from '@/services/notificationService';
import type { Donation, RecurringDonationDetails } from '@/lib/types';

// Using Prisma generated types for validation where appropriate
import { PaymentMethod as PrismaPaymentMethod, RecurringFrequency as PrismaRecurringFrequency } from '@prisma/client';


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
  frequency: z.nativeEnum(PrismaRecurringFrequency),
}).optional();

const InitiatePaymentSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."),
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.nativeEnum(PrismaPaymentMethod),
  recurringDetails: RecurringDonationDetailsSchema,
  donorId: z.string().optional(),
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
  logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT_ATTEMPT', 'INITIATED', 'payment_initiation');

  let rawInput;
  try {
    rawInput = await request.json();
  } catch (error) {
    logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', undefined, { reason: 'Invalid JSON body'});
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const validationResult = InitiatePaymentSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', undefined, { reason: 'Validation failed', errors: errorDetails });
    return NextResponse.json({ success: false, error: 'Invalid payment data.', details: errorDetails }, { status: 400 });
  }
  const input = validationResult.data;

  const targetCampaign = await campaignService.getById(input.campaignId);
  if (!targetCampaign) {
    logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', input.campaignId, { reason: 'Campaign not found' });
    return NextResponse.json({ success: false, error: 'Campaign not found.' }, { status: 404 });
  }

  try {
    const paymentResult = await processPayment(
      input.paymentMethod,
      input.amount,
      input.currency,
      input.donorName,
      targetCampaign.name,
      input.campaignId,
      undefined, // phoneNumber is not in the schema anymore, it's handled by payment rails if needed
      !!input.recurringDetails
    );

    const donationStatus: Donation['status'] = paymentResult.success ? (paymentResult.message?.toLowerCase().includes("waiting for confirmation") || paymentResult.message?.toLowerCase().includes("prompt has been sent") ? 'pending' : 'succeeded') : 'failed';

    if (!paymentResult.transactionId && donationStatus !== 'failed') {
      logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', input.campaignId, { reason: 'Payment processing failed to return a transaction ID', paymentError: paymentResult.error });
      return NextResponse.json({ success: false, error: paymentResult.error || 'Payment processing failed to return a transaction ID.' }, { status: 500 });
    }

    const fees = paymentResult.fees !== undefined && paymentResult.fees !== null ? paymentResult.fees : Math.round(input.amount * 0.025);
    const netAmount = input.amount - fees;

    const donationDataForService: Omit<Donation, 'id' | 'date'> = {
      donorId: input.donorId || user?.id,
      donorName: input.donorName,
      amount: input.amount,
      fees: fees,
      netAmount: netAmount,
      status: donationStatus,
      transactionId: paymentResult.transactionId || `FAILED_${Date.now()}`,
      paymentMethod: input.paymentMethod,
      currency: input.currency,
      paymentGatewayReference: paymentResult.paymentGatewayReference,
      recurringDetails: input.recurringDetails,
      reconciliationStatus: donationStatus === 'succeeded' ? 'unreconciled' : undefined,
      campaignId: input.campaignId,
      suspiciousActivityLog: (paymentResult as any).suspiciousActivityLog,
    };

    const savedDonation = await campaignService.addDonation(input.campaignId, donationDataForService);
    if (!savedDonation) {
      logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT_DB_SAVE', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Failed to save donation via service' });
      return NextResponse.json({ success: false, error: 'Failed to save donation details.' }, { status: 500 });
    }

    const eventType = savedDonation.status === 'succeeded' ? 'PaymentSucceeded' :
                      savedDonation.status === 'pending' ? 'PaymentPending' : 'PaymentFailed';
    const paymentEventPayload = {
      eventType,
      timestamp: new Date().toISOString(),
      payload: { ...savedDonation, paymentResult }
    };
    await sendKafkaMessage(KAFKA_TOPIC_PAYMENT_EVENTS, [{ value: JSON.stringify(paymentEventPayload) }]);
    await publishRabbitMQMessage(RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_PAYMENT_CONFIRMED, paymentEventPayload);


    if (savedDonation.status === 'succeeded') {
        const donorProfile = savedDonation.donorId ? await userService.getById(savedDonation.donorId) : null;
        await sendDonationReceiptNotification(savedDonation, targetCampaign, donorProfile);
    }

    if (savedDonation.status === 'succeeded' && !savedDonation.suspiciousActivityLog) {
      if (targetCampaign.isGroupOnly && targetCampaign.whatsAppGroupId && targetCampaign.sendDonationUpdatesToGroup) {
        const updateMessage = `🎉 New donation for "${targetCampaign.name}"!\nAmount: ${input.amount} ${input.currency}\nFrom: ${input.donorName}\nThank you for your support! 🙏`;
        try {
          await sendWhatsAppMessage({ phoneNumber: targetCampaign.whatsAppGroupId, message: updateMessage });
        } catch (notificationError: any) {
          console.error(`[API_INITIATE_PAYMENT_ERROR] Failed to send WhatsApp donation update to group ${targetCampaign.whatsAppGroupId}:`, notificationError.message);
        }
      }
      // Check if goal is reached after this donation
      const updatedCampaignAfterDonation = await campaignService.getById(input.campaignId);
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
    
    if (savedDonation.recurringDetails && savedDonation.recurringDetails.status === 'active') {
        const donorMessage = `Thank you for setting up a ${savedDonation.recurringDetails.frequency} recurring donation of ${savedDonation.amount} ${savedDonation.currency} to "${targetCampaign.name}". Your next donation is scheduled for ${new Date(savedDonation.recurringDetails.nextDonationDate!).toLocaleDateString()}.`;
        console.log(`[API_INITIATE_PAYMENT_INFO] Recurring donation setup notification (simulated): ${donorMessage}`);
    }


    logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT', 'SUCCESS', 'donation', savedDonation.transactionId, { campaignId: input.campaignId, amount: input.amount, finalStatus: donationStatus, amlFlag: !!savedDonation.suspiciousActivityLog });
    return NextResponse.json({ success: true, donation: savedDonation, paymentResult }, { status: 201 });

  } catch (error: any) {
    logAuditApi(user?.id || null, role as string, 'INITIATE_PAYMENT', 'FAILURE', 'payment_initiation', input.campaignId, { reason: 'Server error', error: error.message, stack: error.stack });

    const paymentFailedEvent = {
      eventType: 'PaymentFailedGlobal',
      timestamp: new Date().toISOString(),
      payload: { ...input, error: error.message }
    };
    await sendKafkaMessage(KAFKA_TOPIC_PAYMENT_EVENTS, [{ value: JSON.stringify(paymentFailedEvent) }]);

    return NextResponse.json({ success: false, error: `Server error: ${error.message}` }, { status: 500 });
  }
}
