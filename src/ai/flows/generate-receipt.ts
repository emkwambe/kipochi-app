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
      'A data URI of the generated receipt image, must include a MIME type and use Base64 encoding. Expected format: \'data:<mimetype>;base64,<encoded_data>\'.'
    ),
});
export type GenerateAutomatedReceiptOutput = z.infer<
  typeof GenerateAutomatedReceiptOutputSchema
>;

export async function generateAutomatedReceipt(
  input: GenerateAutomatedReceiptInput
): Promise<GenerateAutomatedReceiptOutput> {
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

Here is an example of how to define a media in the prompt, in case it is needed:
{{media url='data:<mime_type>;base64,<b64_encoded_image>'}}

Note that the model you are using is experimental and may not be very good at generating images. Try to generate it anyway. You must provide both TEXT and IMAGE in the config.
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
    const {media} = await ai.generate({
      model: 'googleai/gemini-2.0-flash-exp',
      prompt: prompt(input).prompt, // Use the prompt text directly
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    });
    // Ensure media and media.url exist before trying to access url
    if (media && media.url) {
      return {receiptImage: media.url};
    }
    // Fallback or error handling if media or media.url is undefined
    // For example, return a placeholder or throw an error
    console.error("Failed to generate receipt image, media object or URL is undefined.");
    // Returning a placeholder, adjust as needed for your application's error handling
    return {receiptImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='}; // 1x1 transparent PNG
  }
);
