
'use server';
/**
 * @fileOverview A Genkit flow for simulating sending WhatsApp messages.
 *
 * - sendWhatsAppMessage - A function to simulate sending a WhatsApp message.
 */

import {ai} from '@/ai/genkit';
import {
  SendWhatsAppMessageInputSchema,
  type SendWhatsAppMessageInput,
  SendWhatsAppMessageOutputSchema,
  type SendWhatsAppMessageOutput,
  type WhatsAppInteractiveMessage
} from '@/ai/types/whatsapp-message-types';

export async function sendWhatsAppMessage(input: SendWhatsAppMessageInput): Promise<SendWhatsAppMessageOutput> {
  console.info(`[SEND_WHATSAPP_MESSAGE_WRAPPER_INFO] Called sendWhatsAppMessage for recipient: ${input.phoneNumber}, Media provided: ${!!input.mediaDataUri}, Interactive: ${!!input.interactivePayload}. Message (first 50 chars): "${input.message ? input.message.substring(0,50) : 'N/A'}..."`);
  return sendWhatsAppMessageFlow(input);
}

// This is a placeholder for an actual WhatsApp sending service.
async function simulateSendWhatsAppMessageToRecipient(
  recipientPhoneNumberOrGroupId: string, 
  message?: string, 
  mediaDataUri?: string,
  interactivePayload?: WhatsAppInteractiveMessage
): Promise<{success: boolean, messageId?: string, error?: string}> {
  const baseLog = `Simulating sending WhatsApp message to Recipient/Group ID ${recipientPhoneNumberOrGroupId}`;
  let messageLog = message ? `: "${message.substring(0, 50)}..."` : "";
  if (interactivePayload) {
    const bodyText = interactivePayload.body?.text;
    const headerText = interactivePayload.header?.text;
    let interactiveDetails = ` | Interactive Type: ${interactivePayload.type}`;
    if (headerText) interactiveDetails += `, Header: "${headerText.substring(0,30)}..."`;
    if (bodyText) interactiveDetails += `, Body: "${bodyText.substring(0,30)}..."`;
    if(interactivePayload.action?.buttons) interactiveDetails += `, Buttons: ${interactivePayload.action.buttons.length}`;
    messageLog += interactiveDetails;
  }
  console.info(`[SIMULATE_WHATSAPP_SEND_INFO] ${baseLog}${messageLog}`);
  
  if (mediaDataUri) {
    console.info(`[SIMULATE_WHATSAPP_SEND_INFO] Media was included (type: ${mediaDataUri.substring(5, mediaDataUri.indexOf(';'))}, size: ${mediaDataUri.length} chars).`);
  }
  if (interactivePayload) {
     console.info(`[SIMULATE_WHATSAPP_SEND_INFO] Interactive Payload: ${JSON.stringify(interactivePayload, null, 2).substring(0, 300)}...`);
  }
  
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 400));
  
  if (!recipientPhoneNumberOrGroupId || recipientPhoneNumberOrGroupId.length < 5) { // Basic validation
    console.warn(`[SIMULATE_WHATSAPP_SEND_VALIDATION_WARN] Invalid Recipient/Group ID format for ID: ${recipientPhoneNumberOrGroupId}`);
    return { success: false, error: "Invalid Recipient/Group ID format." };
  }
  if (!message && !mediaDataUri && !interactivePayload) {
    console.warn(`[SIMULATE_WHATSAPP_SEND_VALIDATION_WARN] Message, media or interactive payload cannot be empty for Recipient/Group ID: ${recipientPhoneNumberOrGroupId}`);
    return { success: false, error: "Message, media or interactive payload cannot be empty." };
  }
  if (message && message.toLowerCase().includes("error_trigger_whatsapp")) { 
    console.warn(`[SIMULATE_WHATSAPP_SEND_ERROR_TRIGGER_WARN] Simulated WhatsApp API error trigger for Recipient/Group ID: ${recipientPhoneNumberOrGroupId}`);
    return { success: false, error: "Simulated WhatsApp API error during send."};
  }

  // Check for payload size if it's an interactive message (very basic simulation)
  if (interactivePayload) {
    const payloadString = JSON.stringify(interactivePayload);
    if (payloadString.length > 4096) { // WhatsApp has payload size limits
       console.warn(`[SIMULATE_WHATSAPP_SEND_VALIDATION_WARN] Simulated payload too large for Recipient/Group ID: ${recipientPhoneNumberOrGroupId}. Size: ${payloadString.length}`);
       return { success: false, error: "Simulated: Interactive message payload too large." };
    }
  }


  const messageId = `sim-${recipientPhoneNumberOrGroupId.startsWith('+') ? 'user' : 'group'}-${Date.now()}-${Math.random().toString(36).substring(7)}`;
  console.info(`[SIMULATE_WHATSAPP_SEND_SUCCESS] Successfully simulated sending message. ID: ${messageId} to Recipient/Group ID: ${recipientPhoneNumberOrGroupId}`);
  return { success: true, messageId };
}


const sendWhatsAppMessageFlow = ai.defineFlow(
  {
    name: 'sendWhatsAppMessageFlow',
    inputSchema: SendWhatsAppMessageInputSchema,
    outputSchema: SendWhatsAppMessageOutputSchema,
  },
  async (input) => {
    console.info(`[SEND_WHATSAPP_MESSAGE_FLOW_START_INFO] Starting flow for recipient: ${input.phoneNumber}, Media provided: ${!!input.mediaDataUri}, Interactive: ${!!input.interactivePayload}. Message (first 50 chars): "${input.message ? input.message.substring(0,50) : 'N/A'}..."`);
    
    // Simple retry mechanism simulation (1 retry on failure)
    let attempts = 0;
    const maxAttempts = 2;
    let lastError: string | undefined = 'An unknown error occurred during simulation.';

    while (attempts < maxAttempts) {
        attempts++;
        try {
            const result = await simulateSendWhatsAppMessageToRecipient(
                input.phoneNumber, 
                input.message, 
                input.mediaDataUri,
                input.interactivePayload
            );

            if (result.success) {
                console.info(`[SEND_WHATSAPP_MESSAGE_FLOW_SUCCESS] Attempt ${attempts}: Simulated WhatsApp message sent. ID:`, result.messageId, 'To:', input.phoneNumber);
                return {
                    success: true,
                    messageId: result.messageId,
                };
            } else {
                lastError = result.error || 'Simulated send failure without specific error.';
                console.warn(`[SEND_WHATSAPP_MESSAGE_FLOW_ATTEMPT_FAILURE] Attempt ${attempts}: Failed to send simulated WhatsApp message. Error:`, lastError, 'To:', input.phoneNumber);
                if (attempts >= maxAttempts) {
                    console.error(`[SEND_WHATSAPP_MESSAGE_FLOW_FINAL_FAILURE] All ${maxAttempts} attempts failed for recipient ${input.phoneNumber}. Last error: ${lastError}`);
                    return { success: false, error: lastError };
                }
                // Simulate a short delay before retrying
                await new Promise(resolve => setTimeout(resolve, 500 * attempts)); 
            }
        } catch (error: any) {
            lastError = error.message || 'Unexpected error during simulation attempt.';
            console.error(`[SEND_WHATSAPP_MESSAGE_FLOW_UNEXPECTED_ERROR] Attempt ${attempts}: Unexpected error in sendWhatsAppMessageFlow:`, {errorMessage: error.message, errorStack: error.stack, inputRecipient: input.phoneNumber});
            if (attempts >= maxAttempts) {
                 console.error(`[SEND_WHATSAPP_MESSAGE_FLOW_FINAL_UNEXPECTED_ERROR] All ${maxAttempts} attempts failed due to unexpected errors for recipient ${input.phoneNumber}. Last error: ${lastError}`);
                 return { success: false, error: `An unexpected internal error occurred: ${lastError}`};
            }
             await new Promise(resolve => setTimeout(resolve, 750 * attempts));
        }
    }
    // Should not be reached if logic is correct, but as a fallback:
    return { success: false, error: `Maximum attempts (${maxAttempts}) reached. Last error: ${lastError}` };
  }
);
