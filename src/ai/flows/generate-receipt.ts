// src/ai/flows/generate-receipt.ts
'use server';
/**
 * @fileOverview This file defines a Genkit flow for generating automated receipts for donations.
 *
 * - generateAutomatedReceipt - A function that generates a visual receipt for a donation.
 * - GenerateAutomatedReceiptInput - The input type for the generateAutomatedReceipt function.
 * - GenerateAutomatedReceiptOutput - The return type for the generateAutomatedReceipt function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateAutomatedReceiptInputSchema = z.object({
  donorName: z.string().describe('The name of the donor.'),
  amount: z.number().describe('The amount donated.'),
  campaignName: z.string().describe('The name of the fundraising campaign.'),
  transactionId: z.string().describe('The unique transaction ID.'),
  date: z.string().describe('The date of the transaction.'),
});
export type GenerateAutomatedReceiptInput = z.infer<
  typeof GenerateAutomatedReceiptInputSchema
>;

const GenerateAutomatedReceiptOutputSchema = z.object({
  receiptImage: z
    .string()
    .describe(
      "A data URI of the generated receipt image, must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type GenerateAutomatedReceiptOutput = z.infer<
  typeof GenerateAutomatedReceiptOutputSchema
>;

export async function generateAutomatedReceipt(
  input: GenerateAutomatedReceiptInput
): Promise<GenerateAutomatedReceiptOutput> {
  console.info(`[GENERATE_RECEIPT_FLOW_WRAPPER_INFO] Called generateAutomatedReceipt for transaction: ${input.transactionId}, Donor: ${input.donorName}.`);
  return generateAutomatedReceiptFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateAutomatedReceiptPrompt',
  input: {schema: GenerateAutomatedReceiptInputSchema},
  output: {schema: GenerateAutomatedReceiptOutputSchema},
  prompt: `You are an AI assistant designed to generate visual receipts for donations to fundraising campaigns.

  Create a visually appealing receipt image with the following details:
  - Donor Name: {{{donorName}}}
  - Amount Donated: {{{amount}}} 
  - Campaign Name: {{{campaignName}}}
  - Transaction ID: {{{transactionId}}}
  - Date: {{{date}}}

The receipt should have a deep green (#1A5248) background with warm gold (#FFC107) accents. Use a clean and readable typography.

Ensure the image is suitable for sharing on WhatsApp.

Output the image as a data URI.
`,
  config: {
    safetySettings: [
      {
        category: 'HARM_CATEGORY_HATE_SPEECH',
        threshold: 'BLOCK_ONLY_HIGH',
      },
      {
        category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
        threshold: 'BLOCK_NONE',
      },
      {
        category: 'HARM_CATEGORY_HARASSMENT',
        threshold: 'BLOCK_MEDIUM_AND_ABOVE',
      },
      {
        category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
        threshold: 'BLOCK_LOW_AND_ABOVE',
      },
    ],
  },
});

const generateAutomatedReceiptFlow = ai.defineFlow(
  {
    name: 'generateAutomatedReceiptFlow',
    inputSchema: GenerateAutomatedReceiptInputSchema,
    outputSchema: GenerateAutomatedReceiptOutputSchema,
  },
  async input => {
    console.info(`[GENERATE_RECEIPT_FLOW_START_INFO] Starting flow for transaction: ${input.transactionId}, Donor: ${input.donorName}. Input details: ${JSON.stringify(input)}`);
    try {
      const promptText = prompt(input).prompt; // Get the compiled prompt text
      console.info(`[GENERATE_RECEIPT_FLOW_AI_CALL_INFO] Calling ai.generate with model googleai/gemini-2.0-flash-exp. Prompt (first 100 chars): ${promptText.substring(0,100)}...`);
      
      const {media} = await ai.generate({
        model: 'googleai/gemini-2.0-flash-exp',
        prompt: promptText, 
        config: {
          responseModalities: ['TEXT', 'IMAGE'], // TEXT modality is also required for gemini-2.0-flash-exp image generation
        },
      });
      
      if (media && media.url) {
        console.info(`[GENERATE_RECEIPT_FLOW_SUCCESS] Successfully generated receipt image for transaction: ${input.transactionId}. Media URL (first 50 chars): ${media.url.substring(0,50)}...`);
        return {receiptImage: media.url};
      }
      
      console.error("[GENERATE_RECEIPT_FLOW_ERROR] Failed to generate receipt image, media object or URL is undefined for transaction:", input.transactionId, {inputData: input, mediaReceived: media});
      // Fallback to placeholder if image generation fails or returns no URL
      return {receiptImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='};
    } catch (error: any) {
      console.error('[GENERATE_RECEIPT_FLOW_ERROR] Error in generateAutomatedReceiptFlow for transaction:', input.transactionId, {errorMessage: error.message, errorStack: error.stack, inputData: input});
      // Fallback to placeholder on any other error during generation
      return {receiptImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='}; 
    }
  }
);

