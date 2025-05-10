// src/services/paymentRails/worldremitAdapter.ts
'use server';

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './types';

const MOCK_FEE_PERCENTAGE_WORLDREMIT = 0.03; // 3% for WorldRemit + fixed
const MOCK_FIXED_FEE_KES_WORLDREMIT = 50; // Example fixed fee in KES

async function simulateWorldRemitAPI(details: PaymentInitiationDetails): Promise<RailPaymentResult> {
  const delay = 1000 + Math.random() * 1000;
  await new Promise(resolve => setTimeout(resolve, delay));

  console.log(`[WORLDREMIT_ADAPTER_INFO] Initiating WorldRemit payment for KipochiTX: ${details.kipochiTransactionId}, Amount: ${details.amount} ${details.currency}. Recipient details: ${JSON.stringify(details.recipientDetails)}`);

  if (!details.recipientDetails || !details.recipientDetails.countryCode || !details.recipientDetails.accountNumber) {
     return {
      success: false,
      error: "WorldRemit payment requires recipient country and account details.",
      message: "Recipient details are missing for WorldRemit transaction.",
    };
  }

  const successRate = 0.92; // 92% success rate for simulation
  if (Math.random() < successRate) {
    const transactionId = `WR_TX_${Date.now()}${Math.floor(Math.random() * 100000)}`;
    const percentageFee = details.amount * MOCK_FEE_PERCENTAGE_WORLDREMIT;
    // Note: Fixed fee should ideally be converted to transaction currency if not KES. Simulation assumes KES for simplicity.
    const fees = Math.round((percentageFee + MOCK_FIXED_FEE_KES_WORLDREMIT) * 100) / 100;

    console.log(`[WORLDREMIT_ADAPTER_SUCCESS] WorldRemit payment initiated. KipochiTX: ${details.kipochiTransactionId}, WorldRemit TXID: ${transactionId}, Fees: ${fees}`);
    return {
      success: true,
      transactionId: transactionId,
      paymentGatewayReference: `WR_TRANSFER_${Date.now()}`,
      message: `WorldRemit transfer of ${details.currency} ${details.amount} initiated. Status will be updated.`,
      fees: fees,
    };
  } else {
    console.warn(`[WORLDREMIT_ADAPTER_FAILURE] Simulated WorldRemit payment failure for KipochiTX: ${details.kipochiTransactionId}`);
    return {
      success: false,
      error: "WorldRemit transfer failed. Possible compliance check failure or recipient details issue.",
      message: `WorldRemit transfer for ${details.currency} ${details.amount} failed. Please verify recipient details and try again.`,
    };
  }
}

export const initiatePayment: RailAdapter['initiatePayment'] = async (details) => {
  return simulateWorldRemitAPI(details);
};
