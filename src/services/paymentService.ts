
// src/services/paymentService.ts
'use server';

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './paymentRails/types';
import type { Donation, Campaign } from '@/lib/types'; 
import * as mpesaAdapter from './paymentRails/mpesaAdapter';
import * as airtelAdapter from './paymentRails/airtelAdapter';
import * as mtnAdapter from './paymentRails/mtnAdapter';
import * as worldremitAdapter from './paymentRails/worldremitAdapter';
import *as nalaAdapter from './paymentRails/nalaAdapter';
import *as sendwaveAdapter from './paymentRails/sendwaveAdapter';
import { getCampaignByIdService } from './campaignService'; // To fetch campaign for FX buffer
import { FX_BUFFER_PERCENTAGE as GLOBAL_FX_BUFFER_PERCENTAGE } from '@/lib/config';


export type { RailPaymentResult as PaymentResult };


const adapters: Record<string, RailAdapter> = {
  "m-pesa": mpesaAdapter,
  "airtel money": airtelAdapter,
  "mtn mobile money": mtnAdapter,
  "worldremit": worldremitAdapter,
  "nala": nalaAdapter,
  "sendwave": sendwaveAdapter,
};

const MOCK_FEE_PERCENTAGE_CARD = 0.029; 
const MOCK_FEE_PERCENTAGE_PAYPAL = 0.034; 

const AML_THRESHOLD_KES = 100000; 

export async function processPayment(
  method: string,
  amount: number,
  currency: string,
  donorName: string,
  campaignName: string, // Can be campaign ID or name for logging
  campaignId: string, // Actual campaign ID is now required for FX buffer lookup
  phoneNumber?: string,
  isRecurring: boolean = false,
  recipientDetails?: PaymentInitiationDetails['recipientDetails'] 
): Promise<PaymentResult & { suspiciousActivityLog?: Donation['suspiciousActivityLog'] }> {
  const kipochiTransactionId = `KIP_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  let logMessage = `[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Processing payment. Method: ${method}, Amount: ${amount} ${currency}, Donor: ${donorName}, CampaignID: ${campaignId}`;
  if (phoneNumber) logMessage += `, Phone: ${phoneNumber}`;
  if (isRecurring) logMessage += ', Type: Recurring (Initial)';
  if (recipientDetails) logMessage += `, RecipientDetails: ${JSON.stringify(recipientDetails)}`;
  console.log(logMessage);

  let suspiciousActivityLog: Donation['suspiciousActivityLog'] = undefined;
  if (currency.toUpperCase() === 'KES' && amount > AML_THRESHOLD_KES) {
    suspiciousActivityLog = `AML_FLAG: Large donation amount (${amount} ${currency}) exceeded threshold ${AML_THRESHOLD_KES} KES. Manual review suggested.`;
    console.warn(`[PAYMENT_ORCHESTRATOR_AML_WARN] KipochiTX: ${kipochiTransactionId} - ${suspiciousActivityLog}`);
  }
  
  // Determine FX Buffer
  let fxBufferToApply = GLOBAL_FX_BUFFER_PERCENTAGE;
  const campaignDetails = await getCampaignByIdService(campaignId);
  if (campaignDetails && campaignDetails.fxBufferPercentage !== undefined) {
      fxBufferToApply = campaignDetails.fxBufferPercentage; // Use campaign-specific buffer if defined (already a decimal)
      console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Using campaign-specific FX buffer: ${fxBufferToApply * 100}% for campaign ${campaignId}`);
  } else {
      console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Using global FX buffer: ${fxBufferToApply * 100}% for campaign ${campaignId}`);
  }
  // Note: Actual application of FX buffer would happen before calling an international rail
  // that requires the amount in the destination currency, or the rail itself handles FX.
  // This simulation logs which buffer would be used. The adapters simulate fees based on the input amount.


  const adapter = adapters[method.toLowerCase()];

  if (adapter) {
    const initiationDetails: PaymentInitiationDetails = {
      kipochiTransactionId,
      amount,
      currency,
      donorName,
      campaignName: campaignDetails?.name || campaignName, // Use fetched name if available
      phoneNumber,
      isRecurring,
      recipientDetails,
      metadata: { 
          initiatedBy: 'KipochiWebApp',
          campaignId: campaignId, // Pass campaignId for rail adapter if needed
          // appliedFxBuffer: fxBufferToApply // Rail adapter might use this if it handles FX
        },
    };
    try {
      console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Routing to ${method} adapter.`);
      const result = await adapter.initiatePayment(initiationDetails);
      console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Response from ${method} adapter: Success: ${result.success}, RailTXID: ${result.transactionId || 'N/A'}`);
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
    console.log(`[PAYMENT_ORCHESTRATOR_INFO] KipochiTX: ${kipochiTransactionId} - Simulating direct ${method} processing.`);
    const delay = 800 + Math.random() * 700;
    await new Promise(resolve => setTimeout(resolve, delay));
    const successRate = 0.8; 
    if (Math.random() < successRate) {
      const feePercentage = method.toLowerCase() === 'card' ? MOCK_FEE_PERCENTAGE_CARD : MOCK_FEE_PERCENTAGE_PAYPAL;
      const fees = Math.round(amount * feePercentage * 100) / 100;
      const gatewayTxId = `SIM_${method.toUpperCase()}_${Date.now()}${Math.random().toString(36).substring(2, 8)}`;
      console.log(`[PAYMENT_ORCHESTRATOR_SUCCESS] KipochiTX: ${kipochiTransactionId} - Simulated ${method} success. GatewayTXID: ${gatewayTxId}, Fees: ${fees}`);
      return {
        success: true,
        transactionId: gatewayTxId,
        paymentGatewayReference: `REF_GENERIC_${Date.now()}`,
        message: `Payment of ${currency} ${amount} via ${method} for "${campaignDetails?.name || campaignName}" processed successfully.`,
        fees: fees,
        suspiciousActivityLog,
      };
    } else {
      console.warn(`[PAYMENT_ORCHESTRATOR_FAILURE] KipochiTX: ${kipochiTransactionId} - Simulated ${method} transaction failure.`);
      return {
        success: false,
        error: `Simulated ${method} transaction failure (e.g., declined, fraud check).`,
        message: `Your ${method} payment of ${currency} ${amount} for "${campaignDetails?.name || campaignName}" was declined. Please try a different card or payment method.`,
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
