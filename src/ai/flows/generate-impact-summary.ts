'use server';

/**
 * @fileOverview A flow for generating short, engaging summaries of impact stories from uploaded images and videos.
 *
 * - generateImpactStorySummary - A function that handles the generation of impact story summaries.
 * - GenerateImpactStorySummaryInput - The input type for the generateImpactStorySummary function.
 * - GenerateImpactStorySummaryOutput - The return type for the generateImpactStorySummary function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateImpactStorySummaryInputSchema = z.object({
  mediaDataUri: z
    .string()
    .describe(
      "A media file (image or video) as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type GenerateImpactStorySummaryInput = z.infer<typeof GenerateImpactStorySummaryInputSchema>;

const GenerateImpactStorySummaryOutputSchema = z.object({
  summary: z
    .string()
    .describe('A short, engaging one-sentence summary of the impact story.'),
});
export type GenerateImpactStorySummaryOutput = z.infer<typeof GenerateImpactStorySummaryOutputSchema>;

export async function generateImpactStorySummary(
  input: GenerateImpactStorySummaryInput
): Promise<GenerateImpactStorySummaryOutput> {
  return generateImpactStorySummaryFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateImpactStorySummaryPrompt',
  input: {schema: GenerateImpactStorySummaryInputSchema},
  output: {schema: GenerateImpactStorySummaryOutputSchema},
  prompt: `You are an expert in creating compelling impact stories for fundraising campaigns.\
  Given the following image or video, generate a short, one-sentence summary that highlights the positive impact of the campaign.\
  Focus on the beneficiaries and the difference being made.\

  Media: {{media url=mediaDataUri}}`,
});

const generateImpactStorySummaryFlow = ai.defineFlow(
  {
    name: 'generateImpactStorySummaryFlow',
    inputSchema: GenerateImpactStorySummaryInputSchema,
    outputSchema: GenerateImpactStorySummaryOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
