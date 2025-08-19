// src/services/paymentOrchestrator.ts
'use server';

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './paymentRails/types';
import { auditService } from './auditService';
import { Prisma } from '@prisma/client';

export type PaymentRail = keyof typeof Prisma.PaymentMethod;

// This will hold our dynamically imported rail adapters
const railAdapters: Map<PaymentRail, RailAdapter> = new Map();

// Helper function to dynamically import and cache adapters
async function getAdapter(rail: PaymentRail): Promise<RailAdapter> {
  if (railAdapters.has(rail)) {
    return railAdapters.get(rail)!;
  }

  try {
    let adapterModule;
    switch (rail) {
      case 'MPESA':
        adapterModule = await import('./paymentRails/mpesaAdapter');
        break;
      case 'AIRTEL_MONEY':
        adapterModule = await import('./paymentRails/airtelAdapter');
        break;
      case 'CARD':
        // For now, let's point CARD and PAYPAL to a generic international adapter.
        // A real implementation would have specific adapters for Stripe, PayPal, etc.
        adapterModule = await import('./paymentRails/worldremitAdapter'); // Using WorldRemit as a stand-in
        break;
      case 'PAYPAL':
         adapterModule = await import('./paymentRails/worldremitAdapter'); // Using WorldRemit as a stand-in
        break;
      case 'WORLDREMIT':
        adapterModule = await import('./paymentRails/worldremitAdapter');
        break;
      case 'NALA':
        adapterModule = await import('./paymentRails/nalaAdapter');
        break;
      case 'SENDWAVE':
        adapterModule = await import('./paymentRails/sendwaveAdapter');
        break;
      default:
        throw new Error(`No payment rail adapter found for: ${rail}`);
    }
    const adapter = adapterModule as RailAdapter;
    railAdapters.set(rail, adapter);
    return adapter;
  } catch (error) {
    console.error(`[PAYMENT_ORCHESTRATOR_ERROR] Failed to load adapter for ${rail}:`, error);
    throw new Error(`Could not load payment rail adapter for: ${rail}`);
  }
}

/**
 * Initiates a payment by routing it to the appropriate payment rail adapter.
 * This function is exported directly to comply with 'use server' requirements.
 * @param rail - The payment method to use (e.g., 'MPESA', 'CARD').
 * @param details - The details required for the payment initiation.
 * @returns A promise that resolves to a RailPaymentResult.
 */
export async function initiatePayment(
  rail: PaymentRail,
  details: PaymentInitiationDetails
): Promise<RailPaymentResult> {
  await auditService.log({
    action: 'PAYMENT_ORCHESTRATOR_INITIATE',
    entity: 'Donation',
    entityId: details.kipochiTransactionId,
    details: { rail, amount: details.amount, currency: details.currency },
    status: 'PROCESSING',
  });

  try {
    const adapter = await getAdapter(rail);
    const result = await adapter.initiatePayment(details);
    
    await auditService.log({
      action: 'PAYMENT_ORCHESTRATOR_RAIL_RESPONSE',
      entity: 'Donation',
      entityId: details.kipochiTransactionId,
      details: { rail, result },
      status: result.success ? 'SUCCESS' : 'FAILURE',
    });
    
    return result;
  } catch (error: any) {
    await auditService.log({
      action: 'PAYMENT_ORCHESTRATOR_ERROR',
      entity: 'Donation',
      entityId: details.kipochiTransactionId,
      details: { rail, error: error.message, stack: error.stack },
      status: 'FAILURE',
    });
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      message: `Payment orchestration failed for ${rail}.`,
      fees: null,
      error: error.message,
    };
  }
}
