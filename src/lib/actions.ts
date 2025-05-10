// src/lib/actions.ts
"use server";

import { z } from "zod";
import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage, type SendWhatsAppMessageOutput } from "@/ai/flows/send-whatsapp-message";
import { processPayment, type PaymentResult } from "@/services/paymentService";
import type { Campaign, Donation, ImpactStory, RecurringDonationDetails } from "./types";

// TODO: Implement proper user session management to get the current user's role.
// For now, this is a placeholder. In a real app, this would come from auth.
const getCurrentUserRole = async (): Promise<'admin' | 'organizer' | 'donor' | 'anonymous'> => {
  // Simulate fetching user role. Default to 'donor' for unauthenticated actions for now.
  // In a real app, this would check session cookies, JWT tokens, etc.
  console.warn("[SECURITY_NOTE] getCurrentUserRole is a placeholder. Implement real authentication and session management.");
  return 'organizer'; // Placeholder: Assume 'organizer' for campaign creation for now.
};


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
  creatorName: z.string().min(2, "Creator name must be at least 2 characters."), // Sensitive PII
  currency: z.string().length(3, "Currency code must be 3 characters.").optional().default("KES"),
  category: z.string().min(3, "Category is required.").optional().default("General"),
  endDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "End date must be a valid date string."
  }).refine(val => !val || new Date(val) > new Date(), {
    message: "End date must be in the future."
  }),
  coverImage: z.string().url("Cover image must be a valid URL.").optional().or(z.literal('')),
  isGroupOnly: z.boolean().optional().default(false),
  whatsAppGroupId: z.string().optional().or(z.literal('')), // Potentially sensitive if group is private
  whatsAppGroupInviteLink: z.string().url("Must be a valid URL for WhatsApp group invite link").optional().or(z.literal('')),
  allowsRecurringDonations: z.boolean().optional().default(true),
});
type CreateCampaignActionInput = z.infer<typeof CreateCampaignActionInputSchema>;


const RecurringDonationDetailsSchema = z.object({
  frequency: z.enum(["weekly", "monthly"]),
  nextDonationDate: z.string().optional(), // ISO Date string
  endDate: z.string().optional(), // ISO Date string
  status: z.enum(["active", "paused", "cancelled", "completed"]).optional(),
}).optional();

const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  campaignName: z.string().min(1, "Campaign name is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."), // Sensitive PII
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.string().min(3, "Payment method is required."),
  recurringDetails: RecurringDonationDetailsSchema,
});
type MakeDonationActionInput = z.infer<typeof MakeDonationActionInputSchema>;


const GenerateStorySummaryActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  title: z.string().min(3, "Story title must be at least 3 characters."),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI."),
});
type GenerateStorySummaryActionInput = z.infer<typeof GenerateStorySummaryActionInputSchema>;


const NotifyWhatsAppGroupActionInputSchema = z.object({
  groupId: z.string().min(5, "WhatsApp Group ID must be valid."), // Potentially sensitive
  campaignName: z.string().min(1, "Campaign name is required."),
  storyTitle: z.string().optional(), 
  storySummary: z.string().optional(),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI.").optional(),
});
type NotifyWhatsAppGroupActionInput = z.infer<typeof NotifyWhatsAppGroupActionInputSchema>;


// --- Server Actions ---

export async function createCampaignAction(
  rawData: CreateCampaignActionInput
): Promise<Campaign> {
  console.info(`[CREATE_CAMPAIGN_ACTION_START] Initiated with rawData (name: ${rawData.name}, goal: ${rawData.goalAmount}).`);

  // RBAC Check (Conceptual - requires real auth)
  const userRole = await getCurrentUserRole();
  if (userRole !== 'admin' && userRole !== 'organizer') {
    console.warn(`[CREATE_CAMPAIGN_ACTION_RBAC_FAIL_WARN] Unauthorized attempt to create campaign by user with role: ${userRole}.`);
    throw new Error("Unauthorized: You do not have permission to create campaigns.");
  }
  console.info(`[CREATE_CAMPAIGN_ACTION_RBAC_PASS_INFO] User role "${userRole}" authorized to create campaign.`);


  const validationResult = CreateCampaignActionInputSchema.safeParse(rawData);
  if (!validationResult.success) {
    const errorMessage = `Invalid campaign data. Errors: ${JSON.stringify(validationResult.error.flatten().fieldErrors)}`;
    console.error("[CREATE_CAMPAIGN_ACTION_ERROR] Validation Failed:", errorMessage, { validationErrors: validationResult.error.format(), rawData });
    throw new Error(errorMessage);
  }
  const data = validationResult.data;
  console.info("[CREATE_CAMPAIGN_ACTION_INFO] Validated data. Attempting to create campaign:", { name: data.name, creator: data.creatorName, goal: data.goalAmount, isGroup: data.isGroupOnly });

  console.log("[KYC_NOTE] Campaign creation: For production, KYC for creators would be necessary.");
  // [COMPLIANCE_NOTE] Ensure creatorName and any other PII are handled according to data protection regulations.
  // This includes secure storage (encryption at rest for PII fields like creatorName) and lawful basis for processing.

  try {
    // [ENCRYPTION_NOTE] For sensitive fields like `creatorName` or potentially `whatsAppGroupId` if it's private,
    // encrypt them here before storing in the database.
    // Example: const encryptedCreatorName = await encryptData(data.creatorName);
    // Then store `encryptedCreatorName` in the newCampaign object.

    const newCampaign: Campaign = {
      ...data,
      id: data.name.toLowerCase().replace(/\s+/g, '-') + '-' + pseudoUuidV4().slice(0,4),
      currentAmount: 0,
      donations: [],
      impactStories: [],
      startDate: new Date().toISOString(),
      whatsAppGroupInviteLink: data.isGroupOnly ? data.whatsAppGroupInviteLink : undefined,
      allowsRecurringDonations: data.allowsRecurringDonations,
      // In a real DB, store encryptedCreatorName instead of data.creatorName if PII.
    };
    
    // Simulate DB write delay
    await new Promise(resolve => setTimeout(resolve, 500)); 
    
    console.info("[CREATE_CAMPAIGN_ACTION_SUCCESS] Campaign created successfully:", { id: newCampaign.id, name: newCampaign.name });
    // [COMPLIANCE_NOTE] Log this action for audit trail purposes, especially noting the user performing the action.
    return newCampaign;

  } catch (error: any) {
    console.error("[CREATE_CAMPAIGN_ACTION_ERROR] Failed to create campaign:", { errorMessage: error.message, errorStack: error.stack, inputData: data });
    throw new Error("Server error: Failed to create campaign. Please try again.");
  }
}

interface MakeDonationOutput extends Omit<Donation, 'id' | 'date'> {
  date: string;
  receiptImage: string;
  recurringDetails?: RecurringDonationDetails;
}

export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<MakeDonationOutput> {
  console.info(`[MAKE_DONATION_ACTION_START] Initiated for campaign: ${rawInput.campaignName}, amount: ${rawInput.amount} ${rawInput.currency}.`);
  const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorMessage = `Invalid donation data. Errors: ${JSON.stringify(validationResult.error.flatten().fieldErrors)}`;
    console.error("[MAKE_DONATION_ACTION_ERROR] Validation Failed:", errorMessage, { validationErrors: validationResult.error.format(), rawInput });
    throw new Error(errorMessage);
  }
  const input = validationResult.data;
  console.info("[MAKE_DONATION_ACTION_INFO] Validated data. Attempting to process donation:", { campaignId: input.campaignId, amount: input.amount, donor: input.donorName, recurring: !!input.recurringDetails });
  
  // [COMPLIANCE_NOTE] Ensure donorName is handled according to data protection regulations.
  // [ENCRYPTION_NOTE] Encrypt donorName before storage if PII.
  // Example: const encryptedDonorName = await encryptData(input.donorName);

  console.log("[AML_NOTE] Donation processing: For production, more robust AML checks on donors and transaction patterns would be performed.");
  if (input.amount > 100000) { 
      console.warn(`[AML_POTENTIAL_FLAG] Donation amount ${input.amount} ${input.currency} by ${input.donorName} for campaign ${input.campaignName} is relatively large. Manual review might be needed in a production system.`);
  }

  if (input.recurringDetails) {
    console.info("[RECURRING_DONATION_NOTE] Recurring donation initiated. Details:", input.recurringDetails);
  }

  try {
    console.info("[MAKE_DONATION_ACTION_INFO] Calling paymentService.processPayment...");
    const paymentResult: PaymentResult = await processPayment(
      input.paymentMethod,
      input.amount,
      input.currency,
      input.donorName, // Pass original for payment processing, encrypt before local DB storage if necessary
      input.campaignName,
      undefined, 
      !!input.recurringDetails
    );
    console.info("[MAKE_DONATION_ACTION_INFO] paymentService.processPayment returned:", paymentResult);


    if (!paymentResult.success || !paymentResult.transactionId) {
      console.error("[MAKE_DONATION_ACTION_ERROR] Payment processing failed via paymentService:", { paymentError: paymentResult.error, inputData: input });
      throw new Error(paymentResult.error || "Payment processing failed.");
    }
    console.info("[MAKE_DONATION_ACTION_INFO] Payment successful via paymentService:", { transactionId: paymentResult.transactionId });

    const donationDate = new Date();
    let receiptImage = "https://picsum.photos/seed/defaultreceipt/300/450"; 
    try {
      console.info("[MAKE_DONATION_ACTION_INFO] Attempting to generate AI receipt for transaction:", paymentResult.transactionId);
      const receiptInput = {
        donorName: input.donorName,
        amount: input.amount,
        campaignName: input.campaignName,
        transactionId: paymentResult.transactionId,
        date: donationDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      };
      console.info("[MAKE_DONATION_ACTION_INFO] Calling generateAutomatedReceipt with input:", receiptInput);
      const receiptOutput = await generateAutomatedReceipt(receiptInput);
      console.info("[MAKE_DONATION_ACTION_INFO] generateAutomatedReceipt returned:", { hasImage: !!receiptOutput.receiptImage });

      if (receiptOutput.receiptImage) {
        receiptImage = receiptOutput.receiptImage;
        console.info("[MAKE_DONATION_ACTION_INFO] AI receipt generated successfully for transaction:", paymentResult.transactionId);
      } else {
        console.warn("[MAKE_DONATION_ACTION_WARN] AI receipt generation did not return an image. Using placeholder for transaction:", paymentResult.transactionId);
      }
    } catch (receiptError:any) {
      console.error("[MAKE_DONATION_ACTION_ERROR] Error generating AI receipt:", { errorMessage: receiptError.message, errorStack: receiptError.stack, transactionId: paymentResult.transactionId });
    }
    
    // Simulate further processing delay
    await new Promise(resolve => setTimeout(resolve, 300)); 

    const donationOutput: MakeDonationOutput = {
      donorName: input.donorName, // Store original or encrypted version based on policy
      amount: input.amount,
      transactionId: paymentResult.transactionId,
      paymentMethod: input.paymentMethod,
      date: donationDate.toISOString(),
      receiptImage: receiptImage,
      currency: input.currency,
      paymentGatewayReference: paymentResult.paymentGatewayReference,
      recurringDetails: input.recurringDetails,
    };
    console.info("[MAKE_DONATION_ACTION_SUCCESS] Donation processed and receipt prepared:", { transactionId: donationOutput.transactionId, recurring: !!donationOutput.recurringDetails, receiptImageProvided: !!donationOutput.receiptImage });
    // [COMPLIANCE_NOTE] Log this action for audit trail purposes.
    return donationOutput;

  } catch (error: any) {
    console.error("[MAKE_DONATION_ACTION_ERROR] General failure in makeDonationAction:", { errorMessage: error.message, errorStack: error.stack, inputData: input });
    throw new Error(`Server error: Failed to process donation. ${error.message}`);
  }
}

interface GenerateStorySummaryOutput extends Omit<ImpactStory, 'id' | 'date' | 'campaignId' > {}


export async function generateStorySummaryAction(
  rawInput: GenerateStorySummaryActionInput
): Promise<GenerateStorySummaryOutput> {
  console.info(`[GENERATE_STORY_SUMMARY_ACTION_START] Initiated for campaign: ${rawInput.campaignId}, title: ${rawInput.title}, mediaProvided: ${!!rawInput.mediaDataUri}.`);
  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorMessage = `Invalid story data. Errors: ${JSON.stringify(validationResult.error.flatten().fieldErrors)}`;
    console.error("[GENERATE_STORY_SUMMARY_ACTION_ERROR] Validation Failed:", errorMessage, { validationErrors: validationResult.error.format(), rawInput });
    throw new Error(errorMessage);
  }
  const input = validationResult.data;
  console.info("[GENERATE_STORY_SUMMARY_ACTION_INFO] Validated data. Attempting to generate story summary for campaign:", input.campaignId);
  
  // RBAC Check (Conceptual - who can add impact stories? Organizers of that campaign, or admins)
  // const userRole = await getCurrentUserRole();
  // const userId = await getCurrentUserId(); // Assume this exists
  // const campaign = await getCampaignFromDb(input.campaignId); // Fetch campaign to check ownership
  // if (userRole !== 'admin' && (userRole !== 'organizer' || campaign.creatorId !== userId)) {
  //   throw new Error("Unauthorized: You cannot add stories to this campaign.");
  // }

  let summary = "Impact story summary generated by AI."; 
  try {
    const flowInput = { mediaDataUri: input.mediaDataUri };
    console.info("[GENERATE_STORY_SUMMARY_ACTION_INFO] Calling generateImpactStorySummary flow with mediaDataUri:", flowInput.mediaDataUri ? 'provided' : 'not provided');
    const summaryOutput = await generateImpactStorySummary(flowInput);
    console.info("[GENERATE_STORY_SUMMARY_ACTION_INFO] generateImpactStorySummary flow returned:", { summary: summaryOutput.summary ? summaryOutput.summary.substring(0,50) + "..." : "N/A" });

    if (summaryOutput.summary) {
      summary = summaryOutput.summary;
      console.info("[GENERATE_STORY_SUMMARY_ACTION_INFO] AI story summary generated successfully for campaign:", input.campaignId);
    } else {
       console.warn("[GENERATE_STORY_SUMMARY_ACTION_WARN] AI story summary generation did not return text. Using placeholder for campaign:", input.campaignId);
    }
  } catch (aiError: any) {
    console.error("[GENERATE_STORY_SUMMARY_ACTION_ERROR] Error generating AI story summary:", { errorMessage: aiError.message, errorStack: aiError.stack, campaignId: input.campaignId });
    // Continue with default summary, but log the error
  }

  // Simulate AI processing delay
  await new Promise(resolve => setTimeout(resolve, 1500));

  const result: GenerateStorySummaryOutput = {
    title: input.title,
    summary: summary,
    mediaDataUri: input.mediaDataUri, 
  };
  console.info("[GENERATE_STORY_SUMMARY_ACTION_SUCCESS] Story summary action completed for campaign:", input.campaignId, {title: result.title, summaryLength: result.summary?.length, mediaProvided: !!result.mediaDataUri});
  return result;
}


export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  console.info(`[NOTIFY_WHATSAPP_STORY_ACTION_START] Initiated for group: ${rawInput.groupId}, campaign: ${rawInput.campaignName}, story: ${rawInput.storyTitle || 'N/A'}.`);
  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const flatErrors = validationResult.error.flatten();
    const errorMessage = `Invalid notification data. Errors: ${JSON.stringify(flatErrors.fieldErrors)}`;
    console.error("[NOTIFY_WHATSAPP_STORY_ACTION_ERROR] Validation Failed:", errorMessage, { validationErrors: validationResult.error.format(), rawInput });
    throw new Error(errorMessage);
  }
  const input = validationResult.data;

  // [COMPLIANCE_NOTE] Ensure whatsAppGroupId is handled carefully if it's considered sensitive.
  // It should only be used for its intended purpose of sending notifications to the specified group.

  console.info("[NOTIFY_WHATSAPP_STORY_ACTION_INFO] Validated data. Attempting to notify WhatsApp group about new story:", { groupId: input.groupId, campaignName: input.campaignName, storyTitle: input.storyTitle, mediaProvided: !!input.mediaDataUri });
  
  let message = `📣 New Impact Story for "${input.campaignName}"!\n\nTitle: ${input.storyTitle || 'Update'}\n${input.storySummary ? `Summary: ${input.storySummary}\n` : ''}\nCheck out the campaign page for more details.`;
  if (input.mediaDataUri) {
    message += `\n(Includes an image/video update)`;
  }


  try {
    const flowInput = {
      phoneNumber: input.groupId, 
      message: message,
      mediaDataUri: input.mediaDataUri,
    };
    console.info("[NOTIFY_WHATSAPP_STORY_ACTION_INFO] Calling sendWhatsAppMessage flow with input:", {phoneNumber: flowInput.phoneNumber, messageLength: flowInput.message.length, mediaProvided: !!flowInput.mediaDataUri});
    const result = await sendWhatsAppMessage(flowInput);
    console.info("[NOTIFY_WHATSAPP_STORY_ACTION_INFO] sendWhatsAppMessage flow returned:", result);

    if (result.success) {
      console.info("[NOTIFY_WHATSAPP_STORY_ACTION_SUCCESS] WhatsApp notification sent successfully:", { groupId: input.groupId, messageId: result.messageId });
    } else {
      console.error("[NOTIFY_WHATSAPP_STORY_ACTION_FAILURE] Failed to send WhatsApp notification:", { groupId: input.groupId, error: result.error });
    }
    // [COMPLIANCE_NOTE] Log this notification attempt and its outcome.
    return result;
  } catch (error: any) {
    console.error("[NOTIFY_WHATSAPP_STORY_ACTION_ERROR] Unexpected error sending WhatsApp notification:", { errorMessage: error.message, errorStack: error.stack, inputData: input });
    return {
      success: false,
      error: "Server error: Failed to send WhatsApp notification due to an internal error.",
    };
  }
}


export async function notifyGroupCampaignCreatedAction(
  rawInput: NotifyWhatsAppGroupActionInput 
): Promise<SendWhatsAppMessageOutput> {
  console.info(`[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_START] Initiated for group: ${rawInput.groupId}, campaign: ${rawInput.campaignName}.`);
   const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput); 
   if (!validationResult.success) {
    const flatErrors = validationResult.error.flatten();
    const errorMessage = `Invalid notification data. Errors: ${JSON.stringify(flatErrors.fieldErrors)}`;
    console.error("[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_ERROR] Validation Failed:", errorMessage, { validationErrors: validationResult.error.format(), rawInput });
    throw new Error(errorMessage);
  }
  const input = validationResult.data;
  // [COMPLIANCE_NOTE] As above, handle whatsAppGroupId with care.

  console.info("[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_INFO] Validated data. Attempting to notify WhatsApp group about new campaign:", { groupId: input.groupId, campaignName: input.campaignName });
  const message = `Salaam! A new Kipochi fundraising campaign "${input.campaignName}" has been set up for this group. Let's make it a success! 🎉`;

  try {
    const flowInput = {
      phoneNumber: input.groupId, 
      message: message,
    };
    console.info("[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_INFO] Calling sendWhatsAppMessage flow with input:", {phoneNumber: flowInput.phoneNumber, messageLength: flowInput.message.length});
    const result = await sendWhatsAppMessage(flowInput);
    console.info("[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_INFO] sendWhatsAppMessage flow returned:", result);

     if (result.success) {
      console.info("[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_SUCCESS] WhatsApp notification for new campaign sent successfully:", { groupId: input.groupId, messageId: result.messageId });
    } else {
      console.error("[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_FAILURE] Failed to send WhatsApp notification for new campaign:", { groupId: input.groupId, error: result.error });
    }
    // [COMPLIANCE_NOTE] Log this notification attempt and its outcome.
    return result;
  } catch (error: any) {
    console.error("[NOTIFY_WHATSAPP_CAMPAIGN_ACTION_ERROR] Unexpected error sending WhatsApp notification for new campaign:", { errorMessage: error.message, errorStack: error.stack, inputData: input });
    return {
      success: false,
      error: "Server error: Failed to send WhatsApp notification for new campaign due to an internal error.",
    };
  }
}

// [ENCRYPTION_NOTE] Placeholder for encryption/decryption functions.
// In a real app, use a robust library like 'crypto' (Node.js built-in) or 'bcrypt' for hashing.
// Ensure proper key management.
// async function encryptData(data: string): Promise<string> {
//   console.warn("[SECURITY_NOTE] encryptData is a placeholder. Implement actual encryption.");
//   return `encrypted_${data}`;
// }
// async function decryptData(encryptedData: string): Promise<string> {
//   console.warn("[SECURITY_NOTE] decryptData is a placeholder. Implement actual decryption.");
//   return encryptedData.replace(/^encrypted_/, '');
// }

// [COMPLIANCE_NOTE] All server actions involving PII or financial transactions should be logged securely
// for audit trails, including who performed the action, when, and the outcome.
// Ensure data retention policies are defined and followed.
