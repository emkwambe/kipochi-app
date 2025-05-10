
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
async function simulateSendWhatsAppMessageToGroup(
  groupId: string, 
  message?: string, 
  mediaDataUri?: string,
  interactivePayload?: WhatsAppInteractiveMessage
): Promise<{success: boolean, messageId?: string, error?: string}> {
  const baseLog = `Simulating sending WhatsApp message to Group ID ${groupId}`;
  let messageLog = message ? `: "${message.substring(0, 50)}..."` : "";
  if (interactivePayload) {
    messageLog += ` | Interactive Type: ${interactivePayload.type}, Body: "${interactivePayload.body.text.substring(0,30)}..."`;
  }
  console.info(`[SIMULATE_WHATSAPP_SEND_INFO] ${baseLog}${messageLog}`);
  
  if (mediaDataUri) {
    console.info(`[SIMULATE_WHATSAPP_SEND_INFO] Media was included (type: ${mediaDataUri.substring(5, mediaDataUri.indexOf(';'))}, size: ${mediaDataUri.length} chars).`);
  }
  if (interactivePayload) {
     console.info(`[SIMULATE_WHATSAPP_SEND_INFO] Interactive Payload: ${JSON.stringify(interactivePayload, null, 2).substring(0, 200)}...`);
  }
  
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 500));
  
  if (!groupId || groupId.length < 5) {
    console.warn(`[SIMULATE_WHATSAPP_SEND_VALIDATION_WARN] Invalid Group ID format for ID: ${groupId}`);
    return { success: false, error: "Invalid Group ID format." };
  }
  if (!message && !mediaDataUri && !interactivePayload) {
    console.warn(`[SIMULATE_WHATSAPP_SEND_VALIDATION_WARN] Message, media or interactive payload cannot be empty for Group ID: ${groupId}`);
    return { success: false, error: "Message, media or interactive payload cannot be empty." };
  }
  if (message && message.toLowerCase().includes("error_trigger_whatsapp")) { 
    console.warn(`[SIMULATE_WHATSAPP_SEND_ERROR_TRIGGER_WARN] Simulated WhatsApp API error trigger for Group ID: ${groupId}`);
    return { success: false, error: "Simulated WhatsApp API error during send."};
  }

  const messageId = `sim-group-${Date.now()}-${Math.random().toString(36).substring(7)}`;
  console.info(`[SIMULATE_WHATSAPP_SEND_SUCCESS] Successfully simulated sending message. ID: ${messageId} to Group ID: ${groupId}`);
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
    try {
      const result = await simulateSendWhatsAppMessageToGroup(
        input.phoneNumber, 
        input.message, 
        input.mediaDataUri,
        input.interactivePayload
      );

      if (result.success) {
        console.info('[SEND_WHATSAPP_MESSAGE_FLOW_SUCCESS] Simulated WhatsApp message sent. ID:', result.messageId, 'To:', input.phoneNumber);
        return {
          success: true,
          messageId: result.messageId,
        };
      } else {
        console.error('[SEND_WHATSAPP_MESSAGE_FLOW_FAILURE] Failed to send simulated WhatsApp message. Error:', result.error, 'To:', input.phoneNumber);
        return {
          success: false,
          error: result.error || 'An unknown error occurred while sending the WhatsApp message.',
        };
      }
    } catch (error: any) {
       console.error('[SEND_WHATSAPP_MESSAGE_FLOW_ERROR] Unexpected error in sendWhatsAppMessageFlow:', {errorMessage: error.message, errorStack: error.stack, inputRecipient: input.phoneNumber});
       return {
         success: false,
         error: `An unexpected internal error occurred: ${error.message}`,
       };
    }
  }
);
