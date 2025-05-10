// src/lib/actions.ts
"use server";

import { z } from "zod";
import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage } from "@/ai/flows/send-whatsapp-message";
import type { SendWhatsAppMessageOutput } from "@/ai/types/whatsapp-message-types";
import { processPayment, type PaymentResult } from "@/services/paymentService";
import { reconcileTransactions } from "@/services/reconciliationService";
import type { Campaign, Donation, ImpactStory, RecurringDonationDetails, ReconciliationReport, ReconciliationStatus, CampaignStatus } from "./types";
import { parseISO, isFuture, isPast } from 'date-fns';


// TODO: Implement proper user session management to get the current user's role and ID.
// For now, this is a placeholder. In a real app, this would come from auth.
const getCurrentUser = async (): Promise<{ role: 'admin' | 'organizer' | 'donor' | 'anonymous', id: string }> => {
  // Simulate fetching user role. Default to 'donor' for unauthenticated actions for now.
  // In a real app, this would check session cookies, JWT tokens, etc.
  // console.warn("[SECURITY_NOTE] getCurrentUserRole is a placeholder. Implement real authentication and session management.");
  const roles: Array<'admin' | 'organizer' | 'donor' | 'anonymous'> = ['admin', 'organizer', 'donor'];
  const role = roles[Math.floor(Math.random() * roles.length)]; // Random role for simulation
  return { role, id: `user-${pseudoUuidV4().slice(0,8)}` }; // Placeholder: Assume 'organizer' for campaign creation for now.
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

const logAudit = (
  actorId: string,
  actorRole: string,
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'INITIATED',
  entityType?: string,
  entityId?: string,
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorId,
    actorRole,
    action,
    status,
    entityType,
    entityId,
    details,
  };
  console.info(`[AUDIT_TRAIL] ${JSON.stringify(logEntry)}`);
};


// --- Zod Schemas for Action Inputs ---

const CreateCampaignActionInputSchema = z.object({
  name: z.string().min(3, "Campaign name must be at least 3 characters."),
  description: z.string().min(10, "Description must be at least 10 characters."),
  goalAmount: z.number().positive("Goal amount must be positive."),
  creatorName: z.string().min(2, "Creator name must be at least 2 characters."), // Sensitive PII
  currency: z.string().length(3, "Currency code must be 3 characters.").optional().default("KES"),
  category: z.string().min(3, "Category is required.").optional().default("General"),
  startDate: z.string().refine(val => !val || !isNaN(Date.parse(val)), { // Optional, defaults to now if not provided
    message: "Start date must be a valid date string."
  }).optional(),
  endDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "End date must be a valid date string."
  }).refine(val => !val || new Date(val) > new Date(), { // End date must be in future if provided
    message: "End date must be in the future."
  }),
  coverImage: z.string().url("Cover image must be a valid URL.").optional().or(z.literal('')),
  isGroupOnly: z.boolean().optional().default(false),
  whatsAppGroupId: z.string().optional().or(z.literal('')), // Potentially sensitive if group is private
  whatsAppGroupInviteLink: z.string().url("Must be a valid URL for WhatsApp group invite link").optional().or(z.literal('')),
  allowsRecurringDonations: z.boolean().optional().default(true),
  sendDonationUpdatesToGroup: z.boolean().optional().default(true),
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
  // For fetching campaign specific settings for notifications
  campaignInstanceForNotifications: z.custom<Campaign>((val) => typeof val === 'object' && val !== null && 'id' in val).optional(),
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
  customMessage: z.string().optional(), // For generic notifications
});
type NotifyWhatsAppGroupActionInput = z.infer<typeof NotifyWhatsAppGroupActionInputSchema>;

const ReconciliationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  gatewayName: z.string().min(3, "Payment gateway name is required (e.g., M-Pesa, Card)."),
  startDate: z.string().refine(val => !isNaN(Date.parse(val)), { message: "Start date must be a valid date string."}),
  endDate: z.string().refine(val => !isNaN(Date.parse(val)), { message: "End date must be a valid date string."}),
  // This would typically come from a secure context or DB, not passed by client in prod
  allCampaignsForSim: z.any().optional(), 
});
type ReconciliationActionInput = z.infer<typeof ReconciliationActionInputSchema>;


// --- Server Actions ---

export async function createCampaignAction(
  rawData: CreateCampaignActionInput
): Promise<Campaign> {
  const user = await getCurrentUser();
  logAudit(user.id, user.role, 'CREATE_CAMPAIGN_ATTEMPT', 'INITIATED', 'campaign', undefined, { name: rawData.name, goal: rawData.goalAmount });

  if (user.role !== 'admin' && user.role !== 'organizer') {
    logAudit(user.id, user.role, 'CREATE_CAMPAIGN', 'FAILURE', 'campaign', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: You do not have permission to create campaigns.");
  }

  const validationResult = CreateCampaignActionInputSchema.safeParse(rawData);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, user.role, 'CREATE_CAMPAIGN', 'FAILURE', 'campaign', undefined, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid campaign data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const data = validationResult.data;

  try {
    const newCampaignId = data.name.toLowerCase().replace(/\s+/g, '-') + '-' + pseudoUuidV4().slice(0,4);
    
    const campaignStartDateISO = data.startDate ? new Date(data.startDate).toISOString() : new Date().toISOString();
    const campaignEndDateISO = data.endDate ? new Date(data.endDate).toISOString() : undefined;

    let status: CampaignStatus = 'active';
    const now = new Date();
    const campaignStartDate = parseISO(campaignStartDateISO);
    const campaignEndDate = campaignEndDateISO ? parseISO(campaignEndDateISO) : null;

    if (campaignEndDate && isPast(campaignEndDate)) {
      status = 'ended';
    } else if (isFuture(campaignStartDate)) {
      status = 'upcoming';
    }
    // Could add 'draft' or 'paused' logic here if those are states users can set

    const newCampaign: Campaign = {
      ...data,
      id: newCampaignId,
      currentAmount: 0,
      donations: [],
      impactStories: [],
      startDate: campaignStartDateISO,
      endDate: campaignEndDateISO,
      status: status,
      whatsAppGroupInviteLink: data.isGroupOnly ? data.whatsAppGroupInviteLink : undefined,
      allowsRecurringDonations: data.allowsRecurringDonations,
      sendDonationUpdatesToGroup: data.isGroupOnly ? data.sendDonationUpdatesToGroup : false,
    };
    
    await new Promise(resolve => setTimeout(resolve, 500)); 
    
    logAudit(user.id, user.role, 'CREATE_CAMPAIGN', 'SUCCESS', 'campaign', newCampaign.id, { name: newCampaign.name, status: newCampaign.status });

    if (newCampaign.endDate && newCampaign.isGroupOnly && newCampaign.whatsAppGroupId) {
      logAudit(user.id, user.role, 'SCHEDULE_CAMPAIGN_ENDING_SOON_CONCEPTUAL', 'INITIATED', 'notification_schedule', newCampaign.id, { endDate: newCampaign.endDate, groupId: newCampaign.whatsAppGroupId });
      console.info(`[CONCEPTUAL_NOTIFICATION] Campaign "${newCampaign.name}" ends on ${newCampaign.endDate}. A 'campaign ending soon' reminder would be scheduled for group ${newCampaign.whatsAppGroupId}.`);
    }

    return newCampaign;

  } catch (error: any) {
    logAudit(user.id, user.role, 'CREATE_CAMPAIGN', 'FAILURE', 'campaign', undefined, { reason: 'Server error', error: error.message });
    throw new Error("Server error: Failed to create campaign. Please try again.");
  }
}

interface MakeDonationOutput extends Omit<Donation, 'id' | 'date'> {
  date: string;
  receiptImage: string;
  recurringDetails?: RecurringDonationDetails;
  fees?: number;
  netAmount?: number;
  status: Donation['status'];
  reconciliationStatus?: ReconciliationStatus;
}

export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<MakeDonationOutput> {
  const user = await getCurrentUser(); 
  logAudit(user.id, user.role, 'MAKE_DONATION_ATTEMPT', 'INITIATED', 'donation', undefined, { campaignId: rawInput.campaignId, amount: rawInput.amount });

  const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, user.role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid donation data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;
  
  try {
    const paymentResult: PaymentResult = await processPayment(
      input.paymentMethod,
      input.amount,
      input.currency,
      input.donorName, 
      input.campaignName,
      undefined, 
      !!input.recurringDetails
    );

    const donationStatus = paymentResult.success ? (paymentResult.message?.toLowerCase().includes("waiting for confirmation") || paymentResult.message?.toLowerCase().includes("prompt has been sent") ? 'pending' : 'succeeded') : 'failed';


    if (!paymentResult.transactionId && donationStatus !== 'failed') { // Failed donations might not have a Tx ID
      logAudit(user.id, user.role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Payment processing failed to return a transaction ID', paymentError: paymentResult.error });
      throw new Error(paymentResult.error || "Payment processing failed to return a transaction ID.");
    }

    const donationDate = new Date();
    let receiptImage = "https://picsum.photos/seed/defaultreceipt/300/450"; 
    if (donationStatus === 'succeeded') { // Only generate receipt for successful or acknowledged payments
        try {
          const receiptInput = {
            donorName: input.donorName,
            amount: input.amount,
            campaignName: input.campaignName,
            transactionId: paymentResult.transactionId || 'N/A',
            date: donationDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
          };
          const receiptOutput = await generateAutomatedReceipt(receiptInput);
          if (receiptOutput.receiptImage) {
            receiptImage = receiptOutput.receiptImage;
          }
        } catch (receiptError:any) {
          console.error("[MAKE_DONATION_ACTION_ERROR] Error generating AI receipt:", { errorMessage: receiptError.message, transactionId: paymentResult.transactionId });
        }
    }
    
    const fees = paymentResult.fees !== undefined && paymentResult.fees !== null ? paymentResult.fees : Math.round(input.amount * 0.025); 
    const netAmount = input.amount - fees;

    const donationOutput: MakeDonationOutput = {
      donorName: input.donorName, 
      amount: input.amount,
      fees: fees,
      netAmount: netAmount,
      status: donationStatus, 
      transactionId: paymentResult.transactionId || `FAILED_${Date.now()}`, // Provide a placeholder if TxID is missing for failed
      paymentMethod: input.paymentMethod,
      date: donationDate.toISOString(),
      receiptImage: receiptImage,
      currency: input.currency,
      paymentGatewayReference: paymentResult.paymentGatewayReference,
      recurringDetails: input.recurringDetails,
      reconciliationStatus: donationStatus === 'succeeded' ? 'unreconciled' : undefined, // Only unreconciled if successful
    };
    logAudit(user.id, user.role, 'MAKE_DONATION', donationStatus === 'succeeded' || donationStatus === 'pending' ? 'SUCCESS' : 'FAILURE', 'donation', donationOutput.transactionId, { campaignId: input.campaignId, amount: input.amount, finalStatus: donationStatus });

    const campaignForNotification = input.campaignInstanceForNotifications;
    if (campaignForNotification && donationStatus === 'succeeded') { // Only notify for successful donations
      if (campaignForNotification.isGroupOnly && campaignForNotification.whatsAppGroupId && campaignForNotification.sendDonationUpdatesToGroup) {
        const updateMessage = `🎉 New donation for "${campaignForNotification.name}"!\nAmount: ${input.amount} ${input.currency}\nFrom: ${input.donorName}\nThank you for your support! 🙏`;
        try {
          const notificationResult = await sendWhatsAppMessage({
            phoneNumber: campaignForNotification.whatsAppGroupId,
            message: updateMessage,
          });
          if (notificationResult.success) {
            logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_DONATION_UPDATE', 'SUCCESS', 'notification', campaignForNotification.whatsAppGroupId, { campaignId: input.campaignId, donationId: donationOutput.transactionId });
          } else {
            logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_DONATION_UPDATE', 'FAILURE', 'notification', campaignForNotification.whatsAppGroupId, { campaignId: input.campaignId, error: notificationResult.error });
            console.warn(`[MAKE_DONATION_ACTION_WARN] Failed to send donation update to WhatsApp group ${campaignForNotification.whatsAppGroupId}: ${notificationResult.error}`);
          }
        } catch (notificationError: any) {
           logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_DONATION_UPDATE', 'FAILURE', 'notification', campaignForNotification.whatsAppGroupId, { campaignId: input.campaignId, error: notificationError.message });
           console.error(`[MAKE_DONATION_ACTION_ERROR] Error sending WhatsApp donation update for campaign ${input.campaignId}: ${notificationError.message}`);
        }
      }

      const approximateNewTotal = (campaignForNotification.currentAmount || 0) + (donationOutput.netAmount || 0);
      if (campaignForNotification.isGroupOnly && campaignForNotification.whatsAppGroupId && campaignForNotification.goalAmount > 0 && approximateNewTotal >= campaignForNotification.goalAmount) {
        const goalReachedMessage = `🎉 Hooray! The campaign "${campaignForNotification.name}" has just reached its goal of ${campaignForNotification.goalAmount} ${campaignForNotification.currency}! Thanks to everyone's support!`;
        try {
          logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_GOAL_REACHED_CONCEPTUAL', 'INITIATED', 'notification', campaignForNotification.whatsAppGroupId, { campaignId: input.campaignId });
          await sendWhatsAppMessage({ phoneNumber: campaignForNotification.whatsAppGroupId, message: goalReachedMessage, /* template_name: 'kipochi_campaign_goal_reached' */ });
          console.info(`[CONCEPTUAL_NOTIFICATION] Goal reached for campaign "${campaignForNotification.name}". Notification sent to group ${campaignForNotification.whatsAppGroupId}.`);
        } catch (goalError: any) {
           logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_GOAL_REACHED_CONCEPTUAL', 'FAILURE', 'notification', campaignForNotification.whatsAppGroupId, { campaignId: input.campaignId, error: goalError.message });
           console.error(`[MAKE_DONATION_ACTION_ERROR] Error sending goal reached WhatsApp notification for campaign ${input.campaignId}: ${goalError.message}`);
        }
      }
    }

    if (donationOutput.recurringDetails && donationOutput.recurringDetails.status === 'active' && donationOutput.recurringDetails.nextDonationDate) {
        logAudit(user.id, user.role, 'SCHEDULE_RECURRING_REMINDER_CONCEPTUAL', 'INITIATED', 'notification_schedule', input.campaignId, { donor: input.donorName, nextDate: donationOutput.recurringDetails.nextDonationDate });
        console.info(`[CONCEPTUAL_NOTIFICATION] Recurring donation for "${input.donorName}" for campaign "${input.campaignName}". Next payment on ${donationOutput.recurringDetails.nextDonationDate}. A reminder would be scheduled.`);
    }

    return donationOutput;

  } catch (error: any) {
    logAudit(user.id, user.role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Server error', error: error.message });
    throw new Error(`Server error: Failed to process donation. ${error.message}`);
  }
}

interface GenerateStorySummaryOutput extends Omit<ImpactStory, 'id' | 'date' | 'campaignId' > {}


export async function generateStorySummaryAction(
  rawInput: GenerateStorySummaryActionInput
): Promise<GenerateStorySummaryOutput> {
  const user = await getCurrentUser();
  logAudit(user.id, user.role, 'GENERATE_STORY_SUMMARY_ATTEMPT', 'INITIATED', 'impact_story', undefined, { campaignId: rawInput.campaignId, title: rawInput.title });

  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, user.role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid story data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;
  
  let summary = "Impact story summary generated by AI."; 
  try {
    const flowInput = { mediaDataUri: input.mediaDataUri };
    const summaryOutput = await generateImpactStorySummary(flowInput);
    if (summaryOutput.summary) {
      summary = summaryOutput.summary;
    }
  } catch (aiError: any) {
    console.error("[GENERATE_STORY_SUMMARY_ACTION_ERROR] Error generating AI story summary:", { errorMessage: aiError.message, campaignId: input.campaignId });
  }

  await new Promise(resolve => setTimeout(resolve, 1500));

  const result: GenerateStorySummaryOutput = {
    title: input.title,
    summary: summary,
    mediaDataUri: input.mediaDataUri, 
  };
  logAudit(user.id, user.role, 'GENERATE_STORY_SUMMARY', 'SUCCESS', 'impact_story', undefined, { campaignId: input.campaignId, title: result.title, summaryGenerated: !!summary });
  return result;
}


export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  const user = await getCurrentUser(); 
  logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_STORY_ATTEMPT', 'INITIATED', 'notification', rawInput.groupId, { campaignName: rawInput.campaignName });

  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_STORY', 'FAILURE', 'notification', rawInput.groupId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;
  
  let message = input.customMessage || `📣 New Impact Story for "${input.campaignName}"!\n\nTitle: ${input.storyTitle || 'Update'}\n${input.storySummary ? `Summary: ${input.storySummary}\n` : ''}\nCheck out the campaign page for more details.`;
  if (input.mediaDataUri && !input.customMessage) { // Avoid double mention if custom message already includes media info
    message += `\n(Includes an image/video update)`;
  }

  try {
    const flowInput = {
      phoneNumber: input.groupId, 
      message: message,
      mediaDataUri: input.mediaDataUri,
    };
    const result = await sendWhatsAppMessage(flowInput);
    if (result.success) {
      logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_STORY_OR_GENERIC', 'SUCCESS', 'notification', input.groupId, { messageId: result.messageId });
    } else {
      logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_STORY_OR_GENERIC', 'FAILURE', 'notification', input.groupId, { error: result.error });
    }
    return result;
  } catch (error: any) {
    logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_STORY_OR_GENERIC', 'FAILURE', 'notification', input.groupId, { reason: 'Server error', error: error.message });
    return {
      success: false,
      error: "Server error: Failed to send WhatsApp notification due to an internal error.",
    };
  }
}


export async function notifyGroupCampaignCreatedAction(
  rawInput: NotifyWhatsAppGroupActionInput 
): Promise<SendWhatsAppMessageOutput> {
  const user = await getCurrentUser(); 
  logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED_ATTEMPT', 'INITIATED', 'notification', rawInput.groupId, { campaignName: rawInput.campaignName });

   const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput); 
   if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'FAILURE', 'notification', rawInput.groupId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  const message = input.customMessage || `Salaam! A new Kipochi fundraising campaign "${input.campaignName}" has been set up for this group. Let's make it a success! 🎉`;

  try {
    const flowInput = {
      phoneNumber: input.groupId, 
      message: message,
    };
    const result = await sendWhatsAppMessage(flowInput);
     if (result.success) {
      logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'SUCCESS', 'notification', input.groupId, { messageId: result.messageId });
    } else {
      logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'FAILURE', 'notification', input.groupId, { error: result.error });
    }
    return result;
  } catch (error: any) {
    logAudit(user.id, user.role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'FAILURE', 'notification', input.groupId, { reason: 'Server error', error: error.message });
    return {
      success: false,
      error: "Server error: Failed to send WhatsApp notification for new campaign due to an internal error.",
    };
  }
}


export async function runReconciliationAction(
  rawInput: ReconciliationActionInput
): Promise<{report: ReconciliationReport, updatedDonationStatuses: Array<{donationId: string, newStatus: ReconciliationStatus, gatewayTimestamp?: string}>}> {
  const user = await getCurrentUser();
  logAudit(user.id, user.role, 'RUN_RECONCILIATION_ATTEMPT', 'INITIATED', 'reconciliation', rawInput.campaignId, { gateway: rawInput.gatewayName, period: `${rawInput.startDate}-${rawInput.endDate}` });

  if (user.role !== 'admin') {
    logAudit(user.id, user.role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', rawInput.campaignId, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: You do not have permission to run reconciliation.");
  }

  const validationResult = ReconciliationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, user.role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', rawInput.campaignId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid reconciliation input. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  if (!input.allCampaignsForSim) {
      logAudit(user.id, user.role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', rawInput.campaignId, { reason: 'Missing campaign data for simulation' });
      throw new Error("Simulation error: Missing campaign data for reconciliation service.");
  }

  try {
    const report = await reconcileTransactions(
      input.campaignId,
      input.allCampaignsForSim as Campaign[], 
      input.gatewayName,
      { start: new Date(input.startDate), end: new Date(input.endDate) }
    );
    
    const updatedDonationStatuses: Array<{donationId: string, newStatus: ReconciliationStatus, gatewayTimestamp?: string}> = [];

    report.matchedTransactions.forEach(d => {
      if(d.reconciliationStatus) {
        updatedDonationStatuses.push({ donationId: d.id, newStatus: d.reconciliationStatus, gatewayTimestamp: d.gatewayTimestamp });
      }
    });
    report.discrepancies.forEach(item => {
      if(item.internalDonation.reconciliationStatus) {
        updatedDonationStatuses.push({ donationId: item.internalDonation.id, newStatus: item.internalDonation.reconciliationStatus, gatewayTimestamp: item.internalDonation.gatewayTimestamp });
      }
    });
    
    const auditDetails = {
        gateway: input.gatewayName,
        period: `${input.startDate}-${rawInput.endDate}`,
        matched: report.matchedTransactions.length,
        unmatchedGateway: report.unmatchedGatewayTransactions.length,
        unmatchedInternal: report.unmatchedInternalDonations.length,
        discrepancies: report.discrepancies.length,
        statusesUpdated: updatedDonationStatuses.length
    };
    logAudit(user.id, user.role, 'RUN_RECONCILIATION', 'SUCCESS', 'reconciliation', input.campaignId, auditDetails);
    return {report, updatedDonationStatuses};

  } catch (error: any) {
    logAudit(user.id, user.role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', input.campaignId, { reason: 'Server error', error: error.message });
    throw new Error(`Server error: Reconciliation failed. ${error.message}`);
  }
}

