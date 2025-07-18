// src/services/paymentService.ts
import type { Donation, PaymentResult } from '@/lib/types';
import { campaignService } from './campaignService';
import { prisma } from '@/lib/prisma'; // Direct DB Access - TODO: Phase out
import { DonationStatus, PaymentMethod } from '@prisma/client';

interface MakeDonationInput {
    campaignId: string;
    donorName: string;
    amount: number;
    currency: string;
    paymentMethod: PaymentMethod;
    donorId?: string;
    recurringDetails?: {
        frequency: string;
    };
}

/**
 * Simulates initiating a payment and returns a simulated payment result.
 * In a real application, this would integrate with a payment gateway.
 */
export async function makeDonation(input: MakeDonationInput): Promise<{ donation: Donation; paymentResult: PaymentResult }> {
    // Simulate a successful transaction
    const isSuccess = Math.random() > 0.1; // Simulate 90% success rate

    //Simulate fees
    const fees =  Math.floor(Math.random() * 100);
    const netAmount = input.amount - fees;

    const simulatedTransactionId = `TXN_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const simulatedPaymentGatewayReference = `GW_REF_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    const donationStatus = isSuccess ? DonationStatus.SUCCEEDED : DonationStatus.FAILED; // Assuming DonationStatus is an enum
    const donationData = {
        campaignId: input.campaignId,
        donorName: input.donorName,
        amount: input.amount,
        currency: input.currency,
        paymentMethod: input.paymentMethod,
        status: donationStatus,
        transactionId: simulatedTransactionId,
        fees: fees,
        netAmount: netAmount,
        date: new Date().toISOString(), // Use ISO string for consistency
        donorId: input.donorId,
    };

    // Save to DB and Update Campaign - TODO: This belongs in campaignService
    const savedDonation = await prisma.donation.create({
        data: donationData,
    }) as Donation;

    if (isSuccess) {
       await campaignService.increaseCurrentAmount(input.campaignId, netAmount);
    }


    const paymentResult: PaymentResult = {
        success: isSuccess,
        transactionId: simulatedTransactionId,
        paymentGatewayReference: simulatedPaymentGatewayReference,
        message: isSuccess ? 'Payment processed successfully.' : 'Payment processing failed.',
        fees: fees,
        error: isSuccess ? null : 'Simulated payment failure.',
    };

    console.log(`[PAYMENT_SERVICE_INFO] Simulated payment for campaign ${input.campaignId}: ${isSuccess ? 'Success' : 'Failure'}`);
    return { donation: savedDonation, paymentResult };
}
