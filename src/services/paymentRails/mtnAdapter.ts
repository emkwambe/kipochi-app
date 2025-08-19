// src/services/paymentRails/mtnAdapter.ts

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './types';

const MOCK_FEE_PERCENTAGE_MTN = 0.016; // 1.6% for MTN Mobile Money

async function simulateMtnAPI(details: PaymentInitiationDetails): Promise<RailPaymentResult> {
  const delay = 550 + Math.random() * 750;
  await new Promise(resolve => setTimeout(resolve, delay));

  console.log(`[MTN_ADAPTER_INFO] Initiating MTN Mobile Money payment for KipochiTX: ${details.kipochiTransactionId}, Amount: ${details.amount} ${details.currency} to phone: ${details.phoneNumber}`);

  if (!details.phoneNumber) {
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "MTN Mobile Money payment requires a phone number.",
      message: "Phone number is missing for MTN Mobile Money transaction.",
      fees: null,
    };
  }

  // Simulate MTN Mobile Money API call
  // Confirmation and reversal flows are typically handled via webhooks or separate API calls.
  // USSD fallback: If direct API integration fails, guide user for USSD.
  const successRate = 0.85; // 85% success rate for simulation
  if (Math.random() < successRate) {
    const transactionId = `MTN_TX_${Date.now()}${Math.floor(Math.random() * 100000)}`;
    const fees = Math.round(details.amount * MOCK_FEE_PERCENTAGE_MTN * 100) / 100;

    console.log(`[MTN_ADAPTER_SUCCESS] MTN Mobile Money payment successful. KipochiTX: ${details.kipochiTransactionId}, MTN TXID: ${transactionId}, Fees: ${fees}`);
    return {
      success: true,
      transactionId: transactionId,
      paymentGatewayReference: `MTN_MOMO_REF_${Date.now()}`,
      message: `MTN Mobile Money payment of ${details.currency} ${details.amount} is being processed.`,
      fees: fees,
      error: null,
    };
  } else {
    console.warn(`[MTN_ADAPTER_FAILURE] Simulated MTN Mobile Money payment failure for KipochiTX: ${details.kipochiTransactionId}`);
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "MTN Mobile Money transaction failed. Please check details or try later.",
      message: `MTN Mobile Money payment for ${details.currency} ${details.amount} could not be completed.`,
      fees: null,
    };
  }
}

export const initiatePayment: RailAdapter['initiatePayment'] = async (details) => {
  return simulateMtnAPI(details);
};
