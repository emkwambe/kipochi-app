// src/lib/actions.ts
"use server";

import { z } from "zod";
import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage, type SendWhatsAppMessageOutput } from "@/ai/flows/send-whatsapp-message";
import { processPayment, type PaymentResult } from "@/services/paymentService";
import type { Campaign, Donation, ImpactStory } from "./types";

const pseudoUuidV4 = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

// --- Zod Schemas for Action Inputs ---

const CreateCampaignActionInputSchema = z.object({
  name: z.string().min(3, "Campaign name must be at least 3 characters."),
  description: z.string().min(10, "Description must be at least 10 characters."),
  goalAmount: z.number().positive("Goal amount must be positive."),
  creatorName: z.string().min(2, "Creator name must be at least 2 characters."),
  currency: z.string().length(3, "Currency code must be 3 characters.").optional().default("KES"),
  category: z.string().min(3, "Category is required.").optional().default("General"),
  endDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "End date must be a valid date string."
  }).refine(val => !val || new Date(val) > new Date(), {
    message: "End date must be in the future."
  }),
  coverImage: z.string().url("Cover image must be a valid URL.").optional().or(z.literal('')),
  isGroupOnly: z.boolean().optional().default(false),
  whatsAppGroupId: z.string().optional().or(z.literal('')),
});
type CreateCampaignActionInput = z.infer<typeof CreateCampaignActionInputSchema>;


const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  campaignName: z.string().min(1, "Campaign name is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."),
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.string().min(3, "Payment method is required."),
});
type MakeDonationActionInput = z.infer<typeof MakeDonationActionInputSchema>;


const GenerateStorySummaryActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  title: z.string().min(3, "Story title must be at least 3 characters."),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI."),
});
type GenerateStorySummaryActionInput = z.infer<typeof GenerateStorySummaryActionInputSchema>;


const NotifyWhatsAppGroupActionInputSchema = z.object({
  groupId: z.string().min(5, "WhatsApp Group ID must be valid."), // Basic validation for group ID
  campaignName: z.string().min(1, "Campaign name is required."),
  storyTitle: z.string().optional(), 
  storySummary: z.string().optional(),
});
type NotifyWhatsAppGroupActionInput = z.infer<typeof NotifyWhatsAppGroupActionInputSchema>;


// --- Server Actions ---

export async function createCampaignAction(
  rawData: CreateCampaignActionInput
): Promise<Campaign> {
  const validationResult = CreateCampaignActionInputSchema.safeParse(rawData);
  if (!validationResult.success) {
    console.error("Server Action: Create campaign validation failed", validationResult.error.flatten());
    throw new Error(`Invalid campaign data: ${validationResult.error.flatten().fieldErrors}`);
  }
  const data = validationResult.data;
  console.log("Server Action: Creating campaign", data);

  const newCampaign: Campaign = {
    ...data,
    id: data.name.toLowerCase().replace(/\s+/g, '-') + '-' + pseudoUuidV4().slice(0,4),
    currentAmount: 0,
    donations: [],
    impactStories: [],
    startDate: new Date().toISOString(),
  };
  
  await new Promise(resolve => setTimeout(resolve, 500)); 
  
  return newCampaign;
}

interface MakeDonationOutput extends Omit<Donation, 'id' | 'date'> {
  date: string;
  receiptImage: string;
}

export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<MakeDonationOutput> {
  const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    console.error("Server Action: Make donation validation failed", validationResult.error.flatten());
    throw new Error(`Invalid donation data: ${validationResult.error.flatten().fieldErrors}`);
  }
  const input = validationResult.data;
  console.log("Server Action: Making donation", input);
  
  const paymentResult: PaymentResult = await processPayment(
    input.paymentMethod,
    input.amount,
    input.currency,
    input.donorName,
    input.campaignName
  );

  if (!paymentResult.success || !paymentResult.transactionId) {
    console.error("Payment processing failed:", paymentResult.error);
    throw new Error(paymentResult.error || "Payment processing failed.");
  }

  console.log("Payment successful:", paymentResult);

  const donationDate = new Date();
  let receiptImage = "https://picsum.photos/seed/defaultreceipt/300/450"; 
  try {
    const receiptOutput = await generateAutomatedReceipt({
      donorName: input.donorName,
      amount: input.amount,
      campaignName: input.campaignName,
      transactionId: paymentResult.transactionId,
      date: donationDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    });
    if (receiptOutput.receiptImage) {
      receiptImage = receiptOutput.receiptImage;
    } else {
      console.warn("AI receipt generation did not return an image. Using placeholder.");
    }
  } catch (error) {
    console.error("Error generating AI receipt:", error);
  }
  
  await new Promise(resolve => setTimeout(resolve, 300)); 

  return {
    donorName: input.donorName,
    amount: input.amount,
    transactionId: paymentResult.transactionId,
    paymentMethod: input.paymentMethod,
    date: donationDate.toISOString(),
    receiptImage: receiptImage,
    currency: input.currency,
    paymentGatewayReference: paymentResult.paymentGatewayReference,
  };
}

interface GenerateStorySummaryOutput extends Omit<ImpactStory, 'id' | 'date' | 'campaignId' > {}


export async function generateStorySummaryAction(
  rawInput: GenerateStorySummaryActionInput
): Promise<GenerateStorySummaryOutput> {
  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    console.error("Server Action: Generate story summary validation failed", validationResult.error.flatten());
    throw new Error(`Invalid story data: ${validationResult.error.flatten().fieldErrors}`);
  }
  const input = validationResult.data;
  console.log("Server Action: Generating story summary for campaign", input.campaignId);
  
  let summary = "Impact story summary generated by AI."; 
  try {
    const summaryOutput = await generateImpactStorySummary({
      mediaDataUri: input.mediaDataUri,
    });
    if (summaryOutput.summary) {
      summary = summaryOutput.summary;
    } else {
       console.warn("AI story summary generation did not return text. Using placeholder.");
    }
  } catch (error) {
    console.error("Error generating AI story summary:", error);
  }

  await new Promise(resolve => setTimeout(resolve, 1500));

  return {
    title: input.title,
    summary: summary,
    mediaDataUri: input.mediaDataUri, 
  };
}


export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const flatErrors = validationResult.error.flatten();
    console.error("Server Action: Notify WhatsApp group (story) validation failed", flatErrors);
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(flatErrors.fieldErrors)}`);
  }
  const input = validationResult.data;

  console.log("Server Action: Notifying WhatsApp group about new story", input);
  const message = `📣 New Impact Story for "${input.campaignName}"!\n\nTitle: ${input.storyTitle}\n${input.storySummary ? `Summary: ${input.storySummary}\n` : ''}\nCheck out the campaign page for more details.`;

  try {
    // The groupId from input is used as phoneNumber for the sendWhatsAppMessage flow
    const result = await sendWhatsAppMessage({
      phoneNumber: input.groupId, 
      message: message,
    });
    return result;
  } catch (error) {
    console.error("Error sending WhatsApp notification via action:", error);
    return {
      success: false,
      error: "Failed to send WhatsApp notification due to an internal error.",
    };
  }
}


export async function notifyGroupCampaignCreatedAction(
  rawInput: NotifyWhatsAppGroupActionInput 
): Promise<SendWhatsAppMessageOutput> {
  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
   if (!validationResult.success) {
    const flatErrors = validationResult.error.flatten();
    console.error("Server Action: Notify WhatsApp group (campaign creation) validation failed", flatErrors);
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(flatErrors.fieldErrors)}`);
  }
  const input = validationResult.data;

  console.log("Server Action: Notifying WhatsApp group about new campaign creation", input);
  const message = `Salaam! A new Kipochi fundraising campaign "${input.campaignName}" has been set up for this group. Let's make it a success! 🎉`;

  try {
    // The groupId from input is used as phoneNumber for the sendWhatsAppMessage flow
    const result = await sendWhatsAppMessage({
      phoneNumber: input.groupId, 
      message: message,
    });
    return result;
  } catch (error) {
    console.error("Error sending WhatsApp notification for new campaign:", error);
    return {
      success: false,
      error: "Failed to send WhatsApp notification for new campaign due to an internal error.",
    };
  }
}

