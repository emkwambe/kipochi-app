// src/services/paymentRails/airtelAdapter.ts

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './types';

const MOCK_FEE_PERCENTAGE_AIRTEL = 0.014; // 1.4% for Airtel Money

async function simulateAirtelAPI(details: PaymentInitiationDetails): Promise<RailPaymentResult> {
  const delay = 600 + Math.random() * 700;
  await new Promise(resolve => setTimeout(resolve, delay));

  console.log(`[AIRTEL_ADAPTER_INFO] Initiating Airtel Money payment for KipochiTX: ${details.kipochiTransactionId}, Amount: ${details.amount} ${details.currency} to phone: ${details.phoneNumber}`);

  if (!details.phoneNumber) {
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "Airtel Money payment requires a phone number.",
      message: "Phone number is missing for Airtel Money transaction.",
      fees: null,
    };
  }

  // Simulate Airtel Money API call
  // Confirmation and reversal flows are typically handled via webhooks or separate API calls.
  // USSD fallback: Similar to M-Pesa, if direct API integration fails, guide user for USSD.
  const successRate = 0.88; // 88% success rate for simulation
  if (Math.random() < successRate) {
    const transactionId = `AIRTEL_TX_${Date.now()}${Math.floor(Math.random() * 100000)}`;
    const fees = Math.round(details.amount * MOCK_FEE_PERCENTAGE_AIRTEL * 100) / 100;
    console.log(`[AIRTEL_ADAPTER_SUCCESS] Airtel Money payment successful. KipochiTX: ${details.kipochiTransactionId}, Airtel TXID: ${transactionId}, Fees: ${fees}`);
    return {
      success: true,
      transactionId: transactionId,
      paymentGatewayReference: `AIRTEL_REF_${Date.now()}`,
      message: `Airtel Money payment of ${details.currency} ${details.amount} initiated. Customer to confirm.`,
      fees: fees,
      error: null,
    };
  } else {
    console.warn(`[AIRTEL_ADAPTER_FAILURE] Simulated Airtel Money payment failure for KipochiTX: ${details.kipochiTransactionId}`);
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "Airtel Money transaction failed. Possible timeout or user cancellation.",
      message: `Airtel Money payment for ${details.currency} ${details.amount} failed. Please try again.`,
      fees: null,
    };
  }
}

export const initiatePayment: RailAdapter['initiatePayment'] = async (details) => {
  return simulateAirtelAPI(details);
};
