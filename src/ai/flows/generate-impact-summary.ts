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
  console.info('[GENERATE_IMPACT_STORY_FLOW_INFO] Called generateImpactStorySummary with input related to mediaDataUri:', input.mediaDataUri ? 'provided' : 'not provided');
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
    console.info('[GENERATE_IMPACT_STORY_FLOW_INFO] Starting flow for mediaDataUri:', input.mediaDataUri ? 'provided' : 'not provided');
    try {
      const {output} = await prompt(input);
      if (!output) {
        console.error('[GENERATE_IMPACT_STORY_FLOW_ERROR] AI prompt did not return output for input (mediaDataUri):', input.mediaDataUri ? 'provided' : 'not provided');
        throw new Error('Failed to generate impact story summary: No output from AI.');
      }
      console.info('[GENERATE_IMPACT_STORY_FLOW_SUCCESS] Successfully generated summary for media related to (mediaDataUri):', input.mediaDataUri ? 'provided' : 'not provided');
      return output;
    } catch (error: any) {
      console.error('[GENERATE_IMPACT_STORY_FLOW_ERROR] Error in generateImpactStorySummaryFlow:', {errorMessage: error.message, errorStack: error.stack, inputMediaDataUri: input.mediaDataUri ? 'provided' : 'not provided'});
      // Re-throw to allow calling action/function to handle or display to user
      throw new Error(`AI generation failed for impact story summary: ${error.message}`);
    }
  }
);
