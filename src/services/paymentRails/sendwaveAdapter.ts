// src/services/paymentRails/sendwaveAdapter.ts

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './types';

const MOCK_FEE_PERCENTAGE_SENDWAVE = 0.025; // 2.5% for Sendwave (example)

async function simulateSendwaveAPI(details: PaymentInitiationDetails): Promise<RailPaymentResult> {
  const delay = 950 + Math.random() * 850;
  await new Promise(resolve => setTimeout(resolve, delay));

  console.log(`[SENDWAVE_ADAPTER_INFO] Initiating Sendwave payment for KipochiTX: ${details.kipochiTransactionId}, Amount: ${details.amount} ${details.currency}. Recipient: ${JSON.stringify(details.recipientDetails)}`);

  // Recipient validation (e.g., phone number format, supported corridor) via Sendwave API.
  if (!details.recipientDetails || !details.recipientDetails.phoneNumber) { // Sendwave often uses phone numbers for mobile money recipients
     return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "Sendwave payment requires recipient phone number for mobile money.",
      message: "Recipient phone number is missing for Sendwave transaction.",
      fees: null,
    };
  }

  // Currency conversion and FX buffer application by the orchestrator before calling Sendwave,
  // or Sendwave API handles FX. This simulation assumes 'amount' is post-FX.

  // Transaction initiation and status tracking through Sendwave API calls.
  const successRate = 0.91; // 91% success rate
  if (Math.random() < successRate) {
    const transactionId = `SW_TX_${Date.now()}${Math.floor(Math.random() * 100000)}`;
    const fees = Math.round(details.amount * MOCK_FEE_PERCENTAGE_SENDWAVE * 100) / 100;

    console.log(`[SENDWAVE_ADAPTER_SUCCESS] Sendwave payment initiated. KipochiTX: ${details.kipochiTransactionId}, Sendwave TXID: ${transactionId}, Fees: ${fees}`);
    return {
      success: true,
      transactionId: transactionId,
      paymentGatewayReference: `SW_PAY_${Date.now()}`,
      message: `Sendwave payment of ${details.currency} ${details.amount} to ${details.recipientDetails.phoneNumber} is being processed.`,
      fees: fees,
      error: null,
    };
  } else {
    console.warn(`[SENDWAVE_ADAPTER_FAILURE] Simulated Sendwave payment failure for KipochiTX: ${details.kipochiTransactionId}`);
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "Sendwave payment failed. Please verify recipient details.",
      message: `Sendwave payment for ${details.currency} ${details.amount} failed.`,
      fees: null,
    };
  }
}

export const initiatePayment: RailAdapter['initiatePayment'] = async (details) => {
  return simulateSendwaveAPI(details);
};
