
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

const WhatsAppButtonSchema = z.object({
  type: z.literal("reply"),
  reply: z.object({
    id: z.string().max(256, "Button ID max length is 256 chars"),
    title: z.string().max(20, "Button title max length is 20 chars"),
  }),
});

const WhatsAppInteractiveActionSchema = z.object({
  buttons: z.array(WhatsAppButtonSchema).min(1).max(3, "Must have 1 to 3 buttons"),
  // sections: z.array(...).optional() // For list messages
});

const WhatsAppInteractiveHeaderSchema = z.object({
  type: z.enum(["text", "video", "image", "document"]),
  text: z.string().max(60, "Header text max length is 60 chars").optional(),
  // video, image, document would have 'link' or 'id' properties
}).optional();

const WhatsAppInteractiveBodySchema = z.object({
  text: z.string().max(1024, "Body text max length is 1024 chars"),
});

const WhatsAppInteractiveFooterSchema = z.object({
  text: z.string().max(60, "Footer text max length is 60 chars"),
}).optional();

export const WhatsAppInteractiveMessageSchema = z.object({
  type: z.enum(["button", "list", "product", "product_list"]), // Added product/product_list for future
  header: WhatsAppInteractiveHeaderSchema,
  body: WhatsAppInteractiveBodySchema,
  footer: WhatsAppInteractiveFooterSchema,
  action: WhatsAppInteractiveActionSchema, // Currently only for button type. List/Product have different action structures.
});
export type WhatsAppInteractiveMessage = z.infer<typeof WhatsAppInteractiveMessageSchema>;


const SendWhatsAppMessageInputSchema = z.object({
  phoneNumber: z.string().describe('The recipient\'s phone number or Group ID in a recognizable format (e.g., +12223334444 or a group identifier).'),
  message: z.string().optional().describe('The text message content to send. Required if interactivePayload is not provided.'),
  mediaDataUri: z.string().optional().describe(
    "Optional media (image or video) as a data URI. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
  ),
  interactivePayload: WhatsAppInteractiveMessageSchema.optional().describe(
    "Optional payload for sending interactive WhatsApp messages (e.g., buttons, lists)."
  ),
}).refine(data => data.message || data.interactivePayload, {
  message: "Either message or interactivePayload must be provided.",
});

export type SendWhatsAppMessageInput = z.infer<typeof SendWhatsAppMessageInputSchema>;

const SendWhatsAppMessageOutputSchema = z.object({
  success: z.boolean().describe('Whether the message was "sent" successfully.'),
  messageId: z.string().optional().describe('A simulated message ID if sending was successful.'),
  error: z.string().optional().describe('An error message if sending failed.'),
});
export type SendWhatsAppMessageOutput = z.infer<typeof SendWhatsAppMessageOutputSchema>;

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

