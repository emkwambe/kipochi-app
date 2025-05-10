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
}

// Define FX Buffer Percentage
const FX_BUFFER_PERCENTAGE = 0.05; // 5% buffer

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
    `[PAYMENT_SERVICE_INFO] Simulating payment process for: ${method}, Amount: ${amount} ${currency}, Donor: ${donorName}, Campaign: ${campaignName}${phoneNumber ? `, Phone: ${phoneNumber}` : ''}${isRecurring ? ', Type: Recurring (Initial)' : ''}`
  );

  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1000));

  let paymentGatewayResult: PaymentResult;
  let successMessageSuffix = isRecurring ? ' This is the first payment of a recurring series.' : '';


  // Simulate different outcomes based on payment method for demonstration
  switch (method.toLowerCase()) {
    case 'm-pesa':
    case 'airtel money':
      if (Math.random() > 0.1) { 
        paymentGatewayResult = {
          success: true,
          transactionId: `SIM_MP_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_MOB_${Date.now()}`,
          message: `Payment of ${currency} ${amount} via ${method} for "${campaignName}" initiated successfully. Waiting for confirmation.${successMessageSuffix}`,
        };
      } else { 
        console.log(`[PAYMENT_SERVICE_INFO] Direct API for ${method} failed. Simulating USSD push fallback to user ${donorName} (phone: ${phoneNumber || 'N/A'}) for amount ${amount} ${currency}.`);
        paymentGatewayResult = {
          success: false, 
          error: `Simulated ${method} API failure. A USSD prompt would be sent to your phone to complete the payment of ${amount} ${currency}. Please check your phone.`,
        };
      }
      break;
    case 'card':
    case 'paypal':
       if (Math.random() > 0.2) { 
        paymentGatewayResult = {
          success: true,
          transactionId: `SIM_CARD_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_EXT_${Date.now()}`,
          message: `Payment of ${currency} ${amount} via ${method} for "${campaignName}" processed successfully.${successMessageSuffix}`,
        };
      } else {
        paymentGatewayResult = {
          success: false,
          error: 'Simulated card/PayPal transaction failure (e.g., declined, fraud check).',
        };
      }
      break;
    case 'worldremit':
    case 'nala':
    case 'sendwave':
       const originalAmount = amount;
       const bufferedAmount = originalAmount * (1 + FX_BUFFER_PERCENTAGE);
       console.log(`[PAYMENT_SERVICE_INFO] International payment via ${method}. Original amount: ${originalAmount} ${currency}. FX Buffer: ${FX_BUFFER_PERCENTAGE*100}%. Buffered amount for processing: ${bufferedAmount.toFixed(2)} ${currency}.`);
       
       paymentGatewayResult = {
          success: true,
          transactionId: `SIM_INTL_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_INTL_${Date.now()}`,
          message: `International payment via ${method} for "${campaignName}" of ${currency} ${originalAmount} acknowledged. An FX buffer was applied for processing.${successMessageSuffix}`,
        };
        break;
    default:
      paymentGatewayResult = {
        success: false,
        error: `Unsupported payment method: ${method}.`,
      };
      break;
  }

  if (paymentGatewayResult.success) {
    if (amount > 100000 && currency === "KES") { 
      console.warn(`[AML_FLAG] Large transaction detected: ${amount} ${currency} from ${donorName} for campaign "${campaignName}". Transaction ID: ${paymentGatewayResult.transactionId}. Further review may be needed in a production system.`);
    }
    console.log(`[PAYMENT_SERVICE_INFO] Transaction ${paymentGatewayResult.transactionId} recorded (simulated).`);
  }


  return paymentGatewayResult;
}

