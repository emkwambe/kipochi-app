
'use server';
/**
 * @fileOverview A Genkit flow for generating a visual dashboard image of a campaign's status.
 *
 * - generateCampaignStatusImage - A function that generates a visual summary for a campaign.
 * - GenerateCampaignStatusImageInput - The input type for the function.
 * - GenerateCampaignStatusImageOutput - The return type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { campaignService } from '@/services/campaignService';
import { cache, cacheUtils } from '@/lib/cache';


const GenerateCampaignStatusImageInputSchema = z.object({
  campaignId: z.string().describe('The ID of the campaign to generate a status image for.'),
});
export type GenerateCampaignStatusImageInput = z.infer<
  typeof GenerateCampaignStatusImageInputSchema
>;

const GenerateCampaignStatusImageOutputSchema = z.object({
  statusImageUri: z
    .string()
    .describe(
      "A data URI of the generated campaign status image, must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type GenerateCampaignStatusImageOutput = z.infer<
  typeof GenerateCampaignStatusImageOutputSchema
>;

const CACHE_TTL_SECONDS = 300; // 5 minutes

export async function generateCampaignStatusImage(
  input: GenerateCampaignStatusImageInput
): Promise<GenerateCampaignStatusImageOutput> {
  console.info(`[GENERATE_STATUS_IMAGE_WRAPPER_INFO] Called generateCampaignStatusImage for campaign: ${input.campaignId}.`);
  
  const cacheKey = `campaign_status_image:${input.campaignId}`;

  return cache.getOrSet(
    cacheKey,
    () => generateCampaignStatusImageFlow(input),
    { ttl: CACHE_TTL_SECONDS }
  );
}

const generateCampaignStatusImageFlow = ai.defineFlow(
  {
    name: 'generateCampaignStatusImageFlow',
    inputSchema: GenerateCampaignStatusImageInputSchema,
    outputSchema: GenerateCampaignStatusImageOutputSchema,
  },
  async ({ campaignId }) => {
    console.info(`[GENERATE_STATUS_IMAGE_FLOW_START_INFO] Starting flow for campaign: ${campaignId}.`);
    
    const campaign = await campaignService.getById(campaignId);
    if (!campaign) {
      console.error(`[GENERATE_STATUS_IMAGE_FLOW_ERROR] Campaign not found for ID: ${campaignId}`);
      throw new Error(`Campaign with ID ${campaignId} not found.`);
    }

    const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
    const successfulDonationsCount = campaign.donations.filter(d => d.status === 'succeeded').length;

    const promptText = `
      You are an AI assistant designed to generate visual dashboards for fundraising campaigns.
      Create a visually appealing and modern dashboard image summarizing the status of the following campaign.

      The dashboard should have a deep green (#1A5248) background with warm gold (#FFC107) and light calming green (#E0F2E9) text and accents. Use a clean, bold, and readable typography.
      
      Include the following statistics clearly in the image:
      - Campaign Name: "${campaign.name}"
      - Current Amount Raised (Net): ${campaign.currentAmount.toLocaleString()} ${campaign.currency}
      - Goal Amount: ${campaign.goalAmount.toLocaleString()} ${campaign.currency}
      - Progress: ${progress.toFixed(1)}%
      - Total Donations: ${successfulDonationsCount}

      Present the "Progress" statistic prominently, perhaps using a circular progress bar or a large percentage display.
      
      The image should be suitable for sharing on WhatsApp.
      Output the image as a data URI.
    `;
    
    console.info(`[GENERATE_STATUS_IMAGE_FLOW_AI_CALL_INFO] Calling ai.generate for campaign: ${campaignId}.`);
      
    const {media} = await ai.generate({
      model: 'googleai/gemini-2.0-flash-preview-image-generation',
      prompt: promptText, 
      config: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    });
      
    if (media && media.url) {
      console.info(`[GENERATE_STATUS_IMAGE_FLOW_SUCCESS] Successfully generated status image for campaign: ${campaignId}.`);
      return {statusImageUri: media.url};
    }
    
    console.error("[GENERATE_STATUS_IMAGE_FLOW_ERROR] Failed to generate status image, media object or URL is undefined for campaign:", campaignId);
    throw new Error('Failed to generate campaign status image.');
  }
);
