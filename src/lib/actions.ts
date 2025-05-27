// src/lib/actions.ts
'use server';

import { z } from "zod";
import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage } from "@/ai/flows/send-whatsapp-message";
import type { SendWhatsAppMessageOutput, WhatsAppInteractiveMessage } from "@/ai/types/whatsapp-message-types";
import { reconcileTransactions } from "@/services/reconciliationService";
import { campaignService } from '@/services/campaignService'; 
import { userService, type UserRegistrationData, type UserLoginData, type UserUpdateData } from '@/services/userService'; 
import { getCurrentUserWithRole, getCurrentUser, setMockSession, clearMockSession } from "@/lib/auth"; 
import { sendDonationReceiptNotification, sendNewCampaignNotification, sendCampaignUpdateNotification, sendReminderNotification, type RecipientContactDetails } from "@/services/notificationService"; 
import { auditService } from '@/services/auditService'; 
import type { Campaign, Donation, ImpactStory, RecurringDonationDetails, ReconciliationReport, ReconciliationStatus, Role, UserProfile, FxSettings, PlainTextPassword, Pledge, CampaignCategory, PaymentMethod as AppPaymentMethod, RecurringFrequency as AppRecurringFrequency } from "./types"; 
import { parseISO, isFuture, isPast, format } from 'date-fns';
import { FX_BUFFER_PERCENTAGE as GLOBAL_FX_BUFFER_PERCENTAGE } from "@/lib/config";
// import { getExchangeRates } from '@/services/fxService'; // Not directly used here if fxService manages its own rates

import { Prisma, AccountType as PrismaAccountType, RoleType as PrismaRoleType, CampaignStatus as PrismaCampaignStatus, PaymentMethod as PrismaPaymentMethod, RecurringFrequency as PrismaRecurringFrequency, CampaignCategory as PrismaCampaignCategory } from '@prisma/client';


// --- Utility for Logging (already using auditService directly in services) ---

// --- Zod Schemas for Action Inputs ---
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

const UpdateCampaignActionInputSchema = CreateCampaignActionInputSchema.partial().extend({
  id: z.string().min(1, "Campaign ID is required."),
  status: z.nativeEnum(PrismaCampaignStatus).optional(), // Allow status updates
});
type UpdateCampaignActionInput = z.infer<typeof UpdateCampaignActionInputSchema>;

const RecurringDonationDetailsActionSchema = z.object({
  frequency: z.nativeEnum(PrismaRecurringFrequency),
}).optional();

const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."), 
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.nativeEnum(PrismaPaymentMethod),
  recurringDetails: RecurringDonationDetailsActionSchema,
  donorId: z.string().optional(), 
  donorPhoneNumber: z.string().optional(),
  donorEmail: z.string().email().optional(),
});
type MakeDonationActionInput = z.infer<typeof MakeDonationActionInputSchema>;

const GenerateStorySummaryActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  title: z.string().min(3, "Story title must be at least 3 characters."),
  content: z.string().min(10, "Story content is required."),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI.").optional(),
  imageUrls: z.array(z.string().url()).optional(), 
  videoUrl: z.string().url().optional(),
});
type GenerateStorySummaryActionInput = z.infer<typeof GenerateStorySummaryActionInputSchema>;

const NotifyWhatsAppGroupActionInputSchema = z.object({
  groupId: z.string().min(5, "WhatsApp Group ID must be valid."), 
  campaignName: z.string().min(1, "Campaign name is required."), // This might be campaignId in practice
  storyTitle: z.string().optional(), 
  storySummary: z.string().optional(),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI.").optional(),
  customMessage: z.string().optional(), 
});
type NotifyWhatsAppGroupActionInput = z.infer<typeof NotifyWhatsAppGroupActionInputSchema>;

const ReconciliationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  gatewayName: z.string().min(3, "Payment gateway name is required (e.g., M-Pesa, Card)."),
  startDate: z.string().refine(val => !isNaN(Date.parse(val)), { message: "Start date must be a valid date string."}),
  endDate: z.string().refine(val => !isNaN(Date.parse(val)), { message: "End date must be a valid date string."}),
});
type ReconciliationActionInput = z.infer<typeof ReconciliationActionInputSchema>;

const RequestPasswordResetInputSchema = z.object({
  email: z.string().email("Invalid email address."),
});

const ResetPasswordInputSchema = z.object({
    email: z.string().email("User's email is required."), // Changed from token to email + code
    code: z.string().min(1, "Reset code is required."),
    newPassword: z.string().min(8, "New password must be at least 8 characters."),
});

const FxSettingsInputSchema = z.object({
  globalBufferPercentage: z.number().min(0).max(100),
  specificBuffers: z.record(z.string(), z.number().min(0).max(100)).optional(),
});
export type FxSettingsInput = z.infer<typeof FxSettingsInputSchema>;

// Output schema can remain as is if it defines what the client expects
const FxSettingsOutputSchema = z.object({
  globalBufferPercentage: z.number(),
  specificBuffers: z.record(z.string(), z.number()).optional(),
  rates: z.array(z.object({
    pair: z.string(),
    rate: z.number(), 
    lastUpdated: z.string(), 
  })),
});
export type FxSettingsOutput = z.infer<typeof FxSettingsOutputSchema>;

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

const SendPledgeReminderActionInputSchema = z.object({
  pledgeId: z.string().min(1, "Pledge ID is required."),
  campaignId: z.string().min(1, "Campaign ID is required to fetch pledge details correctly.")
});
export type SendPledgeReminderActionInput = z.infer<typeof SendPledgeReminderActionInputSchema>;


// --- Auth Actions ---
export async function registerUserAction(
  rawInput: RegisterUserInput
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
  await auditService.log({ action: 'REGISTER_USER_ACTION_ATTEMPT', status: 'INITIATED', details: { email: rawInput.email } });
  const validationResult = RegisterUserInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ action: 'REGISTER_USER_ACTION', status: 'FAILURE', details: { reason: 'Validation failed', errors: errorDetails } });
    return { success: false, error: `Invalid registration data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  try {
    const userProfile = await userService.register({
      name: data.name,
      email: data.email,
      password: data.password,
      phoneNumber: data.phoneNumber,
      accountType: data.accountType,
      organizationName: data.organizationName,
      taxId: data.taxId,
      role: data.role,
    });
    return { success: true, user: userProfile };
  } catch (error: any) {
    return { success: false, error: error.message || "Failed to register user." };
  }
}

export async function loginUserAction(
  rawInput: LoginUserInput
): Promise<{ success: boolean; user?: UserProfile; token?: string; error?: string }> {
  await auditService.log({ action: 'LOGIN_USER_ACTION_ATTEMPT', status: 'INITIATED', details: { email: rawInput.email } });
  const validationResult = LoginUserInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ action: 'LOGIN_USER_ACTION', status: 'FAILURE', details: { reason: 'Validation failed', errors: errorDetails } });
    return { success: false, error: `Invalid login data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  try {
    const loginResult = await userService.login(data);
    if (loginResult) {
      await setMockSession(loginResult.user, loginResult.token);
      return { success: true, user: loginResult.user, token: loginResult.token };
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
    await auditService.log({ action: 'REQUEST_PASSWORD_RESET_ACTION_ATTEMPT', status: 'INITIATED', details: { email: rawInput.email } });
    const validationResult = RequestPasswordResetInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        const errorDetails = validationResult.error.flatten().fieldErrors;
        await auditService.log({ action: 'REQUEST_PASSWORD_RESET_ACTION', status: 'FAILURE', details: { reason: 'Validation failed', errors: errorDetails } });
        return { success: false, error: `Invalid input. Errors: ${JSON.stringify(errorDetails)}` };
    }
    const { email } = validationResult.data;
    try {
        const resetCode = await userService.requestPasswordReset(email);
        if (resetCode) { // userService now returns the code for email sending simulation
            return { success: true, message: "If an account with this email exists, a password reset code has been generated.", resetCode };
        } else {
            // For security, usually return a generic success message even if user not found
            return { success: true, message: "If an account with this email exists, a password reset code has been generated.", resetCode: null };
        }
    } catch (error: any) {
        return { success: false, error: "An error occurred. Please try again." };
    }
}

export async function resetPasswordAction(
    rawInput: { email: string; code: string; newPassword: PlainTextPassword }
): Promise<{ success: boolean; message?: string; error?: string }> {
    await auditService.log({ action: 'RESET_PASSWORD_ACTION_ATTEMPT', status: 'INITIATED', details: { email: rawInput.email } });
    const validationResult = ResetPasswordInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        const errorDetails = validationResult.error.flatten().fieldErrors;
        await auditService.log({ action: 'RESET_PASSWORD_ACTION', status: 'FAILURE', details: { reason: 'Validation failed', errors: errorDetails } });
        return { success: false, error: `Invalid input. Errors: ${JSON.stringify(errorDetails)}` };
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
        return { success: false, error: "An error occurred while resetting your password." };
    }
}

// --- Campaign Actions ---
export async function createCampaignAction(
  rawInput: CreateCampaignActionInput
): Promise<Campaign> { 
  const { user, role } = await getCurrentUserWithRole();
  await auditService.log({ userId: user?.id, action: 'CREATE_CAMPAIGN_ACTION_ATTEMPT', status: 'INITIATED', details: { name: rawInput.name } });

  if (!user || (role !== 'ADMIN' && role !== 'ORGANIZER' && role !== 'CORPORATE')) {
    await auditService.log({ userId: user?.id, action: 'CREATE_CAMPAIGN_ACTION', status: 'FAILURE', details: { reason: 'Unauthorized' } });
    throw new Error("Unauthorized: You do not have permission to create campaigns.");
  }

  const validationResult = CreateCampaignActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ userId: user.id, action: 'CREATE_CAMPAIGN_ACTION', status: 'FAILURE', details: { reason: 'Validation failed', errors: errorDetails } });
    throw new Error(`Invalid campaign data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const data = validationResult.data;

  try {
    const campaignDataForService = { 
        ...data,
        goalAmount: data.goalAmount, // Prisma service expects Decimal, action expects number
        currency: data.currency,
        category: data.category,
        startDate: data.startDate ? new Date(data.startDate) : new Date(), 
        endDate: data.endDate ? new Date(data.endDate) : undefined,
        coverImage: data.coverImage || `https://picsum.photos/seed/${data.name.replace(/\s+/g, '-')}/600/400`, 
        fxBufferPercentage: data.fxBufferPercentage ? data.fxBufferPercentage / 100 : undefined, // Convert % to decimal
    };
    
    const newCampaignFromPrisma = await campaignService.create(campaignDataForService, user.id);
    const appCampaign = campaignService.mapPrismaCampaignToAppCampaign(newCampaignFromPrisma); // Map to app type
    
    await sendNewCampaignNotification(appCampaign); 
    
    return appCampaign;

  } catch (error: any) {
    await auditService.log({ userId: user.id, action: 'CREATE_CAMPAIGN_ACTION', status: 'FAILURE', details: { reason: 'Server error', error: error.message, stack: error.stack } });
    throw new Error(error.message || "Server error: Failed to create campaign. Please try again.");
  }
}

export async function updateCampaignAction(
  rawInput: UpdateCampaignActionInput
): Promise<{ success: boolean; campaign?: Campaign; error?: string }> { 
    const { user, role } = await getCurrentUserWithRole();
    await auditService.log({ userId: user?.id, action: 'UPDATE_CAMPAIGN_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'Campaign', entityId: rawInput.id });

    if (!user) {
        await auditService.log({ userId: null, action: 'UPDATE_CAMPAIGN_ACTION', status: 'FAILURE', entityType: 'Campaign', entityId: rawInput.id, details: { reason: 'Unauthorized - Not logged in' } });
        return { success: false, error: "Unauthorized: You must be logged in to update campaigns." };
    }
    
    const validationResult = UpdateCampaignActionInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        const errorDetails = validationResult.error.flatten().fieldErrors;
        await auditService.log({ userId: user.id, action: 'UPDATE_CAMPAIGN_ACTION', status: 'FAILURE', entityType: 'Campaign', entityId: rawInput.id, details: { reason: 'Validation failed', errors: errorDetails } });
        return { success: false, error: `Invalid campaign data. Errors: ${JSON.stringify(errorDetails)}` };
    }
    const { id: campaignId, ...updateData } = validationResult.data;
    
    const updateDataForService: Partial<Parameters<typeof campaignService.update>[1]> = { 
        ...updateData,
        goalAmount: updateData.goalAmount, // Prisma service expects Decimal
        startDate: updateData.startDate ? new Date(updateData.startDate) : undefined,
        endDate: updateData.endDate ? new Date(updateData.endDate) : undefined,
        fxBufferPercentage: updateData.fxBufferPercentage ? updateData.fxBufferPercentage / 100 : undefined,
        category: updateData.category,
        status: updateData.status,
    };

    try {
        const updatedCampaignFromPrisma = await campaignService.update(campaignId, updateDataForService, user.id);
        if (!updatedCampaignFromPrisma) {
            return { success: false, error: "Campaign not found or update failed." };
        }
        return { success: true, campaign: campaignService.mapPrismaCampaignToAppCampaign(updatedCampaignFromPrisma) };
    } catch (error: any) {
        await auditService.log({ userId: user.id, action: 'UPDATE_CAMPAIGN_ACTION', status: 'FAILURE', entityType: 'Campaign', entityId: campaignId, details: { reason: 'Server error', error: error.message, stack: error.stack } });
        return { success: false, error: error.message || "Failed to update campaign." };
    }
}

export async function deleteCampaignAction(
  campaignId: string
): Promise<{ success: boolean; error?: string }> {
    const { user, role } = await getCurrentUserWithRole();
    await auditService.log({ userId: user?.id, action: 'DELETE_CAMPAIGN_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'Campaign', entityId: campaignId });

    if (!user) {
        await auditService.log({ userId: null, action: 'DELETE_CAMPAIGN_ACTION', status: 'FAILURE', entityType: 'Campaign', entityId: campaignId, details: { reason: 'Unauthorized - Not logged in' } });
        return { success: false, error: "Unauthorized: You must be logged in." };
    }
     if (role !== 'ADMIN' && role !== 'ORGANIZER' && role !== 'CORPORATE') { 
        await auditService.log({ userId: user.id, action: 'DELETE_CAMPAIGN_ACTION', status: 'FAILURE', entityType: 'Campaign', entityId: campaignId, details: { reason: 'Unauthorized - Insufficient role' } });
        return { success: false, error: "Unauthorized: Insufficient permissions." };
    }

    try {
        const success = await campaignService.delete(campaignId, user.id);
        if (success) {
            return { success: true };
        } else {
            return { success: false, error: "Campaign not found or delete failed." };
        }
    } catch (error: any) {
        await auditService.log({ userId: user.id, action: 'DELETE_CAMPAIGN_ACTION', status: 'FAILURE', entityType: 'Campaign', entityId: campaignId, details: { reason: 'Server error', error: error.message, stack: error.stack } });
        return { success: false, error: error.message || "Failed to delete campaign." };
    }
}

// --- Donation Actions ---
export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<Donation> { 
  const { user: currentUser, role } = await getCurrentUserWithRole();
  const auditActor = currentUser?.id || rawInput.donorId || 'anonymous_api_caller';
  await auditService.log({ userId: auditActor, action: 'MAKE_DONATION_ACTION_API_CALL', status: 'INITIATED', entityType: 'DonationAPICall', details: { campaignId: rawInput.campaignId, amount: rawInput.amount } });

  const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ userId: auditActor, action: 'MAKE_DONATION_ACTION_API_CALL', status: 'FAILURE', details: { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails } });
    throw new Error(`Invalid donation data for API call. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:9002';
    const response = await fetch(`${appUrl}/api/payments/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', },
      body: JSON.stringify({
        ...input,
        amount: input.amount, // API expects number, Prisma service handles Decimal
        paymentMethod: input.paymentMethod,
        recurringDetails: input.recurringDetails ? {
            ...input.recurringDetails,
            frequency: input.recurringDetails.frequency,
        } : undefined,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.donation) {
      await auditService.log({ userId: auditActor, action: 'MAKE_DONATION_ACTION_API_CALL', status: 'FAILURE', entityType: 'DonationAPICall', entityId: result.donation?.transactionId, details: { campaignId: input.campaignId, reason: 'API call failed or no donation object returned', error: result.error, details: result.details } });
      throw new Error(result.error || `Failed to initiate payment via API. Status: ${response.status}`);
    }
    
    const savedDonation = result.donation as Donation; 
    await auditService.log({ userId: auditActor, action: 'MAKE_DONATION_ACTION_API_CALL', status: 'SUCCESS', entityType: 'DonationAPICall', entityId: savedDonation.transactionId, details: { campaignId: input.campaignId, amount: input.amount } });

    const campaign = await campaignService.getById(savedDonation.campaignId); // This returns App Campaign type
    if (!campaign) {
        console.warn(`[MAKE_DONATION_ACTION_WARN] Campaign ${savedDonation.campaignId} not found after successful donation ${savedDonation.id}.`);
    } else {
       // If a pledge was fulfilled by this donation, its status would have been updated by payment API/service layer
       const wasPledgeFulfilled = campaign.pledges.some(p => p.id === savedDonation.metadata?.pledgeId && p.status === 'fulfilled');
       if (wasPledgeFulfilled) {
           console.info(`[MAKE_DONATION_ACTION_INFO] Donation ${savedDonation.id} fulfilled pledge ${savedDonation.metadata?.pledgeId}.`);
       }
    }
    return savedDonation;

  } catch (error: any) {
    await auditService.log({ userId: auditActor, action: 'MAKE_DONATION_ACTION_API_CALL', status: 'FAILURE', entityType: 'DonationAPICall', details: { campaignId: input.campaignId, reason: 'Fetch error or unexpected API response', error: error.message, stack: error.stack } });
    throw new Error(`Failed to process donation: ${error.message || 'An unexpected error occurred.'}`);
  }
}

// --- Impact Story Actions ---
interface GenerateStorySummaryOutput { 
  title: string;
  summary?: string;
  mediaDataUri?: string;
  imageUrls?: string[];
  videoUrl?: string;
  content: string; // original content
}

export async function generateStorySummaryAction(
  input: GenerateStorySummaryActionInput
): Promise<GenerateStorySummaryOutput> { 
  const { user, role } = await getCurrentUserWithRole();
  await auditService.log({ userId: user?.id, action: 'GENERATE_STORY_SUMMARY_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'ImpactStory', details: { campaignId: input.campaignId, title: input.title } });

  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(input);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ userId: user?.id, action: 'GENERATE_STORY_SUMMARY_ACTION', status: 'FAILURE', entityType: 'ImpactStory', details: { campaignId: input.campaignId, reason: 'Validation failed', errors: errorDetails } });
    throw new Error(`Invalid story data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  
  const campaignFromPrisma = await campaignService.getPrismaCampaignById(input.campaignId);
  if (!campaignFromPrisma) {
    await auditService.log({ userId: user?.id, action: 'GENERATE_STORY_SUMMARY_ACTION', status: 'FAILURE', entityType: 'ImpactStory', details: { campaignId: input.campaignId, reason: 'Campaign not found' } });
    throw new Error("Campaign not found.");
  }
  if (!user) {
    await auditService.log({ userId: null, action: 'GENERATE_STORY_SUMMARY_ACTION', status: 'FAILURE', entityType: 'ImpactStory', details: { campaignId: input.campaignId, reason: 'User not logged in' } });
    throw new Error("User must be logged in to post impact stories.");
  }
  if (role !== 'ADMIN' && campaignFromPrisma.organizerId !== user?.id) {
    await auditService.log({ userId: user.id, action: 'GENERATE_STORY_SUMMARY_ACTION', status: 'FAILURE', entityType: 'ImpactStory', details: { campaignId: input.campaignId, reason: 'Unauthorized to add story' } });
    throw new Error("Unauthorized: You cannot add stories to this campaign.");
  }
  
  let aiSummaryContent = input.content; 
  if (input.mediaDataUri) { 
    try {
      const flowInput = { mediaDataUri: input.mediaDataUri };
      const summaryOutputFromAI = await generateImpactStorySummary(flowInput); 
      if (summaryOutputFromAI.summary) {
        aiSummaryContent = summaryOutputFromAI.summary;
      }
    } catch (aiError: any) {
      console.error("[GENERATE_STORY_SUMMARY_ACTION_ERROR] Error generating AI story summary:", { errorMessage: aiError.message, campaignId: input.campaignId, stack: aiError.stack });
    }
  }

  const storyDataForService = {
    title: input.title,
    content: input.content, 
    aiSummary: aiSummaryContent !== input.content ? aiSummaryContent : undefined, 
    imageUrls: input.imageUrls || [],
    videoUrl: input.videoUrl,
    authorId: user.id, 
    mediaDataUri: input.mediaDataUri, // Pass for service to potentially handle (e.g., upload if needed)
  };

  const savedStoryFromPrisma = await campaignService.addImpactStory(input.campaignId, storyDataForService);
  
  if (campaignFromPrisma.isGroupOnly && campaignFromPrisma.whatsAppGroupId) {
      const appCampaign = campaignService.mapPrismaCampaignToAppCampaign(campaignFromPrisma); // Map for notification
      await sendCampaignUpdateNotification(
          appCampaign, 
          { title: savedStoryFromPrisma.title, summary: savedStoryFromPrisma.aiSummary || savedStoryFromPrisma.content, mediaDataUri: savedStoryFromPrisma.mediaDataUri || undefined },
          { whatsappGroupId: campaignFromPrisma.whatsAppGroupId }
      );
  }
  return { 
      title: savedStoryFromPrisma.title,
      summary: savedStoryFromPrisma.aiSummary || undefined,
      mediaDataUri: savedStoryFromPrisma.mediaDataUri || undefined, 
      imageUrls: savedStoryFromPrisma.imageUrls,
      videoUrl: savedStoryFromPrisma.videoUrl || undefined,
      content: savedStoryFromPrisma.content,
  };
}

// --- Pledge Actions ---
export async function makePledgeAction(
  rawInput: MakePledgeActionInput
): Promise<{ success: boolean; pledge?: Pledge; error?: string }> { 
  const { user: currentUser } = await getCurrentUserWithRole(); 
  const pledgeeUserId = currentUser?.id || rawInput.userId; 
  const pledgeeUserName = currentUser?.name || rawInput.userName;
  
  await auditService.log({ userId: pledgeeUserId, action: 'MAKE_PLEDGE_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'Pledge', details: { campaignId: rawInput.campaignId, amount: rawInput.amount } });

  const validationResult = MakePledgeActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ userId: pledgeeUserId, action: 'MAKE_PLEDGE_ACTION', status: 'FAILURE', entityType: 'Pledge', details: { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails } });
    return { success: false, error: `Invalid pledge data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  const targetCampaignFromPrisma = await campaignService.getPrismaCampaignById(data.campaignId);
  if (!targetCampaignFromPrisma) {
    await auditService.log({ userId: pledgeeUserId, action: 'MAKE_PLEDGE_ACTION', status: 'FAILURE', entityType: 'Pledge', details: { campaignId: data.campaignId, reason: 'Campaign not found' } });
    return { success: false, error: "Campaign not found." };
  }
  if (targetCampaignFromPrisma.status !== 'ACTIVE') { 
    await auditService.log({ userId: pledgeeUserId, action: 'MAKE_PLEDGE_ACTION', status: 'FAILURE', entityType: 'Pledge', details: { campaignId: data.campaignId, reason: `Campaign not active, status: ${targetCampaignFromPrisma.status}` } });
    return { success: false, error: `Campaign "${targetCampaignFromPrisma.name}" is not currently active and cannot accept pledges.` };
  }

  try {
    const pledgeUser = await userService.getById(data.userId) || (data.userId.includes('@') ? null : await userService.findByPhoneNumber(data.userId));
    if (!pledgeUser && !data.userId.startsWith('WA_USER_')) { // Allow anonymous WA users based on ID pattern
        await auditService.log({ userId: pledgeeUserId, action: 'MAKE_PLEDGE_ACTION', status: 'FAILURE', entityType: 'Pledge', details: { campaignId: data.campaignId, reason: 'Pledger user not found by ID/Phone' } });
        return { success: false, error: "Pledger user profile not found or invalid ID." };
    }
    const resolvedUserId = pledgeUser ? pledgeUser.id : data.userId; // Use actual ID or WhatsApp ID

    const pledgeDataForService = {
      campaignId: data.campaignId,
      userId: resolvedUserId, 
      userName: data.userName, 
      amount: data.amount, // Prisma service expects Decimal
      currency: data.currency,
      status: Prisma.PledgeStatus.PENDING, 
      expectedFulfilmentDate: data.expectedFulfilmentDate ? new Date(data.expectedFulfilmentDate) : undefined,
      notes: data.notes,
    };
    const newPledgeFromPrisma = await campaignService.addPledge(data.campaignId, pledgeDataForService);
    return { success: true, pledge: campaignService.mapPrismaPledgeToAppPledge(newPledgeFromPrisma) };
  } catch (error: any) {
    await auditService.log({ userId: pledgeeUserId, action: 'MAKE_PLEDGE_ACTION', status: 'FAILURE', entityType: 'Pledge', details: { campaignId: data.campaignId, reason: 'Server error', error: error.message, stack: error.stack } });
    return { success: false, error: error.message || "Failed to make pledge." };
  }
}

// --- Admin/User Management Actions ---
export async function updateUserRoleAction(
  userIdToUpdate: string,
  newRole: PrismaRoleType 
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    const { user: adminUser, role: adminRole } = await getCurrentUserWithRole();
    await auditService.log({ userId: adminUser?.id, action: 'UPDATE_USER_ROLE_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'UserRole', entityId: userIdToUpdate, details: { newRole } });

    if (!adminUser || adminRole !== 'ADMIN') { 
        await auditService.log({ userId: adminUser?.id, action: 'UPDATE_USER_ROLE_ACTION', status: 'FAILURE', entityType: 'UserRole', entityId: userIdToUpdate, details: { reason: 'Unauthorized - Admin only' } });
        return { success: false, error: "Unauthorized: Only admins can change user roles." };
    }
    try {
        const updatedUser = await userService.updateUserRole(userIdToUpdate, newRole);
        if (updatedUser) { // userService.updateUserRole returns UserProfile
            return { success: true, user: updatedUser };
        } else {
            return { success: false, error: "User not found or role update failed." };
        }
    } catch (error: any) {
        return { success: false, error: error.message || "Failed to update user role." };
    }
}

export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  const { user, role } = await getCurrentUserWithRole(); 
  await auditService.log({ userId: user?.id, action: 'NOTIFY_WHATSAPP_STORY_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'Notification', entityId: rawInput.groupId, details: { campaignName: rawInput.campaignName } });

  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ userId: user?.id, action: 'NOTIFY_WHATSAPP_STORY_ACTION', status: 'FAILURE', entityType: 'Notification', entityId: rawInput.groupId, details: { reason: 'Validation failed', errors: errorDetails } });
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;
  
  const campaignFromPrisma = await campaignService.getPrismaCampaignById(input.campaignName); // Assume campaignName can be ID
  if(campaignFromPrisma){
     const appCampaign = campaignService.mapPrismaCampaignToAppCampaign(campaignFromPrisma);
     await sendCampaignUpdateNotification(
         appCampaign, 
         { title: input.storyTitle || "New Update", summary: input.storySummary, mediaDataUri: input.mediaDataUri },
         { whatsappGroupId: input.groupId }
     );
     return { success: true, messageId: `sim_notif_${Date.now()}`}; 
  } else {
      const message = input.customMessage || `📣 New Impact Story for "${input.campaignName}"!\n\nTitle: ${input.storyTitle || 'Update'}\n${input.storySummary ? `Summary: ${input.storySummary}\n` : ''}\nCheck out the campaign page for more details.`;
       return sendWhatsAppMessage({
          phoneNumber: input.groupId, 
          message: message,
          mediaDataUri: input.mediaDataUri,
       });
  }
}

export async function notifyGroupCampaignCreatedAction(
  rawInput: Pick<NotifyWhatsAppGroupActionInput, 'groupId' | 'campaignName' | 'customMessage'>
): Promise<SendWhatsAppMessageOutput> {
  const { user, role } = await getCurrentUserWithRole(); 
  await auditService.log({ userId: user?.id, action: 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'Notification', entityId: rawInput.groupId, details: { campaignName: rawInput.campaignName } });
  
  const campaignFromPrisma = await campaignService.getPrismaCampaignById(rawInput.campaignName); // Assume campaignName can be ID
  if (campaignFromPrisma) {
      const appCampaign = campaignService.mapPrismaCampaignToAppCampaign(campaignFromPrisma);
      await sendNewCampaignNotification(appCampaign);  
      return { success: true, messageId: `sim_new_camp_notif_${Date.now()}` }; 
  } else {
      const message = rawInput.customMessage || `Salaam! A new Kipochi fundraising campaign "${rawInput.campaignName}" has been set up for this group. Let's make it a success! 🎉`;
      return sendWhatsAppMessage({
        phoneNumber: rawInput.groupId, 
        message: message,
      });
  }
}

export async function runReconciliationAction(
  rawInput: ReconciliationActionInput
): Promise<{report: ReconciliationReport, updatedDonationStatuses: Array<{donationId: string, newStatus: ReconciliationStatus, gatewayTimestamp?: string}>}> {
  const { user, role } = await getCurrentUserWithRole();
  await auditService.log({ userId: user?.id, action: 'RUN_RECONCILIATION_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'Reconciliation', entityId: rawInput.campaignId, details: { gateway: rawInput.gatewayName, period: `${rawInput.startDate}-${rawInput.endDate}` } });

  if (!user || role !== 'ADMIN') {
    await auditService.log({ userId: user?.id, action: 'RUN_RECONCILIATION_ACTION', status: 'FAILURE', entityType: 'Reconciliation', entityId: rawInput.campaignId, details: { reason: 'Unauthorized' } });
    throw new Error("Unauthorized: You do not have permission to run reconciliation.");
  }

  const validationResult = ReconciliationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ userId: user.id, action: 'RUN_RECONCILIATION_ACTION', status: 'FAILURE', entityType: 'Reconciliation', entityId: rawInput.campaignId, details: { reason: 'Validation failed', errors: errorDetails } });
    throw new Error(`Invalid reconciliation input. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  try {
    const result = await reconcileTransactions(
      input.campaignId,
      input.gatewayName,
      { start: new Date(input.startDate), end: new Date(input.endDate) }
    );
    
    for (const update of result.updatedDonationStatuses) {
        await campaignService.updateDonationReconciliationStatus(
            update.donationId,
            update.newStatus as Prisma.ReconciliationStatus, 
            update.gatewayTimestamp
        );
    }
    
    await auditService.log({ userId: user.id, action: 'RUN_RECONCILIATION_ACTION', status: 'SUCCESS', entityType: 'Reconciliation', entityId: input.campaignId, details: { gateway: input.gatewayName, matched: result.report.matchedTransactions.length } });
    return result; 

  } catch (error: any) {
    await auditService.log({ userId: user.id, action: 'RUN_RECONCILIATION_ACTION', status: 'FAILURE', entityType: 'Reconciliation', entityId: input.campaignId, details: { reason: 'Server error', error: error.message, stack: error.stack } });
    throw new Error(`Server error: Reconciliation failed. ${error.message}`);
  }
}

export async function triggerReminderAction(
    reminderType: 'recurring_donation_due' | 'campaign_ending_soon' | 'pledge_due',
    targetUserId: string, 
    relatedCampaignId: string,
    relatedDonationId?: string,
    relatedPledgeId?: string 
): Promise<{success: boolean, error?: string}> {
    const { user: adminUser } = await getCurrentUserWithRole(); 
    const performingUserId = adminUser?.id || 'system_scheduler';
    await auditService.log({ userId: performingUserId, action: `TRIGGER_REMINDER_ACTION_${reminderType.toUpperCase()}_ATTEMPT`, status: 'INITIATED', entityType: reminderType, entityId: relatedCampaignId });

    const recipientUser = await userService.getById(targetUserId); 
    const campaignFromPrisma = await campaignService.getPrismaCampaignById(relatedCampaignId); 

    if (!recipientUser || !campaignFromPrisma) {
        const reason = !recipientUser ? `Recipient user ${targetUserId} not found.` : `Campaign ${relatedCampaignId} not found.`;
        await auditService.log({ userId: performingUserId, action: `TRIGGER_REMINDER_ACTION_${reminderType.toUpperCase()}`, status: 'FAILURE', entityType: reminderType, entityId: relatedCampaignId, details: { reason } });
        return { success: false, error: `Cannot send reminder: ${reason}`};
    }
    const appCampaign = campaignService.mapPrismaCampaignToAppCampaign(campaignFromPrisma);

    const recipientContacts: RecipientContactDetails = {
        email: recipientUser.email,
        sms: recipientUser.phoneNumber || undefined,
        whatsapp: recipientUser.phoneNumber || targetUserId, 
    };

    let reminderDetails: any = { campaignName: appCampaign.name, donorName: recipientUser.name, campaignKeywordOrId: appCampaign.id };

    if (reminderType === 'recurring_donation_due' && relatedDonationId) {
        const donation = await campaignService.getDonationById(relatedDonationId); 
        if (donation?.recurringDonationId && donation.recurringDetails) { 
             reminderDetails = {
                ...reminderDetails,
                amount: donation.amount, // App type has number
                currency: donation.currency,
                nextDonationDate: donation.recurringDetails.nextDonationDate,
            };
        } else {
             await auditService.log({ userId: performingUserId, action: `TRIGGER_REMINDER_ACTION_${reminderType.toUpperCase()}`, status: 'FAILURE', entityType: reminderType, entityId: relatedCampaignId, details: { reason: `Recurring donation ${relatedDonationId} details not found.` } });
            return { success: false, error: "Could not find recurring donation details for reminder."};
        }
    } else if (reminderType === 'campaign_ending_soon') {
        reminderDetails.campaignEndDate = appCampaign.endDate;
    } else if (reminderType === 'pledge_due' && relatedPledgeId) {
        const pledge = await campaignService.getPledgeById(relatedPledgeId); // App type Pledge
        if (pledge && pledge.status === 'pending') { 
            reminderDetails = {
                ...reminderDetails,
                amount: pledge.amount,
                currency: pledge.currency,
                pledgeDate: pledge.pledgeDate,
                expectedFulfilmentDate: pledge.expectedFulfilmentDate,
            };
        } else {
            const reason = !pledge ? `Pledge ${relatedPledgeId} not found.` : `Pledge ${relatedPledgeId} is not pending (status: ${pledge?.status}).`;
            await auditService.log({ userId: performingUserId, action: `TRIGGER_REMINDER_ACTION_${reminderType.toUpperCase()}`, status: 'FAILURE', entityType: reminderType, entityId: relatedCampaignId, details: { reason } });
            return { success: false, error: `Cannot send reminder: ${reason}` };
        }
    }
    
    try {
        await sendReminderNotification(reminderType, reminderDetails, recipientContacts);
        if (reminderType === 'pledge_due' && relatedPledgeId) {
            await campaignService.updatePledgeReminderSentTimestamp(relatedPledgeId, new Date().toISOString());
        }
        await auditService.log({ userId: performingUserId, action: `TRIGGER_REMINDER_ACTION_${reminderType.toUpperCase()}`, status: 'SUCCESS', entityType: reminderType, entityId: relatedCampaignId, details: { recipientUserId: targetUserId } });
        return { success: true };
    } catch (error: any) {
        await auditService.log({ userId: performingUserId, action: `TRIGGER_REMINDER_ACTION_${reminderType.toUpperCase()}`, status: 'FAILURE', entityType: reminderType, entityId: relatedCampaignId, details: { recipientUserId: targetUserId, error: error.message, stack: error.stack } });
        return { success: false, error: error.message as string };
    }
}

export async function getAllUsersAction(options?: {
    page?: number;
    limit?: number;
    accountType?: PrismaAccountType; // Use Prisma type for filtering
    subscription?: PrismaSubscriptionTier; // Use Prisma type
    role?: PrismaRoleType; // Use Prisma type
    search?: string;
  }): Promise<{ users: UserProfile[]; total: number, totalPages: number }> { 
  const { user, role } = await getCurrentUserWithRole();
  await auditService.log({ userId: user?.id, action: 'GET_ALL_USERS_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'UserManagement' });

  if (!user || role !== 'ADMIN') {
    await auditService.log({ userId: user?.id, action: 'GET_ALL_USERS_ACTION', status: 'FAILURE', entityType: 'UserManagement', details: { reason: 'Unauthorized' } });
    throw new Error("Unauthorized: Only admins can view all users.");
  }

  try {
    const result = await userService.getAll(options); 
    return result; // userService.getAll now returns UserProfile[] and total/totalPages
  } catch (error: any) {
    throw new Error("Failed to fetch users.");
  }
}

// --- FX Management Actions ---
// Placeholder for actual FxConfigService or similar
async function getDbFxRates(): Promise<FxRate[]> {
    const ratesFromDb = await prisma.fXRate.findMany({ where: { validTo: null }, orderBy: { fromCurrency: 'asc', toCurrency: 'asc' } });
    return ratesFromDb.map(r => ({
        pair: `${r.fromCurrency}/${r.toCurrency}`,
        rate: r.rate.toNumber(),
        lastUpdated: r.updatedAt.toISOString(),
    }));
}


export async function getFxSettingsAction(): Promise<FxSettingsOutput> {
  const { user, role } = await getCurrentUserWithRole();
  await auditService.log({ userId: user?.id, action: 'GET_FX_SETTINGS_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'FxSettings' });

  if (!user || role !== 'ADMIN') {
    await auditService.log({ userId: user?.id, action: 'GET_FX_SETTINGS_ACTION', status: 'FAILURE', entityType: 'FxSettings', details: { reason: 'Unauthorized' } });
    throw new Error("Unauthorized: Only admins can view FX settings.");
  }
  
  try {
    // In a real app, globalBufferPercentage and specificBuffers would come from a config table
    const rates = await getDbFxRates(); 
    
    const settings = {
        globalBufferPercentage: GLOBAL_FX_BUFFER_PERCENTAGE * 100, 
        specificBuffers: {}, // Placeholder for DB stored specific buffers
        rates: rates,
    };
    await auditService.log({ userId: user.id, action: 'GET_FX_SETTINGS_ACTION', status: 'SUCCESS', entityType: 'FxSettings', details: { settingsCount: rates.length } });
    return settings;
  } catch (error: any) {
    await auditService.log({ userId: user?.id, action: 'GET_FX_SETTINGS_ACTION', status: 'FAILURE', entityType: 'FxSettings', details: { reason: 'Error fetching FX settings/rates', error: error.message } });
    throw new Error("Failed to retrieve FX settings and rates.");
  }
}

export async function updateFxSettingsAction(
  rawInput: FxSettingsInput 
): Promise<FxSettingsOutput> {
  const { user, role } = await getCurrentUserWithRole();
  await auditService.log({ userId: user?.id, action: 'UPDATE_FX_SETTINGS_ACTION_ATTEMPT', status: 'INITIATED', entityType: 'FxSettings', details: { input: rawInput } });

  if (!user || role !== 'ADMIN') {
    await auditService.log({ userId: user?.id, action: 'UPDATE_FX_SETTINGS_ACTION', status: 'FAILURE', entityType: 'FxSettings', details: { reason: 'Unauthorized' } });
    throw new Error("Unauthorized: Only admins can update FX settings.");
  }

  const validationResult = FxSettingsInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await auditService.log({ userId: user.id, action: 'UPDATE_FX_SETTINGS_ACTION', status: 'FAILURE', entityType: 'FxSettings', details: { reason: 'Validation failed', errors: errorDetails } });
    throw new Error(`Invalid FX settings data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const data = validationResult.data;

  // TODO: Implement DB update for globalBufferPercentage and specificBuffers
  // For now, this action will log and return the current rates with the provided buffer conceptually applied.
  console.warn("[TODO] DB persistence for FX buffer settings in updateFxSettingsAction is not yet implemented.");
  
  const currentRates = await getDbFxRates();

  const updatedSettings = {
    globalBufferPercentage: data.globalBufferPercentage,
    specificBuffers: data.specificBuffers || {},
    rates: currentRates,
  };

  await auditService.log({ userId: user.id, action: 'UPDATE_FX_SETTINGS_ACTION', status: 'SUCCESS', entityType: 'FxSettings', details: { updatedGlobalBuffer: data.globalBufferPercentage } });
  return updatedSettings;
}
