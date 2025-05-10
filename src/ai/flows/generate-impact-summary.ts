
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
  console.info(`[GENERATE_IMPACT_STORY_WRAPPER_INFO] Called generateImpactStorySummary. Media provided: ${input.mediaDataUri ? 'Yes' : 'No'}`);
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
    console.info(`[GENERATE_IMPACT_STORY_FLOW_START_INFO] Starting flow. Media provided: ${input.mediaDataUri ? 'Yes' : 'No'}. Media URI (first 50 chars): ${input.mediaDataUri ? input.mediaDataUri.substring(0,50) + '...' : 'N/A'}`);
    try {
      console.info(`[GENERATE_IMPACT_STORY_FLOW_AI_CALL_INFO] Calling prompt with input. Media provided: ${input.mediaDataUri ? 'Yes' : 'No'}`);
      const {output} = await prompt(input);
      if (!output) {
        console.error('[GENERATE_IMPACT_STORY_FLOW_ERROR] AI prompt did not return output.', {inputMediaProvided: input.mediaDataUri ? 'Yes' : 'No'});
        throw new Error('Failed to generate impact story summary: No output from AI.');
      }
      console.info(`[GENERATE_IMPACT_STORY_FLOW_SUCCESS] Successfully generated summary. Summary (first 50 chars): ${output.summary ? output.summary.substring(0,50) + '...' : 'N/A'}`);
      return output;
    } catch (error: any) {
      console.error('[GENERATE_IMPACT_STORY_FLOW_ERROR] Error in generateImpactStorySummaryFlow:', {errorMessage: error.message, errorStack: error.stack, inputMediaProvided: input.mediaDataUri ? 'Yes' : 'No'});
      // Re-throw to allow calling action/function to handle or display to user
      throw new Error(`AI generation failed for impact story summary: ${error.message}`);
    }
  }
);

