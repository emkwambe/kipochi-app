// src/lib/actions.ts
'use server';

import { z } from "zod";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage } from "@/ai/flows/send-whatsapp-message";
import type { SendWhatsAppMessageOutput } from "@/ai/types/whatsapp-message-types";
import { campaignService } from '@/services/campaignService';
import { userService } from '@/services/userService';
import { getCurrentUser, getCurrentUserWithRole, setMockSession, clearMockSession } from "@/lib/auth";
import { sendDonationReceiptNotification, sendNewCampaignNotification, sendCampaignUpdateNotification, sendReminderNotification, type RecipientContactDetails } from "@/services/notificationService";
import { reconcileTransactions } from '@/services/reconciliationService';
import { auditService } from '@/services/auditService';
import type { Campaign, Donation, ImpactStory, Pledge, ReconciliationReport, ReconciliationStatus, Role, UserProfile, PlainTextPassword, FxSettings } from "./types";
import { Prisma, AccountType as PrismaAccountType, RoleType as PrismaRoleType, CampaignStatus as PrismaCampaignStatus, PaymentMethod as PrismaPaymentMethod, RecurringFrequency as PrismaRecurringFrequency, CampaignCategory as PrismaCampaignCategory } from '@prisma/client';

// Server action to get all campaigns, which can be called from client components
export async function getAllCampaignsAction(): Promise<Campaign[]> {
  try {
    const campaigns = await campaignService.getAll();
    return campaigns;
  } catch (error) {
    console.error("Action Error: Failed to fetch campaigns.", error);
    return []; // Return empty array on error to prevent client crash
  }
}

// --- Zod Schemas for Action Inputs ---
// Schemas now use Prisma enums for validation where applicable

const RegisterUserInputSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email("Invalid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  phoneNumber: z.string().optional(),
  accountType: z.nativeEnum(PrismaAccountType).default(PrismaAccountType.INDIVIDUAL),
  organizationName: z.string().optional(),
  taxId: z.string().optional(),
  role: z.nativeEnum(PrismaRoleType).default(PrismaRoleType.DONOR).optional(),
});
export type RegisterUserInput = z.infer<typeof RegisterUserInputSchema>;

const LoginUserInputSchema = z.object({
  email: z.string().email("Invalid email address."),
  password: z.string().min(1, "Password is required."),
});
export type LoginUserInput = z.infer<typeof LoginUserInputSchema>;

const CreateCampaignActionInputSchema = z.object({
  name: z.string().min(3, "Campaign name must be at least 3 characters."),
  description: z.string().min(10, "Description must be at least 10 characters."),
  goalAmount: z.number().positive("Goal amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters.").default("KES"),
  category: z.nativeEnum(PrismaCampaignCategory).default(PrismaCampaignCategory.OTHER),
  startDate: z.string().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "Start date must be a valid date string."
  }).optional(),
  endDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "End date must be a valid date string."
  }),
  coverImage: z.string().url("Cover image must be a valid URL.").optional().or(z.literal('')),
  isGroupOnly: z.boolean().optional().default(false),
  whatsAppGroupId: z.string().optional().or(z.literal('')),
  whatsAppGroupInviteLink: z.string().url("Must be a valid URL for WhatsApp group invite link").optional().or(z.literal('')),
  allowsRecurringDonations: z.boolean().optional().default(true),
  sendDonationUpdatesToGroup: z.boolean().optional().default(true),
  fxBufferPercentage: z.number().min(0).max(100).optional().describe("Campaign-specific FX buffer percentage (e.g., 5 for 5%). Overrides global buffer."),
});
type CreateCampaignActionInput = z.infer<typeof CreateCampaignActionInputSchema>;

export type MakeDonationActionInput = {
    campaignId: string;
    donorName: string;
    amount: number;
    currency: string;
    paymentMethod: Prisma.PaymentMethod;
    recurringDetails?: {
        frequency: Prisma.RecurringFrequency;
        nextDonationDate?: string;
        status?: "active" | "paused" | "cancelled" | "completed";
    };
    donorId?: string;
    fulfilledPledgeId?: string;
};


const GenerateStorySummaryActionInputSchema = z.object({
    campaignId: z.string().min(1, "Campaign ID is required."),
    title: z.string().min(3, "Story title is required"),
    mediaDataUri: z.string().startsWith("data:").describe("Media content as a data URI."),
});
type GenerateStorySummaryActionInput = z.infer<typeof GenerateStorySummaryActionInputSchema>;

const NotifyWhatsAppGroupActionInputSchema = z.object({
  groupId: z.string().min(5, "WhatsApp Group ID must be valid."),
  campaignName: z.string().min(1, "Campaign name is required."),
  storyTitle: z.string().optional(),
  storySummary: z.string().optional(),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI.").optional(),
  customMessage: z.string().optional(),
});
type NotifyWhatsAppGroupActionInput = z.infer<typeof NotifyWhatsAppGroupActionInputSchema>;

const RequestPasswordResetInputSchema = z.object({
  email: z.string().email("Invalid email address."),
});

const ResetPasswordInputSchema = z.object({
    email: z.string().email("User's email is required."),
    code: z.string().min(1, "Reset code is required."),
    newPassword: z.string().min(8, "New password must be at least 8 characters."),
});

const MakePledgeActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  userId: z.string().min(1, "User ID (WhatsApp ID or Kipochi ID) is required."),
  userName: z.string().min(1, "User name is required."),
  amount: z.number().positive("Pledge amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  expectedFulfilmentDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "Expected fulfilment date must be a valid date string."
  }),
  notes: z.string().optional(),
});
export type MakePledgeActionInput = z.infer<typeof MakePledgeActionInputSchema>;

const ReconciliationActionInputSchema = z.object({
    campaignId: z.string().min(1, "Campaign ID is required."),
    gatewayName: z.string().min(1, "Gateway name is required."),
    startDate: z.string().refine(val => !isNaN(Date.parse(val)), "Start date must be a valid date string."),
    endDate: z.string().refine(val => !isNaN(Date.parse(val)), "End date must be a valid date string."),
    allCampaignsForSim: z.any().optional(), // For simulation purposes only
});
type ReconciliationActionInput = z.infer<typeof ReconciliationActionInputSchema>;


// --- Auth Actions ---
export async function registerUserAction(
  rawInput: RegisterUserInput
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    try {
        const userProfile = await userService.register(rawInput);
        return { success: true, user: userProfile };
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to register user." };
    }
}

export async function loginUserAction(
  rawInput: LoginUserInput
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    try {
        const loginResult = await userService.login(rawInput);
        if (loginResult) {
            await setMockSession(loginResult.user, loginResult.token);
            return { success: true, user: loginResult.user };
        } else {
            return { success: false, error: "Invalid email or password." };
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to login." };
    }
}

export async function logoutUserAction(): Promise<void> {
    const { user } = await getCurrentUserWithRole();
    await auditService.log({ userId: user?.id, action: 'LOGOUT_USER_ACTION', status: 'INITIATED', entityId: user?.id });
    await clearMockSession();
    await auditService.log({ userId: user?.id, action: 'LOGOUT_USER_ACTION', status: 'SUCCESS', entityId: user?.id });
}

export async function requestPasswordResetAction(
    rawInput: { email: string }
): Promise<{ success: boolean; message?: string; error?: string; resetCode?: string | null }> {
    const validationResult = RequestPasswordResetInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        return { success: false, error: "Invalid email address provided." };
    }
    try {
        const resetCode = await userService.requestPasswordReset(validationResult.data.email);
        return { success: true, message: "If an account with this email exists, a password reset code has been generated.", resetCode };
    } catch (error: any) {
        return { success: false, error: error.message || "An error occurred." };
    }
}

export async function resetPasswordAction(
    rawInput: { email: string; code: string; newPassword: PlainTextPassword }
): Promise<{ success: boolean; message?: string; error?: string }> {
    const validationResult = ResetPasswordInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        return { success: false, error: "Invalid input provided for password reset." };
    }
    const { email, code, newPassword } = validationResult.data;
    try {
        const success = await userService.resetPassword(email, code, newPassword);
        if (success) {
            return { success: true, message: "Your password has been reset successfully." };
        } else {
            return { success: false, error: "Invalid or expired reset code." };
        }
    } catch (error: any) {
        return { success: false, error: error.message || "An error occurred." };
    }
}

// --- Campaign Actions ---
export async function createCampaignAction(
  rawInput: CreateCampaignActionInput
): Promise<Campaign> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Unauthorized: You must be logged in to create campaigns.");
  }
  
  const validationResult = CreateCampaignActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    throw new Error(`Invalid campaign data. Errors: ${JSON.stringify(validationResult.error.flatten().fieldErrors)}`);
  }

  const data = validationResult.data;
  const campaignDataForService = {
      ...data,
      creatorId: user.id,
      creatorName: user.name, // Will be sourced from relation in service, but good to have
      fxBufferPercentage: data.fxBufferPercentage ? data.fxBufferPercentage / 100 : undefined,
  } as Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'pledges'>;

  const newCampaign = await campaignService.create(campaignDataForService, user.id);
  await sendNewCampaignNotification(newCampaign);
  return newCampaign;
}

// --- Donation Actions ---
export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<Donation> {
    // This action now directly calls the payment API route, which in turn uses the service.
    // This maintains separation of concerns (actions orchestrate, APIs handle HTTP).
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:9002';
    const response = await fetch(`${appUrl}/api/payments/initiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rawInput),
    });

    const result = await response.json();
    if (!response.ok || !result.success || !result.donation) {
        throw new Error(result.error || `Failed to initiate payment via API. Status: ${response.status}`);
    }

    const savedDonation: Donation = result.donation;

    // Post-donation logic: If this donation fulfilled a pledge, update the pledge.
    if (savedDonation.status === 'succeeded' && rawInput.fulfilledPledgeId) {
        await campaignService.updatePledgeStatus(rawInput.fulfilledPledgeId, 'fulfilled', savedDonation.id);
        console.log(`[ACTION_INFO] Pledge ${rawInput.fulfilledPledgeId} marked as fulfilled by donation ${savedDonation.id}.`);
    }

    return savedDonation;
}

// --- Impact Story Actions ---
export async function generateStorySummaryAction(
  input: GenerateStorySummaryActionInput
): Promise<ImpactStory> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("User must be logged in to post impact stories.");
  }

  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(input);
  if (!validationResult.success) {
    throw new Error(`Invalid story data: ${JSON.stringify(validationResult.error.flatten())}`);
  }

  const { campaignId, title, mediaDataUri } = validationResult.data;
  const aiResult = await generateImpactStorySummary({ mediaDataUri });

  const storyDataForService = {
    title: title,
    summary: aiResult.summary,
    mediaDataUri: mediaDataUri,
    authorId: user.id
  };
  
  const savedStory = await campaignService.addImpactStory(campaignId, storyDataForService);
  return savedStory;
}

// --- Pledge Actions ---
export async function makePledgeAction(
  rawInput: MakePledgeActionInput
): Promise<{ success: boolean; pledge?: Pledge; error?: string }> {
    const validationResult = MakePledgeActionInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        return { success: false, error: `Invalid pledge data. Errors: ${JSON.stringify(validationResult.error.flatten().fieldErrors)}` };
    }
    try {
        const pledgeData = {
            ...validationResult.data,
            pledgeDate: new Date().toISOString(),
            status: 'pending' as Pledge['status'],
        };
        const pledge = await campaignService.addPledge(validationResult.data.campaignId, pledgeData);
        return { success: true, pledge };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

// --- Admin/User Management Actions ---
export async function updateUserRoleAction(
  userIdToUpdate: string,
  newRole: PrismaRoleType
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    const adminUser = await getCurrentUser();
    if (!adminUser || adminUser.role !== 'admin') {
        return { success: false, error: "Unauthorized: Only admins can change user roles." };
    }
    try {
        const updatedUser = await userService.update(userIdToUpdate, { role: newRole });
        return { success: true, user: updatedUser };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getAllUsersAction(): Promise<UserProfile[]> {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
        throw new Error("Unauthorized: Only admins can view all users.");
    }
    const result = await userService.getAll();
    return result.users;
}

// --- WhatsApp Notification Actions ---
export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    throw new Error(`Invalid notification data: ${JSON.stringify(validationResult.error.flatten())}`);
  }
  const { groupId, campaignName, storyTitle, storySummary, mediaDataUri } = validationResult.data;
  
  const message = `📣 New Impact Story for "${campaignName}"!\n\n*${storyTitle}*\n_${storySummary}_\n\nCheck out the campaign page for the full update!`;
  return sendWhatsAppMessage({ phoneNumber: groupId, message, mediaDataUri });
}

export async function notifyGroupCampaignCreatedAction(
  rawInput: Pick<NotifyWhatsAppGroupActionInput, 'groupId' | 'campaignName'>
): Promise<SendWhatsAppMessageOutput> {
  const { groupId, campaignName } = rawInput;
  const message = `Salaam! A new Kipochi fundraising campaign "${campaignName}" has been set up for this group. Let's make it a success! 🎉`;
  return sendWhatsAppMessage({ phoneNumber: groupId, message });
}

// --- Other Actions (reconciliation, reminders, FX) ---
export async function runReconciliationAction(
  rawInput: ReconciliationActionInput
): Promise<{ success: boolean; report?: ReconciliationReport, updatedDonationStatuses?: Array<{donationId: string, newStatus: ReconciliationStatus, gatewayTimestamp?: string}>; error?: string }> {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') {
    return { success: false, error: "Unauthorized: Only admins can run reconciliation." };
  }
  const validationResult = ReconciliationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    return { success: false, error: `Invalid reconciliation input. Errors: ${JSON.stringify(validationResult.error.flatten().fieldErrors)}` };
  }
  try {
    const { report, updatedDonationStatuses } = await reconcileTransactions(
      validationResult.data.campaignId,
      validationResult.data.gatewayName,
      { start: new Date(validationResult.data.startDate), end: new Date(validationResult.data.endDate) }
    );
    return { success: true, report, updatedDonationStatuses };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function triggerReminderAction(
    reminderType: 'recurring_donation_due' | 'campaign_ending_soon' | 'pledge_due',
    targetUserId: string,
    relatedCampaignId: string,
    relatedEntityId?: string // donationId or pledgeId
): Promise<{ success: boolean; error?: string }> {
    const user = await userService.getById(targetUserId);
    const campaign = await campaignService.getById(relatedCampaignId);
    if (!user || !campaign) {
        return { success: false, error: "User or Campaign not found."};
    }
    
    // This is a simplified call, the real service has more detail
    await sendReminderNotification(reminderType, {
        campaignName: campaign.name,
        donorName: user.name,
    }, { email: user.email, sms: user.phoneNumber, whatsapp: user.phoneNumber });

    if (reminderType === 'pledge_due' && relatedEntityId) {
        await campaignService.updatePledgeReminderSentTimestamp(relatedEntityId, new Date().toISOString());
    }

    return { success: true };
}

export async function getFxSettingsAction(): Promise<FxSettings> {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
        throw new Error("Unauthorized: Only admins can view FX settings.");
    }
    // This is a placeholder for a more complex service that would fetch from a database or config
    return {
        globalBufferPercentage: 5.0, // Default 5%
        rates: [], // Rates will be fetched separately for display
    };
}

export async function updateFxSettingsAction(
  input: { globalBufferPercentage: number }
): Promise<FxSettings> {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
        throw new Error("Unauthorized: Only admins can update FX settings.");
    }
    console.log(`[FX_ACTION] Updating global buffer to ${input.globalBufferPercentage}%`);
    // Placeholder logic
    return {
        globalBufferPercentage: input.globalBufferPercentage,
        rates: [],
    };
}
