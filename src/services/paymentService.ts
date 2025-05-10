// src/services/paymentService.ts
'use server';

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './paymentRails/types';
import type { Donation } from '@/lib/types'; // Added Donation for suspiciousActivityLog
import * as mpesaAdapter from './paymentRails/mpesaAdapter';
import * as airtelAdapter from './paymentRails/airtelAdapter';
import * as mtnAdapter from './paymentRails/mtnAdapter';
import * as worldremitAdapter from './paymentRails/worldremitAdapter';
import * as nalaAdapter from './paymentRails/nalaAdapter';
import * as sendwaveAdapter from './paymentRails/sendwaveAdapter';
// Import other international payment adapters if they exist
// import * as westernUnionAdapter from './paymentRails/westernUnionAdapter';
// import * as remitlyAdapter from './paymentRails/remitlyAdapter';

// Re-export RailPaymentResult as PaymentResult for external consumers of this service
export type { RailPaymentResult as PaymentResult };


const adapters: Record<string, RailAdapter> = {
  "m-pesa": mpesaAdapter,
  "airtel money": airtelAdapter,
  "mtn mobile money": mtnAdapter,
  "worldremit": worldremitAdapter,
  "nala": nalaAdapter,
  "sendwave": sendwaveAdapter,
  // "western union": westernUnionAdapter, // Example
  // "remitly": remitlyAdapter, // Example
  // Card and PayPal could be added here if they have dedicated adapters
  // "card": cardAdapter,
  // "paypal": paypalAdapter,
};

const MOCK_FEE_PERCENTAGE_CARD = 0.029; // 2.9% for card
const MOCK_FEE_PERCENTAGE_PAYPAL = 0.034; // 3.4% for PayPal

const AML_THRESHOLD_KES = 100000; // Example threshold for "large" donations in KES for AML flagging

/**
 * Payment Orchestrator: Processes a payment by routing it to the appropriate rail adapter.
 *
 * - Handles domestic mobile money (M-Pesa, MTN, Airtel) including simulated initiation, confirmation, and reversal flows.
 * - Handles international payments (WorldRemit, NALA, Sendwave) including simulated recipient validation, initiation, and status tracking.
 * - USSD fallback for domestic mobile money would be handled by the specific rail adapter's logic if the primary API integration fails or is not supported by the device.
 * - Currency conversion for international payments should ideally use a real-time FX API (e.g., Open Exchange Rates API) and incorporate a configurable FX buffer before calling the rail adapter.
 * - If a Payment Aggregator is used, a specific adapter for that aggregator would be implemented here.
 *
 * @param method The payment method (e.g., "M-Pesa", "Airtel Money", "Card").
 * @param amount The amount to be paid.
 * @param currency The currency of the payment.
 * @param donorName The name of the donor.
 * @param campaignName The name of the campaign.
 * @param phoneNumber Optional phone number for mobile money transactions.
 * @param isRecurring Optional flag to indicate if this is the first payment of a recurring series.
 * @param recipientDetails Optional details for international payments (countryCode, accountNumber, etc.).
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
  recipientDetails?: PaymentInitiationDetails['recipientDetails'] 
): Promise<PaymentResult & { suspiciousActivityLog?: Donation['suspiciousActivityLog'] }> {
  const kipochiTransactionId = `KIP_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  let logMessage = `[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Processing payment. Method: ${method}, Amount: ${amount} ${currency}, Donor: ${donorName}, Campaign: ${campaignName}`;
  if (phoneNumber) logMessage += `, Phone: ${phoneNumber}`;
  if (isRecurring) logMessage += ', Type: Recurring (Initial)';
  if (recipientDetails) logMessage += `, RecipientDetails: ${JSON.stringify(recipientDetails)}`;
  console.log(logMessage);

  // --- Simulated AML/Fraud Check ---
  let suspiciousActivityLog: Donation['suspiciousActivityLog'] = undefined;
  // Example: Flag large donations or donations from specific (simulated) high-risk patterns
  if (currency.toUpperCase() === 'KES' && amount > AML_THRESHOLD_KES) {
    suspiciousActivityLog = `AML_FLAG: Large donation amount (${amount} ${currency}) exceeded threshold ${AML_THRESHOLD_KES} KES. Manual review suggested.`;
    console.warn(`[PAYMENT_ORCHESTRATOR_AML_WARN] KipochiTX: ${kipochiTransactionId} - ${suspiciousActivityLog}`);
  }
  // Add more sophisticated checks here in a real system (e.g., velocity checks, known fraud lists)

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
      // Note: Confirmation and reversal flows are typically handled by the gateway and asynchronous webhooks,
      // or subsequent API calls to the rail adapter for status checks/actions.
      return { ...result, suspiciousActivityLog };
    } catch (error: any) {
      console.error(`[PAYMENT_ORCHESTRATOR_ERROR] KipochiTX: ${kipochiTransactionId} - Error calling ${method} adapter:`, error);
      return {
        success: false,
        error: `Error processing payment with ${method}: ${error.message}`,
        message: `An unexpected error occurred while trying to pay with ${method}.`,
        suspiciousActivityLog,
      };
    }
  } else if (method.toLowerCase() === 'card' || method.toLowerCase() === 'paypal') {
    // Simulate Card/PayPal directly if no dedicated adapter is registered for them yet.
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
        suspiciousActivityLog,
      };
    } else {
      console.warn(`[PAYMENT_ORCHESTRATOR_FAILURE] KipochiTX: ${kipochiTransactionId} - Simulated ${method} transaction failure.`);
      return {
        success: false,
        error: `Simulated ${method} transaction failure (e.g., declined, fraud check).`,
        message: `Your ${method} payment of ${currency} ${amount} for "${campaignName}" was declined. Please try a different card or payment method.`,
        suspiciousActivityLog,
      };
    }
  } else {
    console.error(`[PAYMENT_ORCHESTRATOR_ERROR] KipochiTX: ${kipochiTransactionId} - Unsupported payment method: ${method}`);
    return {
      success: false,
      error: `Unsupported payment method: ${method}.`,
      message: `The payment method "${method}" is not supported at this time.`,
      suspiciousActivityLog,
    };
  }
}

// FX Buffer Percentage. This would be applied to the amount before sending to an international rail,
// ideally after fetching a real-time FX rate from a service like Open Exchange Rates API.
export const FX_BUFFER_PERCENTAGE = 0.05; // 5% buffer (configurable per campaign or globally)

// MOCK_FEE_PERCENTAGE_MOBILE, MOCK_FEE_PERCENTAGE_CARD, MOCK_FEE_PERCENTAGE_INTL from original are now within individual adapters or simulated above.

// Note on Payment Aggregators:
// If a payment aggregator (e.g., Pesapal, DPO Group, Flutterwave) is used,
// a single adapter for that aggregator would be created (`aggregatorAdapter.ts`).
// The `processPayment` function would then primarily route relevant payment methods
// to this `aggregatorAdapter`, which would handle the specific calls to the aggregator's API.
// The aggregator itself then handles the individual payment rails.
