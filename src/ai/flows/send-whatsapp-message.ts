
'use server';
/**
 * @fileOverview A Genkit flow for simulating sending WhatsApp messages.
 *
 * - sendWhatsAppMessage - A function to simulate sending a WhatsApp message.
 * - SendWhatsAppMessageInput - The input type for the sendWhatsAppMessage function.
 * - SendWhatsAppMessageOutput - The return type for the sendWhatsAppMessage function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SendWhatsAppMessageInputSchema = z.object({
  phoneNumber: z.string().describe('The recipient\'s phone number or Group ID in a recognizable format (e.g., +12223334444 or a group identifier).'),
  message: z.string().describe('The text message content to send.'),
  mediaDataUri: z.string().optional().describe(
    "Optional media (image or video) as a data URI. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
  ),
});
export type SendWhatsAppMessageInput = z.infer<typeof SendWhatsAppMessageInputSchema>;

const SendWhatsAppMessageOutputSchema = z.object({
  success: z.boolean().describe('Whether the message was "sent" successfully.'),
  messageId: z.string().optional().describe('A simulated message ID if sending was successful.'),
  error: z.string().optional().describe('An error message if sending failed.'),
});
export type SendWhatsAppMessageOutput = z.infer<typeof SendWhatsAppMessageOutputSchema>;

export async function sendWhatsAppMessage(input: SendWhatsAppMessageInput): Promise<SendWhatsAppMessageOutput> {
  console.info(`[SEND_WHATSAPP_MESSAGE_WRAPPER_INFO] Called sendWhatsAppMessage for recipient: ${input.phoneNumber}, Media provided: ${!!input.mediaDataUri}. Message (first 50 chars): "${input.message.substring(0,50)}..."`);
  return sendWhatsAppMessageFlow(input);
}

// This is a placeholder for an actual WhatsApp sending service.
async function simulateSendWhatsAppMessageToGroup(groupId: string, message: string, mediaDataUri?: string): Promise<{success: boolean, messageId?: string, error?: string}> {
  console.info(`[SIMULATE_WHATSAPP_SEND_INFO] Simulating sending WhatsApp message to Group ID ${groupId}: "${message.substring(0, 50)}..."`);
  if (mediaDataUri) {
    console.info(`[SIMULATE_WHATSAPP_SEND_INFO] Media was included (type: ${mediaDataUri.substring(5, mediaDataUri.indexOf(';'))}, size: ${mediaDataUri.length} chars).`);
  }
  
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 500));
  
  if (!groupId || groupId.length < 5) {
    console.warn(`[SIMULATE_WHATSAPP_SEND_VALIDATION_WARN] Invalid Group ID format for ID: ${groupId}`);
    return { success: false, error: "Invalid Group ID format." };
  }
  if (message.length === 0 && !mediaDataUri) {
    console.warn(`[SIMULATE_WHATSAPP_SEND_VALIDATION_WARN] Message or media cannot be empty for Group ID: ${groupId}`);
    return { success: false, error: "Message or media cannot be empty." };
  }
  if (message.toLowerCase().includes("error_trigger_whatsapp")) { 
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
    console.info(`[SEND_WHATSAPP_MESSAGE_FLOW_START_INFO] Starting flow for recipient: ${input.phoneNumber}, Media provided: ${!!input.mediaDataUri}. Message (first 50 chars): "${input.message.substring(0,50)}..."`);
    try {
      const result = await simulateSendWhatsAppMessageToGroup(input.phoneNumber, input.message, input.mediaDataUri);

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

