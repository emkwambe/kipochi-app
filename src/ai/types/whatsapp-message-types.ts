
import { z } from 'genkit';

export const WhatsAppButtonSchema = z.object({
  type: z.literal("reply"),
  reply: z.object({
    id: z.string().max(256, "Button ID max length is 256 chars"),
    title: z.string().max(20, "Button title max length is 20 chars"),
  }),
});

export const WhatsAppInteractiveActionSchema = z.object({
  buttons: z.array(WhatsAppButtonSchema).min(1).max(3, "Must have 1 to 3 buttons"),
  // sections: z.array(...).optional() // For list messages
});

export const WhatsAppInteractiveHeaderSchema = z.object({
  type: z.enum(["text", "video", "image", "document"]),
  text: z.string().max(60, "Header text max length is 60 chars").optional(),
  // video, image, document would have 'link' or 'id' properties
}).optional();

export const WhatsAppInteractiveBodySchema = z.object({
  text: z.string().max(1024, "Body text max length is 1024 chars"),
});

export const WhatsAppInteractiveFooterSchema = z.object({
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


export const SendWhatsAppMessageInputSchema = z.object({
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

export const SendWhatsAppMessageOutputSchema = z.object({
  success: z.boolean().describe('Whether the message was "sent" successfully.'),
  messageId: z.string().optional().describe('A simulated message ID if sending was successful.'),
  error: z.string().optional().describe('An error message if sending failed.'),
});
export type SendWhatsAppMessageOutput = z.infer<typeof SendWhatsAppMessageOutputSchema>;
