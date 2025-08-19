// src/services/paymentRails/nalaAdapter.ts

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './types';

const MOCK_FEE_PERCENTAGE_NALA = 0.028; // 2.8% for NALA

async function simulateNalaAPI(details: PaymentInitiationDetails): Promise<RailPaymentResult> {
  const delay = 900 + Math.random() * 900;
  await new Promise(resolve => setTimeout(resolve, delay));

  console.log(`[NALA_ADAPTER_INFO] Initiating NALA payment for KipochiTX: ${details.kipochiTransactionId}, Amount: ${details.amount} ${details.currency}. Recipient: ${JSON.stringify(details.recipientDetails)}`);

  // Recipient validation by NALA API would occur here.
  if (!details.recipientDetails || !details.recipientDetails.accountNumber) {
     return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "NALA payment requires recipient account number.",
      message: "Recipient account details are missing for NALA transaction.",
      fees: null,
    };
  }

  // Currency conversion and FX buffer application by the orchestrator before calling NALA,
  // or NALA API handles FX. This simulation assumes 'amount' is post-FX.

  // Transaction initiation and status tracking would involve NALA API calls.
  const successRate = 0.90; // 90% success rate
  if (Math.random() < successRate) {
    const transactionId = `NALA_TX_${Date.now()}${Math.floor(Math.random() * 100000)}`;
    const fees = Math.round(details.amount * MOCK_FEE_PERCENTAGE_NALA * 100) / 100;

    console.log(`[NALA_ADAPTER_SUCCESS] NALA payment initiated. KipochiTX: ${details.kipochiTransactionId}, NALA TXID: ${transactionId}, Fees: ${fees}`);
    return {
      success: true,
      transactionId: transactionId,
      paymentGatewayReference: `NALA_PMT_${Date.now()}`,
      message: `NALA payment of ${details.currency} ${details.amount} to account ${details.recipientDetails.accountNumber} is processing.`,
      fees: fees,
      error: null,
    };
  } else {
    console.warn(`[NALA_ADAPTER_FAILURE] Simulated NALA payment failure for KipochiTX: ${details.kipochiTransactionId}`);
    return {
      success: false,
      transactionId: null,
      paymentGatewayReference: null,
      error: "NALA payment failed. Please check recipient details or network.",
      message: `NALA payment for ${details.currency} ${details.amount} could not be completed.`,
      fees: null,
    };
  }
}

export const initiatePayment: RailAdapter['initiatePayment'] = async (details) => {
  return simulateNalaAPI(details);
};
