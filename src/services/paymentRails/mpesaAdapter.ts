// src/services/paymentRails/mpesaAdapter.ts

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './types';

const MOCK_FEE_PERCENTAGE_MPESA = 0.015; // 1.5% for M-Pesa

async function simulateMpesaAPI(details: PaymentInitiationDetails): Promise<RailPaymentResult> {
  // Simulate network delay for M-Pesa API call
  const delay = 500 + Math.random() * 800;
  await new Promise(resolve => setTimeout(resolve, delay));

  console.log(`[MPESA_ADAPTER_INFO] Initiating M-Pesa payment for KipochiTX: ${details.kipochiTransactionId}, Amount: ${details.amount} ${details.currency} to phone: ${details.phoneNumber}`);

  if (!details.phoneNumber) {
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "M-Pesa payment requires a phone number.",
      message: "Phone number is missing for M-Pesa transaction.",
      fees: null,
    };
  }

  // Simulate STK Push or C2B direct integration
  // Confirmation is typically handled via webhook from M-Pesa.
  // Reversal flows would be initiated by separate API calls if supported by the M-Pesa API used.
  // USSD fallback: If STK push fails or is not supported, the application might guide the user
  // to use a paybill number via USSD. This adapter simulates the API flow.
  const successRate = 0.9; // 90% success rate for simulation
  if (Math.random() < successRate) {
    const transactionId = `MPESA_TX_${Date.now()}${Math.floor(Math.random() * 100000)}`;
    const fees = Math.round(details.amount * MOCK_FEE_PERCENTAGE_MPESA * 100) / 100;
    console.log(`[MPESA_ADAPTER_SUCCESS] M-Pesa payment successful. KipochiTX: ${details.kipochiTransactionId}, M-Pesa TXID: ${transactionId}, Fees: ${fees}`);
    return {
      success: true,
      transactionId: transactionId, // This is the M-Pesa specific transaction ID
      paymentGatewayReference: `CONV_ID_${Date.now()}`, // Simulated ConversationID or other reference
      message: `M-Pesa payment of ${details.currency} ${details.amount} initiated successfully. Waiting for customer PIN.`,
      fees: fees,
      error: null,
    };
  } else {
    // Simulate a failure (e.g., insufficient funds, user cancels STK)
    console.warn(`[MPESA_ADAPTER_FAILURE] Simulated M-Pesa payment failure for KipochiTX: ${details.kipochiTransactionId}`);
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "M-Pesa transaction failed. Customer may have insufficient funds or cancelled the request.",
      message: `M-Pesa payment for ${details.currency} ${details.amount} failed. Please check your M-Pesa balance or try again.`,
      fees: null,
    };
  }
}

export const initiatePayment: RailAdapter['initiatePayment'] = async (details) => {
  return simulateMpesaAPI(details);
};

// Placeholder for other M-Pesa specific adapter functions if needed in the future
// export const checkPaymentStatus: RailAdapter['checkPaymentStatus'] = async (transactionId, railSpecificId) => { ... }
// export const handleWebhook: RailAdapter['handleWebhook'] = async (payload) => { ... }
// export const initiateReversal: (details: ReversalDetails) => Promise<ReversalResult>;
