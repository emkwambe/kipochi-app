// src/services/paymentService.ts
'use server';

import type { Donation, Campaign } from '@/lib/types';
import type { Prisma } from '@prisma/client';
import { campaignService } from './campaignService';
import { sendDonationReceiptNotification } from './notificationService';
import { userService } from './userService';
import { initiatePayment, type PaymentRail } from './paymentOrchestrator';
import { auditService } from './auditService';
import { generateAutomatedReceipt } from '@/ai/flows/generate-receipt';
import { sendKafkaMessage, KAFKA_TOPIC_PAYMENT_EVENTS } from '@/lib/messageBroker';

export type PaymentResult = {
  success: boolean;
  transactionId: string | null;
  paymentGatewayReference: string | null;
  message: string;
  fees: number | null;
  error: string | null;
};

export interface MakeDonationInput {
  campaignId: string;
  donorName: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentRail;
  donorId?: string; // Can be a Kipochi User ID or a WhatsApp ID
  recurringDetails?: {
    frequency: Prisma.RecurringFrequency;
    nextDonationDate?: string;
    status?: 'active' | 'paused' | 'cancelled' | 'completed';
  };
  fulfilledPledgeId?: string;
}

/**
 * Orchestrates making a donation. Creates a pending donation record,
 * calls the payment orchestrator to process the payment,
 * and then updates the donation record with the result.
 */
export async function makeDonation(
  input: MakeDonationInput
): Promise<{ donation: Donation; paymentResult: PaymentResult }> {
  await auditService.log({
    userId: input.donorId,
    action: 'DONATION_PROCESS_STARTED',
    entity: 'Donation',
    details: { ...input, paymentMethod: input.paymentMethod },
    status: 'INITIATED',
  });

  const campaign = await campaignService.getPrismaCampaignById(input.campaignId);
  if (!campaign) {
    throw new Error('Campaign not found.');
  }

  // 1. Create a pending donation record in the database first.
  // This gives us an internal ID (donation.id) to track the transaction.
  const pendingDonation = await campaignService.addDonation(input.campaignId, {
    ...input,
    status: 'pending',
    transactionId: `KIPOCHI_PENDING_${Date.now()}`, // Placeholder ID
  });

  if (!pendingDonation) {
    throw new Error('Failed to create initial donation record.');
  }
  
  const donorProfile = input.donorId ? await userService.getById(input.donorId) : null;

  // 2. Call the payment orchestrator to process the payment via the selected rail.
  const paymentResult = await initiatePayment(
    input.paymentMethod,
    {
      kipochiTransactionId: pendingDonation.id,
      amount: input.amount,
      currency: input.currency,
      donorName: input.donorName,
      campaignName: campaign.name,
      phoneNumber: donorProfile?.phoneNumber, // Pass phone number if available
    }
  );
  
  // 3. Update the donation record with the result from the payment gateway.
  const finalStatus = paymentResult.success ? 'succeeded' : 'failed';

  const updatedDonation = await campaignService.updateDonation(pendingDonation.id, {
      status: finalStatus,
      transactionId: paymentResult.transactionId,
      paymentGatewayReference: paymentResult.paymentGatewayReference,
      fees: paymentResult.fees ?? undefined,
      netAmount: paymentResult.success && paymentResult.fees !== null
          ? input.amount - paymentResult.fees
          : undefined,
  });

  if (!updatedDonation) {
    // This is a critical error state. The payment might have succeeded but we failed to update our DB.
    // This requires manual reconciliation.
     await auditService.log({
      userId: input.donorId,
      action: 'DONATION_DB_UPDATE_FAILED',
      entity: 'Donation',
      entityId: pendingDonation.id,
      details: { paymentResult },
      status: 'FAILURE',
    });
    throw new Error(`Payment processing finished with status '${paymentResult.success}', but failed to update internal donation record ${pendingDonation.id}.`);
  }

  let finalDonation = { ...updatedDonation };

  if (paymentResult.success) {
    // Generate AI receipt and send notifications only on success
    const receiptResult = await generateAutomatedReceipt({
      donorName: updatedDonation.donorName,
      amount: updatedDonation.amount,
      campaignName: campaign.name,
      transactionId: updatedDonation.transactionId || updatedDonation.id,
      date: new Date().toLocaleDateString(),
    });

    finalDonation = await campaignService.updateDonation(updatedDonation.id, {
        receiptImage: receiptResult.receiptImage
    }) || updatedDonation;
    
    const appCampaign = await campaignService.getById(input.campaignId);

    // Asynchronously send notifications
    if (appCampaign) {
      sendDonationReceiptNotification(finalDonation, appCampaign, donorProfile).catch(console.error);
    }

     await sendKafkaMessage(KAFKA_TOPIC_PAYMENT_EVENTS, [{
        key: finalDonation.id,
        value: JSON.stringify({ type: 'PaymentSucceeded', payload: finalDonation }),
      }]);
  }

  await auditService.log({
    userId: input.donorId,
    action: 'DONATION_PROCESS_COMPLETED',
    entity: 'Donation',
    entityId: finalDonation.id,
    changes: { status: finalDonation.status, transactionId: finalDonation.transactionId },
    details: { paymentResult },
    status: paymentResult.success ? 'SUCCESS' : 'FAILURE',
  });

  return { donation: finalDonation, paymentResult };
}
