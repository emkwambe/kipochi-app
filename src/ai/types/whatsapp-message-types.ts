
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
  // TODO: Add support for sections for 'list' type messages if needed
  // sections: z.array(WhatsAppSectionSchema).min(1).max(10).optional(),
});

export const WhatsAppInteractiveHeaderSchema = z.object({
  type: z.enum(["text", "video", "image", "document"]),
  text: z.string().max(60, "Header text max length is 60 chars").optional(),
  // For media headers, you'd typically provide a link or an ID of uploaded media
  // image: z.object({ link: z.string().url() }).optional(), 
  // video: z.object({ link: z.string().url() }).optional(),
  // document: z.object({ link: z.string().url() }).optional(),
}).optional();

export const WhatsAppInteractiveBodySchema = z.object({
  text: z.string().max(1024, "Body text max length is 1024 chars"),
});

export const WhatsAppInteractiveFooterSchema = z.object({
  text: z.string().max(60, "Footer text max length is 60 chars"),
}).optional();

export const WhatsAppInteractiveMessageSchema = z.object({
  type: z.enum(["button", "list"]), // Simplified to button and list for now
  header: WhatsAppInteractiveHeaderSchema,
  body: WhatsAppInteractiveBodySchema,
  footer: WhatsAppInteractiveFooterSchema,
  action: WhatsAppInteractiveActionSchema, 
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
  path: ["message"], // path for error message display
});

export type SendWhatsAppMessageInput = z.infer<typeof SendWhatsAppMessageInputSchema>;

export const SendWhatsAppMessageOutputSchema = z.object({
  success: z.boolean().describe('Whether the message was "sent" successfully.'),
  messageId: z.string().optional().describe('A simulated message ID if sending was successful.'),
  error: z.string().optional().describe('An error message if sending failed.'),
});
export type SendWhatsAppMessageOutput = z.infer<typeof SendWhatsAppMessageOutputSchema>;


// --- Example of how to construct a simple button message ---
/*
const exampleInteractiveMessage: WhatsAppInteractiveMessage = {
  type: "button",
  header: { // Optional
    type: "text",
    text: "Your Order Confirmation" 
  },
  body: {
    text: "Thank you for your order! Your items will be shipped soon. Would you like to track your package or view your invoice?"
  },
  footer: { // Optional
    text: "Reply HELP for assistance."
  },
  action: {
    buttons: [
      { type: "reply", reply: { id: "track_package_123", title: "Track Package" } },
      { type: "reply", reply: { id: "view_invoice_123", title: "View Invoice" } }
    ]
  }
};
*/

// --- Example of how to construct a simple list message (conceptual, schema needs expansion for sections/rows) ---
/*
const exampleListMessage: WhatsAppInteractiveMessage = {
  type: "list",
  header: { type: "text", text: "Choose an Option" },
  body: { text: "Please select one of the following services:" },
  footer: { text: "Tap to choose" },
  action: {
    // button: "View Options", // The text on the button that opens the list
    // sections: [
    //   {
    //     title: "Services",
    //     rows: [
    //       { id: "service_A", title: "Service A", description: "Details about Service A" },
    //       { id: "service_B", title: "Service B", description: "Details about Service B" }
    //     ]
    //   },
    //    {
    //     title: "Support",
    //     rows: [
    //       { id: "faq", title: "FAQ"},
    //       { id: "contact_us", title: "Contact Us"}
    //     ]
    //   }
    // ]
    // This part needs a proper WhatsAppSectionSchema and WhatsAppRowSchema
    buttons: [] // Placeholder - action for list is different, typically 'button' text and 'sections'
  }
};
*/
