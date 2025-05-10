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

/**
 * Simulates processing a payment through a specified payment gateway.
 * In a real application, this would involve API calls to the respective payment providers.
 * @param method The payment method (e.g., "M-Pesa", "Airtel Money").
 * @param amount The amount to be paid.
 * @param currency The currency of the payment.
 * @param donorName The name of the donor.
 * @param campaignName The name of the campaign.
 * @param phoneNumber Optional phone number for mobile money transactions.
 * @returns A promise resolving to a PaymentResult object.
 */
export async function processPayment(
  method: string,
  amount: number,
  currency: string,
  donorName: string,
  campaignName: string,
  phoneNumber?: string // Optional, might be relevant for mobile money
): Promise<PaymentResult> {
  console.log(
    `[PAYMENT_SERVICE_INFO] Simulating payment process for: ${method}, Amount: ${amount} ${currency}, Donor: ${donorName}, Campaign: ${campaignName}${phoneNumber ? `, Phone: ${phoneNumber}` : ''}`
  );

  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1000));

  let paymentGatewayResult: PaymentResult;

  // Simulate different outcomes based on payment method for demonstration
  switch (method.toLowerCase()) {
    case 'm-pesa':
    case 'airtel money':
      // Simulate a higher chance of success for mobile money
      if (Math.random() > 0.1) { // 90% success rate
        paymentGatewayResult = {
          success: true,
          transactionId: `SIM_MP_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_MOB_${Date.now()}`,
          message: `Payment of ${currency} ${amount} via ${method} for "${campaignName}" initiated successfully. Waiting for confirmation.`,
        };
      } else {
        paymentGatewayResult = {
          success: false,
          error: 'Simulated mobile money transaction failure (e.g., insufficient funds, timeout).',
        };
      }
      break;
    case 'card':
    case 'paypal':
      // Simulate a slightly lower success rate for card/paypal or more complex flows
       if (Math.random() > 0.2) { // 80% success rate
        paymentGatewayResult = {
          success: true,
          transactionId: `SIM_CARD_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_EXT_${Date.now()}`,
          message: `Payment of ${currency} ${amount} via ${method} for "${campaignName}" processed successfully.`,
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
       paymentGatewayResult = { // Assume these are more manual or always successful in simulation
          success: true,
          transactionId: `SIM_INTL_${Date.now()}${Math.random().toString(36).substring(2, 8)}`,
          paymentGatewayReference: `REF_INTL_${Date.now()}`,
          message: `International payment via ${method} for "${campaignName}" of ${currency} ${amount} acknowledged.`,
        };
        break;
    default:
      paymentGatewayResult = {
        success: false,
        error: `Unsupported payment method: ${method}.`,
      };
      break;
  }

  // Conceptual AML/Transaction Monitoring (Basic Example)
  if (paymentGatewayResult.success) {
    if (amount > 100000 && currency === "KES") { // Example threshold: 100,000 KES
      console.warn(`[AML_FLAG] Large transaction detected: ${amount} ${currency} from ${donorName} for campaign "${campaignName}". Transaction ID: ${paymentGatewayResult.transactionId}. Further review may be needed in a production system.`);
    }
    // In a real system, you'd log this transaction to a database and have rules to flag suspicious patterns
    // (e.g., multiple high-value donations from the same source in a short period, donations to high-risk campaigns, etc.)
    console.log(`[PAYMENT_SERVICE_INFO] Transaction ${paymentGatewayResult.transactionId} recorded (simulated).`);
  }


  return paymentGatewayResult;
}
