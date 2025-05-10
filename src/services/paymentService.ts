// src/services/paymentService.ts
'use server';

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './paymentRails/types';
import * as mpesaAdapter from './paymentRails/mpesaAdapter';
import * as airtelAdapter from './paymentRails/airtelAdapter';
import * as mtnAdapter from './paymentRails/mtnAdapter';
import * as worldremitAdapter from './paymentRails/worldremitAdapter';
import * as nalaAdapter from './paymentRails/nalaAdapter';
import * as sendwaveAdapter from './paymentRails/sendwaveAdapter';

// Re-export RailPaymentResult as PaymentResult for external consumers of this service
export type { RailPaymentResult as PaymentResult };


const adapters: Record<string, RailAdapter> = {
  "m-pesa": mpesaAdapter,
  "airtel money": airtelAdapter,
  "mtn mobile money": mtnAdapter,
  "worldremit": worldremitAdapter,
  "nala": nalaAdapter,
  "sendwave": sendwaveAdapter,
  // Card and PayPal could be added here if they have dedicated adapters
  // "card": cardAdapter,
  // "paypal": paypalAdapter,
};

const MOCK_FEE_PERCENTAGE_CARD = 0.029; // 2.9% for card
const MOCK_FEE_PERCENTAGE_PAYPAL = 0.034; // 3.4% for PayPal

/**
 * Payment Orchestrator: Processes a payment by routing it to the appropriate rail adapter.
 *
 * @param method The payment method (e.g., "M-Pesa", "Airtel Money", "Card").
 * @param amount The amount to be paid.
 * @param currency The currency of the payment.
 * @param donorName The name of the donor.
 * @param campaignName The name of the campaign.
 * @param phoneNumber Optional phone number for mobile money transactions.
 * @param isRecurring Optional flag to indicate if this is the first payment of a recurring series.
 * @param recipientDetails Optional details for international payments.
 * @returns A promise resolving to a PaymentResult object.
 */
export async function processPayment(
  method: string,
  amount: number,
  currency: string,
  donorName: string,
  campaignName: string,
  phoneNumber?: string,
  isRecurring: boolean = false,
  recipientDetails?: PaymentInitiationDetails['recipientDetails'] // For international payments
): Promise<PaymentResult> {
  const kipochiTransactionId = `KIP_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  console.log(
    `[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Processing payment. Method: ${method}, Amount: ${amount} ${currency}, Donor: ${donorName}, Campaign: ${campaignName}${phoneNumber ? `, Phone: ${phoneNumber}` : ''}${isRecurring ? ', Type: Recurring (Initial)' : ''}`
  );

  const adapter = adapters[method.toLowerCase()];

  if (adapter) {
    const initiationDetails: PaymentInitiationDetails = {
      kipochiTransactionId,
      amount,
      currency,
      donorName,
      campaignName,
      phoneNumber,
      isRecurring,
      recipientDetails,
      metadata: { initiatedBy: 'KipochiWebApp' },
    };
    try {
      console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Routing to ${method} adapter.`);
      const result = await adapter.initiatePayment(initiationDetails);
      console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Response from ${method} adapter: Success: ${result.success}, RailTXID: ${result.transactionId || 'N/A'}`);
      return result;
    } catch (error: any) {
      console.error(`[PAYMENT_ORCHESTRATOR_ERROR] KipochiTX: ${kipochiTransactionId} - Error calling ${method} adapter:`, error);
      return {
        success: false,
        error: `Error processing payment with ${method}: ${error.message}`,
        message: `An unexpected error occurred while trying to pay with ${method}.`,
      };
    }
  } else if (method.toLowerCase() === 'card' || method.toLowerCase() === 'paypal') {
    // Simulate Card/PayPal directly if no dedicated adapter is registered for them yet.
    // This logic was previously in paymentService.ts before refactoring.
    console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Simulating direct ${method} processing.`);
    const delay = 800 + Math.random() * 700;
    await new Promise(resolve => setTimeout(resolve, delay));
    const successRate = 0.8; // 80% success rate
    if (Math.random() < successRate) {
      const feePercentage = method.toLowerCase() === 'card' ? MOCK_FEE_PERCENTAGE_CARD : MOCK_FEE_PERCENTAGE_PAYPAL;
      const fees = Math.round(amount * feePercentage * 100) / 100;
      const gatewayTxId = `SIM_${method.toUpperCase()}_${Date.now()}${Math.random().toString(36).substring(2, 8)}`;
      console.log(`[PAYMENT_ORCHESTRATOR_SUCCESS] KipochiTX: ${kipochiTransactionId} - Simulated ${method} success. GatewayTXID: ${gatewayTxId}, Fees: ${fees}`);
      return {
        success: true,
        transactionId: gatewayTxId,
        paymentGatewayReference: `REF_GENERIC_${Date.now()}`,
        message: `Payment of ${currency} ${amount} via ${method} for "${campaignName}" processed successfully.`,
        fees: fees,
      };
    } else {
      console.warn(`[PAYMENT_ORCHESTRATOR_FAILURE] KipochiTX: ${kipochiTransactionId} - Simulated ${method} transaction failure.`);
      return {
        success: false,
        error: `Simulated ${method} transaction failure (e.g., declined, fraud check).`,
        message: `Your ${method} payment of ${currency} ${amount} for "${campaignName}" was declined. Please try a different card or payment method.`
      };
    }
  } else {
    console.error(`[PAYMENT_ORCHESTRATOR_ERROR] KipochiTX: ${kipochiTransactionId} - Unsupported payment method: ${method}`);
    return {
      success: false,
      error: `Unsupported payment method: ${method}.`,
      message: `The payment method "${method}" is not supported at this time.`,
    };
  }
}

// --- FX Buffer Percentage (Kept from original paymentService.ts, might be used by orchestrator or specific rails) ---
export const FX_BUFFER_PERCENTAGE = 0.05; // 5% buffer
// MOCK_FEE_PERCENTAGE_MOBILE, MOCK_FEE_PERCENTAGE_CARD, MOCK_FEE_PERCENTAGE_INTL from original are now within individual adapters or simulated above.
