
'use server';

/**
 * @fileOverview A service to simulate payment processing with various gateways.
 * This is a placeholder for actual payment gateway integration.
 */

export interface PaymentResult {
  success: boolean;
  transactionId?: string; // Gateway's transaction ID
  paymentGatewayReference?: string; // Additional reference from the gateway
  error?: string;
  message?: string; // User-friendly message
  fees?: number; // Transaction fees charged by the gateway
}

// Define FX Buffer Percentage
const FX_BUFFER_PERCENTAGE = 0.05; // 5% buffer
// Define placeholder fee percentages
const MOCK_FEE_PERCENTAGE_MOBILE = 0.015; // 1.5% for mobile money
const MOCK_FEE_PERCENTAGE_CARD = 0.029; // 2.9% for card/paypal
const MOCK_FEE_PERCENTAGE_INTL = 0.035; // 3.5% for international + fixed

/**
 * Simulates processing a payment through a specified payment gateway.
 * In a real application, this would involve API calls to the respective payment providers.
 * @param method The payment method (e.g., "M-Pesa", "Airtel Money").
 * @param amount The amount to be paid.
 * @param currency The currency of the payment.
 * @param donorName The name of the donor.
 * @param campaignName The name of the campaign.
 * @param phoneNumber Optional phone number for mobile money transactions.
 * @param isRecurring Optional flag to indicate if this is the first payment of a recurring series.
 * @returns A promise resolving to a PaymentResult object.
 */
export async function processPayment(
  method: string,
  amount: number,
  currency: string,
  donorName: string,
  campaignName: string,
  phoneNumber?: string, 
  isRecurring: boolean = false
): Promise<PaymentResult> {
  console.log(
    `[PAYMENT_SERVICE_INFO] Starting payment simulation. Method: ${method}, Amount: ${amount} ${currency}, Donor: ${donorName}, Campaign: ${campaignName}${phoneNumber ? `, Phone: ${phoneNumber}` : ''}${isRecurring ? ', Type: Recurring (Initial)' : ''}`
  );

  // Simulate network delay
  const delay = 1000 + Math.random() * 1000;
  console.log(`[PAYMENT_SERVICE_DEBUG] Simulating network delay: ${delay.toFixed(0)}ms`);
  await new Promise(resolve => setTimeout(resolve, delay));

  let paymentGatewayResult: PaymentResult;
  let successMessageSuffix = isRecurring ? ' This is the first payment of a recurring series.' : '';
  let simulatedFees = 0;


  // Simulate different outcomes based on payment method for demonstration
  switch (method.toLowerCase()) {
    case 'm-pesa':
    case 'airtel money':
      const mobileMoneySuccessRate = 0.9; // 90% success rate
      if (Math.random() < mobileMoneySuccessRate) { 
        simulatedFees = Math.round(amount * MOCK_FEE_PERCENTAGE_MOBILE * 100) / 100; // Calculate fees
        paymentGatewayResult = {
          success: true,
          transactionId: `SIM_MP_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_MOB_${Date.now()}`,
          message: `Payment of ${currency} ${amount} via ${method} for "${campaignName}" initiated successfully. Waiting for confirmation.${successMessageSuffix}`,
          fees: simulatedFees,
        };
        console.log(`[PAYMENT_SERVICE_SUCCESS] Simulated ${method} direct API success. TxID: ${paymentGatewayResult.transactionId}, Fees: ${simulatedFees}`);
      } else { 
        console.log(`[PAYMENT_SERVICE_INFO] Simulated ${method} direct API failure. Simulating USSD push fallback to user ${donorName} (phone: ${phoneNumber || 'N/A'}) for amount ${amount} ${currency}.`);
        paymentGatewayResult = {
          success: false, // Keep success as false for USSD to indicate it's not instantly confirmed by this service
          error: `Simulated ${method} API failure. A USSD prompt would be sent to your phone to complete the payment of ${amount} ${currency}. Please check your phone.`,
           message: `Failed to initiate ${method} payment directly. A USSD prompt has been sent to your phone number for ${currency} ${amount}. Please complete the payment on your phone.`
        };
         console.warn(`[PAYMENT_SERVICE_WARN] Simulated ${method} USSD fallback. User interaction required.`);
      }
      break;
    case 'card':
    case 'paypal':
       const cardSuccessRate = 0.8; // 80% success rate
       if (Math.random() < cardSuccessRate) { 
        simulatedFees = Math.round(amount * MOCK_FEE_PERCENTAGE_CARD * 100) / 100; // Calculate fees
        paymentGatewayResult = {
          success: true,
          transactionId: `SIM_CARD_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_EXT_${Date.now()}`,
          message: `Payment of ${currency} ${amount} via ${method} for "${campaignName}" processed successfully.${successMessageSuffix}`,
          fees: simulatedFees,
        };
        console.log(`[PAYMENT_SERVICE_SUCCESS] Simulated ${method} success. TxID: ${paymentGatewayResult.transactionId}, Fees: ${simulatedFees}`);
      } else {
        paymentGatewayResult = {
          success: false,
          error: 'Simulated card/PayPal transaction failure (e.g., declined, fraud check).',
          message: `Your ${method} payment of ${currency} ${amount} for "${campaignName}" was declined. Please try a different card or payment method.`
        };
         console.warn(`[PAYMENT_SERVICE_WARN] Simulated ${method} transaction failure.`);
      }
      break;
    case 'worldremit':
    case 'nala':
    case 'sendwave':
       const originalAmount = amount;
       const bufferedAmount = originalAmount * (1 + FX_BUFFER_PERCENTAGE);
       simulatedFees = Math.round(originalAmount * MOCK_FEE_PERCENTAGE_INTL * 100) / 100 + 50; // Example: % + fixed fee in KES
       console.log(`[PAYMENT_SERVICE_INFO] International payment via ${method}. Original amount: ${originalAmount} ${currency}. FX Buffer: ${FX_BUFFER_PERCENTAGE*100}%. Buffered amount for processing: ${bufferedAmount.toFixed(2)} ${currency}. Simulated fees: ${simulatedFees}`);
       
       paymentGatewayResult = {
          success: true, // Acknowledged, not necessarily instantly successful
          transactionId: `SIM_INTL_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_INTL_${Date.now()}`,
          message: `International payment via ${method} for "${campaignName}" of ${currency} ${originalAmount} acknowledged. This may take some time to reflect due to FX processing.${successMessageSuffix}`,
          fees: simulatedFees,
        };
        console.log(`[PAYMENT_SERVICE_SUCCESS] Simulated ${method} acknowledgement. TxID: ${paymentGatewayResult.transactionId}, Fees: ${simulatedFees}`);
        break;
    default:
      console.error(`[PAYMENT_SERVICE_ERROR] Unsupported payment method: ${method}`);
      paymentGatewayResult = {
        success: false,
        error: `Unsupported payment method: ${method}.`,
        message: `The payment method "${method}" is not supported at this time.`,
      };
      break;
  }

  if (paymentGatewayResult.success && paymentGatewayResult.transactionId) {
    if (amount > 100000 && currency === "KES") { 
      console.warn(`[AML_FLAG_TRIGGERED] Large transaction detected: ${amount} ${currency} from ${donorName} for campaign "${campaignName}". Transaction ID: ${paymentGatewayResult.transactionId}. Further review may be needed in a production system.`);
    }
    console.log(`[PAYMENT_SERVICE_INFO] Transaction ${paymentGatewayResult.transactionId} processed with status: ${paymentGatewayResult.success ? 'Success/Acknowledged' : 'Failed'}. Message: ${paymentGatewayResult.message}, Fees: ${paymentGatewayResult.fees || 0}`);
  } else if (!paymentGatewayResult.success) {
     console.warn(`[PAYMENT_SERVICE_INFO] Payment attempt failed or requires external action. Method: ${method}, Error: ${paymentGatewayResult.error}`);
  }


  return paymentGatewayResult;
}

