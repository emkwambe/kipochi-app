// src/lib/actions.ts
'use server';

import { z } from "zod";
import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage } from "@/ai/flows/send-whatsapp-message";
import type { SendWhatsAppMessageOutput } from "@/ai/types/whatsapp-message-types";
import { reconcileTransactions } from "@/services/reconciliationService";
import { 
  campaignService
} from '@/services/campaignService'; // Assuming campaignService is refactored and exported
import { 
  userService, 
  type UserRegistrationData,
  type UserLoginData,
  type UserUpdateData
} from '@/services/userService'; // userService will be the new class instance

import { hashPassword, verifyPassword, generateToken } from "@/services/authService"; // Old authService, to be phased out or re-evaluated
import { setMockSession, clearMockSession, getCurrentUserWithRole, getCurrentUser } from "@/lib/auth"; // Mock session, needs update
import { sendDonationReceiptNotification, sendNewCampaignNotification, sendCampaignUpdateNotification, sendReminderNotification, type RecipientContactDetails } from "@/services/notificationService"; 
import { auditService } from '@/services/auditService'; // Assuming auditService is available

import type { Campaign, Donation, ImpactStory, RecurringDonationDetails, ReconciliationReport, ReconciliationStatus, Role, UserProfile, FxSettings, FxRate, PlainTextPassword, Pledge, CampaignStatus, CampaignCategory, PaymentMethod as AppPaymentMethod, RecurringFrequency as AppRecurringFrequency } from "./types"; // Keep existing types for now
import { parseISO, isFuture, isPast, format } from 'date-fns';
import { FX_BUFFER_PERCENTAGE as GLOBAL_FX_BUFFER_PERCENTAGE } from "@/lib/config";
// import { getExchangeRates } from '@/services/fxService'; // This might be handled internally by paymentService or fxService now

import type { Prisma, AccountType as PrismaAccountType, RoleType as PrismaRoleType } from '@prisma/client';


// --- Utility for Logging (Now uses auditService) ---
const logAudit = async (
  actorId: string | null, 
  actorRole: Role | PrismaRoleType, // Accept both for transition
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'INITIATED',
  entityType?: string,
  entityId?: string,
  details?: object | Prisma.JsonValue
) => {
  try {
    await auditService.log({
      userId: actorId,
      action: `ACTION_${action}`, // Prefix to distinguish from service-level audits
      status,
      entity: entityType,
      entityId,
      details: details as Prisma.JsonValue, // Cast to Prisma.JsonValue
      // actorRole is not a direct field in AuditTrail, might be part of 'details' or inferred if needed
    });
  } catch (error) {
    console.error(`[AUDIT_LOG_ACTION_ERROR] Failed to log audit for ${action}:`, error);
  }
};


// --- Zod Schemas for Action Inputs ---
const RegisterUserInputSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email("Invalid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  phoneNumber: z.string().optional(),
  accountType: z.enum(['INDIVIDUAL', 'CORPORATE', 'NON_PROFIT', 'CHURCH', 'MOSQUE', 'ORPHANAGE', 'COMMUNITY_GROUP', 'OTHER']).default('INDIVIDUAL'),
  organizationName: z.string().optional(),
  taxId: z.string().optional(),
  role: z.enum(['ADMIN', 'ORGANIZER', 'DONOR', 'ANONYMOUS', 'CORPORATE']).default('DONOR').optional(),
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
  // creatorName is derived from logged-in user
  currency: z.string().length(3, "Currency code must be 3 characters.").default("KES"),
  category: z.nativeEnum(Prisma.CampaignCategoryScalarFieldEnum).default("OTHER" as CampaignCategory),
  startDate: z.string().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "Start date must be a valid date string."
  }).optional(),
  endDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "End date must be a valid date string."
  }), // Further validation (endDate > startDate) handled in service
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
});
type UpdateCampaignActionInput = z.infer<typeof UpdateCampaignActionInputSchema>;


const RecurringDonationDetailsSchema = z.object({
  frequency: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "ANNUALLY"]),
  // nextDonationDate: z.string().optional(), // Handled by service
  // endDate: z.string().optional(), // Handled by service
  // status: z.enum(["ACTIVE", "PAUSED", "CANCELLED", "COMPLETED"]).optional(), // Handled by service
}).optional();

const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."), 
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.nativeEnum(Prisma.PaymentMethodScalarFieldEnum),
  recurringDetails: RecurringDonationDetailsSchema,
  donorId: z.string().optional(), // Kipochi User ID if logged in
  donorPhoneNumber: z.string().optional(),
  donorEmail: z.string().optional(),
});
type MakeDonationActionInput = z.infer<typeof MakeDonationActionInputSchema>;


const GenerateStorySummaryActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  title: z.string().min(3, "Story title must be at least 3 characters."),
  content: z.string().min(10, "Story content is required."),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI.").optional(), // For AI
  imageUrls: z.array(z.string().url()).optional(), // For direct image URLs
  videoUrl: z.string().url().optional(),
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

const ReconciliationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  gatewayName: z.string().min(3, "Payment gateway name is required (e.g., M-Pesa, Card)."),
  startDate: z.string().refine(val => !isNaN(Date.parse(val)), { message: "Start date must be a valid date string."}),
  endDate: z.string().refine(val => !isNaN(Date.parse(val)), { message: "End date must be a valid date string."}),
  // allCampaignsForSim is removed, reconciliation service will fetch from DB
});
type ReconciliationActionInput = z.infer<typeof ReconciliationActionInputSchema>;

const ResetPasswordInputSchema = z.object({
    token: z.string().min(1, "Reset token is required."),
    newPassword: z.string().min(8, "New password must be at least 8 characters."),
});

const FxSettingsInputSchema = z.object({
  globalBufferPercentage: z.number().min(0).max(100),
  specificBuffers: z.record(z.string(), z.number().min(0).max(100)).optional(),
});
export type FxSettingsInput = z.infer<typeof FxSettingsInputSchema>;

const FxSettingsOutputSchema = z.object({
  globalBufferPercentage: z.number(),
  specificBuffers: z.record(z.string(), z.number()).optional(),
  rates: z.array(z.object({
    pair: z.string(),
    rate: z.number(), // Prisma Decimal will be number here
    lastUpdated: z.string(), // ISO String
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
  await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'REGISTER_USER_ATTEMPT', 'INITIATED', 'User', undefined, { email: rawInput.email, accountType: rawInput.accountType });
  const validationResult = RegisterUserInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'REGISTER_USER', 'FAILURE', 'User', undefined, { reason: 'Validation failed', errors: errorDetails });
    return { success: false, error: `Invalid registration data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  try {
    // Map Zod enum to Prisma enum
    const accountTypeForDb = data.accountType as PrismaAccountType;
    const roleForDb = data.role as PrismaRoleType;


    const registrationData: UserRegistrationData = {
        name: data.name,
        email: data.email,
        password: data.password,
        phoneNumber: data.phoneNumber,
        accountType: accountTypeForDb,
        organizationName: data.organizationName,
        taxId: data.taxId,
        role: roleForDb,
    };

    const userProfile = await userService.register(registrationData);
    // No need to logAudit here, userService.register does it.
    return { success: true, user: userProfile };
  } catch (error: any) {
    // userService.register logs its own failures
    return { success: false, error: error.message || "Failed to register user." };
  }
}

export async function loginUserAction(
  rawInput: LoginUserInput
): Promise<{ success: boolean; user?: UserProfile; token?: string; error?: string }> {
  await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'LOGIN_USER_ATTEMPT', 'INITIATED', 'UserSession', undefined, { email: rawInput.email });
  const validationResult = LoginUserInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'LOGIN_USER', 'FAILURE', 'UserSession', undefined, { reason: 'Validation failed', errors: errorDetails });
    return { success: false, error: `Invalid login data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  try {
    const loginResult = await userService.login(data);
    if (loginResult) {
      // Set up mock session (to be replaced with real session management)
      await setMockSession(loginResult.user, loginResult.token);
      // userService.login logs its own success/failure
      return { success: true, user: loginResult.user, token: loginResult.token };
    } else {
      // userService.login would have logged the specific reason for failure (e.g. user not found, invalid password)
      return { success: false, error: "Invalid email or password." };
    }
  } catch (error: any) {
    // userService.login logs its own failures for internal errors
    return { success: false, error: error.message || "Failed to login." };
  }
}

export async function logoutUserAction(): Promise<void> {
  const { user, role } = await getCurrentUserWithRole(); // Uses mock session for now
  await logAudit(user?.id || null, role as PrismaRoleType, 'LOGOUT_USER', 'INITIATED', 'UserSession', user?.id);
  await clearMockSession(); // Clears mock session
  await logAudit(user?.id || null, role as PrismaRoleType, 'LOGOUT_USER', 'SUCCESS', 'UserSession', user?.id);
}

export async function requestPasswordResetAction(
    email: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'REQUEST_PASSWORD_RESET_ATTEMPT', 'INITIATED', 'PasswordReset', undefined, { email });
    if (!email || !z.string().email().safeParse(email).success) {
        await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'REQUEST_PASSWORD_RESET', 'FAILURE', 'PasswordReset', undefined, { reason: 'Invalid email format' });
        return { success: false, error: "Please provide a valid email address." };
    }
    try {
        const success = await userService.requestPasswordReset(email);
        // userService.requestPasswordReset logs its own audit
        if (success) {
            return { success: true, message: "If an account with this email exists, a password reset link has been sent." };
        } else {
             // For security, usually return a generic success message even if user not found
            return { success: true, message: "If an account with this email exists, a password reset link has been sent." };
        }
    } catch (error: any) {
        // userService.requestPasswordReset logs its own audit for failures
        return { success: false, error: "An error occurred. Please try again." };
    }
}

export async function resetPasswordAction(
    rawInput: { token: string; newPassword: PlainTextPassword }
): Promise<{ success: boolean; message?: string; error?: string }> {
    await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'RESET_PASSWORD_ATTEMPT', 'INITIATED', 'PasswordReset');
    const validationResult = ResetPasswordInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        const errorDetails = validationResult.error.flatten().fieldErrors;
        await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'RESET_PASSWORD', 'FAILURE', 'PasswordReset', undefined, { reason: 'Validation failed', errors: errorDetails });
        return { success: false, error: `Invalid input. Errors: ${JSON.stringify(errorDetails)}` };
    }
    const { token, newPassword } = validationResult.data;

    try {
        const success = await userService.resetPassword(token, newPassword);
        // userService.resetPassword logs its own audit
        if (success) {
            return { success: true, message: "Your password has been reset successfully." };
        } else {
            return { success: false, error: "Invalid or expired reset token." };
        }
    } catch (error: any) {
        // userService.resetPassword logs its own audit for failures
        return { success: false, error: "An error occurred while resetting your password." };
    }
}


// --- Campaign Actions ---
export async function createCampaignAction(
  rawInput: CreateCampaignActionInput
): Promise<Campaign> { // Consider returning UserProfile's Campaign type
  const { user, role } = await getCurrentUserWithRole();
  await logAudit(user?.id || null, role as PrismaRoleType, 'CREATE_CAMPAIGN_ATTEMPT', 'INITIATED', 'Campaign', undefined, { name: rawInput.name });

  if (!user || (role !== 'ADMIN' && role !== 'ORGANIZER' && role !== 'CORPORATE')) {
    await logAudit(user?.id || null, role as PrismaRoleType, 'CREATE_CAMPAIGN', 'FAILURE', 'Campaign', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: You do not have permission to create campaigns.");
  }

  const validationResult = CreateCampaignActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(user.id, role as PrismaRoleType, 'CREATE_CAMPAIGN', 'FAILURE', 'Campaign', undefined, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid campaign data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const data = validationResult.data;

  try {
    // Map Zod enums to Prisma enums if necessary, Prisma client usually handles string values for enums fine
    const campaignDataForService = { 
        ...data,
        goalAmount: new Prisma.Decimal(data.goalAmount),
        currency: data.currency,
        category: data.category as CampaignCategory, // Prisma should accept string
        startDate: data.startDate ? new Date(data.startDate) : new Date(), 
        endDate: data.endDate ? new Date(data.endDate) : undefined,
        coverImage: data.coverImage || `https://picsum.photos/seed/${data.name.replace(/\s+/g, '-')}/600/400`, 
        fxBufferPercentage: data.fxBufferPercentage ? new Prisma.Decimal(data.fxBufferPercentage / 100) : undefined,
    };
    // campaignService.create should now take Prisma-compatible types
    const newCampaign = await campaignService.create(campaignDataForService, user.id);
    
    // campaignService.create logs its own audit trail
    await sendNewCampaignNotification(newCampaign); // This needs to accept Prisma Campaign type or mapped type
    
    // Map Prisma Campaign to app's Campaign type if different for return
    return newCampaign;

  } catch (error: any) {
    await logAudit(user.id, role as PrismaRoleType, 'CREATE_CAMPAIGN', 'FAILURE', 'Campaign', undefined, { reason: 'Server error', error: error.message, stack: error.stack });
    throw new Error(error.message || "Server error: Failed to create campaign. Please try again.");
  }
}

// updateCampaignAction, deleteCampaignAction will need similar refactoring to use campaignService
// and ensure data types match Prisma expectations.

export async function updateCampaignAction(
  rawInput: UpdateCampaignActionInput
): Promise<{ success: boolean; campaign?: Campaign; error?: string }> { // Consider Prisma Campaign type
    const { user, role } = await getCurrentUserWithRole();
    await logAudit(user?.id || null, role as PrismaRoleType, 'UPDATE_CAMPAIGN_ATTEMPT', 'INITIATED', 'Campaign', rawInput.id);

    if (!user) {
        await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'UPDATE_CAMPAIGN', 'FAILURE', 'Campaign', rawInput.id, { reason: 'Unauthorized - Not logged in' });
        return { success: false, error: "Unauthorized: You must be logged in to update campaigns." };
    }
    
    const validationResult = UpdateCampaignActionInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        const errorDetails = validationResult.error.flatten().fieldErrors;
        await logAudit(user.id, role as PrismaRoleType, 'UPDATE_CAMPAIGN', 'FAILURE', 'Campaign', rawInput.id, { reason: 'Validation failed', errors: errorDetails });
        return { success: false, error: `Invalid campaign data. Errors: ${JSON.stringify(errorDetails)}` };
    }
    const { id: campaignId, ...updateData } = validationResult.data;
    
    const updateDataForService: Partial<Parameters<typeof campaignService.update>[1]> = { // Infer type
        ...updateData,
        goalAmount: updateData.goalAmount ? new Prisma.Decimal(updateData.goalAmount) : undefined,
        startDate: updateData.startDate ? new Date(updateData.startDate) : undefined,
        endDate: updateData.endDate ? new Date(updateData.endDate) : undefined,
        fxBufferPercentage: updateData.fxBufferPercentage ? new Prisma.Decimal(updateData.fxBufferPercentage / 100) : undefined,
        category: updateData.category as CampaignCategory,
    };

    try {
        // updateCampaignService needs currentUserId and role for permission checks
        const updatedCampaign = await campaignService.update(campaignId, updateDataForService, user.id, role as PrismaRoleType);
        if (!updatedCampaign) {
            return { success: false, error: "Campaign not found or update failed." };
        }
        // campaignService.update logs its own audit
        return { success: true, campaign: updatedCampaign };
    } catch (error: any) {
        await logAudit(user.id, role as PrismaRoleType, 'UPDATE_CAMPAIGN', 'FAILURE', 'Campaign', campaignId, { reason: 'Server error', error: error.message, stack: error.stack });
        return { success: false, error: error.message || "Failed to update campaign." };
    }
}

export async function deleteCampaignAction(
  campaignId: string
): Promise<{ success: boolean; error?: string }> {
    const { user, role } = await getCurrentUserWithRole();
    await logAudit(user?.id || null, role as PrismaRoleType, 'DELETE_CAMPAIGN_ATTEMPT', 'INITIATED', 'Campaign', campaignId);

    if (!user) {
        await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'DELETE_CAMPAIGN', 'FAILURE', 'Campaign', campaignId, { reason: 'Unauthorized - Not logged in' });
        return { success: false, error: "Unauthorized: You must be logged in." };
    }
     if (role !== 'ADMIN' && role !== 'ORGANIZER' && role !== 'CORPORATE') { 
        await logAudit(user.id, role as PrismaRoleType, 'DELETE_CAMPAIGN', 'FAILURE', 'Campaign', campaignId, { reason: 'Unauthorized - Insufficient role' });
        return { success: false, error: "Unauthorized: Insufficient permissions." };
    }

    try {
        const success = await campaignService.delete(campaignId, user.id, role as PrismaRoleType);
        // campaignService.delete logs its own audit
        if (success) {
            return { success: true };
        } else {
            return { success: false, error: "Campaign not found or delete failed." };
        }
    } catch (error: any) {
        await logAudit(user.id, role as PrismaRoleType, 'DELETE_CAMPAIGN', 'FAILURE', 'Campaign', campaignId, { reason: 'Server error', error: error.message, stack: error.stack });
        return { success: false, error: error.message || "Failed to delete campaign." };
    }
}


// --- Donation Actions ---
export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<Donation> { // This should return Prisma Donation or mapped type
  const { user: currentUser, role } = await getCurrentUserWithRole();
  await logAudit(currentUser?.id || rawInput.donorId || null, role as PrismaRoleType, 'MAKE_DONATION_ACTION_CALL_API', 'INITIATED', 'DonationAPICall', undefined, { campaignId: rawInput.campaignId, amount: rawInput.amount });

  const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(currentUser?.id || rawInput.donorId || null, role as PrismaRoleType, 'MAKE_DONATION_ACTION_CALL_API', 'FAILURE', 'DonationAPICall', undefined, { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid donation data for API call. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:9002';
    // The /api/payments/initiate route will use Prisma services internally
    const response = await fetch(`${appUrl}/api/payments/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', },
      body: JSON.stringify({
        ...input,
        amount: new Prisma.Decimal(input.amount), // Ensure Decimal for API
        paymentMethod: input.paymentMethod as AppPaymentMethod, // Map if needed
        recurringDetails: input.recurringDetails ? {
            ...input.recurringDetails,
            frequency: input.recurringDetails.frequency as AppRecurringFrequency,
        } : undefined,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.donation) {
      await logAudit(currentUser?.id || rawInput.donorId || null, role as PrismaRoleType, 'MAKE_DONATION_ACTION_CALL_API', 'FAILURE', 'DonationAPICall', result.donation?.transactionId, { campaignId: input.campaignId, reason: 'API call failed or no donation object returned', error: result.error, details: result.details });
      throw new Error(result.error || `Failed to initiate payment via API. Status: ${response.status}`);
    }
    
    const savedDonation = result.donation as Donation; // Assuming API returns app's Donation type
    await logAudit(currentUser?.id || rawInput.donorId || null, role as PrismaRoleType, 'MAKE_DONATION_ACTION_CALL_API', 'SUCCESS', 'DonationAPICall', savedDonation.transactionId, { campaignId: input.campaignId, amount: input.amount });

    const campaign = await campaignService.getById(savedDonation.campaignId);
    if (!campaign) {
        console.warn(`[MAKE_DONATION_ACTION_WARN] Campaign ${savedDonation.campaignId} not found after successful donation ${savedDonation.id}.`);
    }
    
    // Pledge fulfillment logic might need adjustment based on Prisma pledge structure
    // This logic should ideally be in a service layer (e.g. triggered by an event)

    return savedDonation;

  } catch (error: any) {
    await logAudit(currentUser?.id || rawInput.donorId || null, role as PrismaRoleType, 'MAKE_DONATION_ACTION_CALL_API', 'FAILURE', 'DonationAPICall', undefined, { campaignId: input.campaignId, reason: 'Fetch error or unexpected API response', error: error.message, stack: error.stack });
    throw new Error(`Failed to process donation: ${error.message || 'An unexpected error occurred.'}`);
  }
}


// --- Impact Story Actions ---
interface GenerateStorySummaryOutput { // Keep this as is if AI flow returns this structure
  title: string;
  summary?: string;
  mediaDataUri?: string;
  imageUrls?: string[];
  videoUrl?: string;
  content: string;
}

export async function generateStorySummaryAction(
  input: GenerateStorySummaryActionInput
): Promise<GenerateStorySummaryOutput> { // ImpactStory type from Prisma might be better
  const { user, role } = await getCurrentUserWithRole();
  await logAudit(user?.id || null, role as PrismaRoleType, 'GENERATE_STORY_SUMMARY_ATTEMPT', 'INITIATED', 'ImpactStory', undefined, { campaignId: input.campaignId, title: input.title });

  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(input);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(user?.id || null, role as PrismaRoleType, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'ImpactStory', undefined, { campaignId: input.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid story data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  
  const campaign = await campaignService.getById(input.campaignId); // Uses Prisma now
  if (!campaign) {
    await logAudit(user?.id || null, role as PrismaRoleType, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'ImpactStory', undefined, { campaignId: input.campaignId, reason: 'Campaign not found' });
    throw new Error("Campaign not found.");
  }
  // Ensure user is logged in for authorId
  if (!user) {
    await logAudit(null, 'ANONYMOUS' as PrismaRoleType, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'ImpactStory', undefined, { campaignId: input.campaignId, reason: 'User not logged in' });
    throw new Error("User must be logged in to post impact stories.");
  }
  if (role !== 'ADMIN' && campaign.organizerId !== user?.id) {
    await logAudit(user.id, role as PrismaRoleType, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'ImpactStory', undefined, { campaignId: input.campaignId, reason: 'Unauthorized to add story' });
    throw new Error("Unauthorized: You cannot add stories to this campaign.");
  }
  
  let aiSummaryContent = input.content; // Default to full content if AI summary fails
  if (input.mediaDataUri) { // Only call AI if mediaDataUri is present for summarization
    try {
      const flowInput = { mediaDataUri: input.mediaDataUri };
      const summaryOutputFromAI = await generateImpactStorySummary(flowInput); // This is an AI call
      if (summaryOutputFromAI.summary) {
        aiSummaryContent = summaryOutputFromAI.summary;
      }
    } catch (aiError: any) {
      console.error("[GENERATE_STORY_SUMMARY_ACTION_ERROR] Error generating AI story summary:", { errorMessage: aiError.message, campaignId: input.campaignId, stack: aiError.stack });
      // Proceed with user-provided content or a default message
    }
  }

  const storyDataForService = {
    title: input.title,
    content: input.content, // Full content from user
    aiSummary: aiSummaryContent !== input.content ? aiSummaryContent : undefined, // Store AI summary if different
    imageUrls: input.imageUrls || [],
    videoUrl: input.videoUrl,
    // mediaDataUri is for processing, not typically stored long-term unless needed
    authorId: user.id, // Ensure user is not null here
  };

  // addImpactStoryToCampaignService needs to be updated for Prisma
  const savedStory = await campaignService.addImpactStory(input.campaignId, storyDataForService);
  if (!savedStory) {
    await logAudit(user.id, role as PrismaRoleType, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'ImpactStory', undefined, { campaignId: input.campaignId, reason: 'Failed to save story via service' });
    throw new Error("Failed to save impact story.");
  }
  
  // campaignService.addImpactStory logs its own audit
  
  // Notify group if applicable
  // This logic might move into an event consumer for 'ImpactStoryAdded' event
  if (campaign.isGroupOnly && campaign.whatsAppGroupId) {
      await sendCampaignUpdateNotification(
          campaign, // This needs to be Prisma Campaign or mapped
          { title: savedStory.title, summary: savedStory.aiSummary || savedStory.content, mediaDataUri: undefined /* Or pass actual media if needed */ },
          { whatsappGroupId: campaign.whatsAppGroupId }
      );
  }
  return { // Return structure based on GenerateStorySummaryOutput
      title: savedStory.title,
      summary: savedStory.aiSummary,
      mediaDataUri: undefined, // Or the original if needed by frontend
      imageUrls: savedStory.imageUrls,
      videoUrl: savedStory.videoUrl,
      content: savedStory.content,
  };
}

// --- Pledge Actions ---
export async function makePledgeAction(
  rawInput: MakePledgeActionInput
): Promise<{ success: boolean; pledge?: Pledge; error?: string }> { // Return Prisma Pledge or mapped type
  const { user: currentUser, role } = await getCurrentUserWithRole(); 
  const pledgeeUserId = currentUser?.id || rawInput.userId; 
  const pledgeeName = currentUser?.name || rawInput.userName;
  const pledgeeRole = currentUser?.role || 'DONOR'; 

  await logAudit(pledgeeUserId, pledgeeRole as PrismaRoleType, 'MAKE_PLEDGE_ATTEMPT', 'INITIATED', 'Pledge', undefined, { campaignId: rawInput.campaignId, amount: rawInput.amount });

  const validationResult = MakePledgeActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(pledgeeUserId, pledgeeRole as PrismaRoleType, 'MAKE_PLEDGE', 'FAILURE', 'Pledge', undefined, { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails });
    return { success: false, error: `Invalid pledge data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  const targetCampaign = await campaignService.getById(data.campaignId); // Uses Prisma
  if (!targetCampaign) {
    await logAudit(pledgeeUserId, pledgeeRole as PrismaRoleType, 'MAKE_PLEDGE', 'FAILURE', 'Pledge', undefined, { campaignId: data.campaignId, reason: 'Campaign not found' });
    return { success: false, error: "Campaign not found." };
  }
  if (targetCampaign.status !== 'ACTIVE') { // Prisma enum
    await logAudit(pledgeeUserId, pledgeeRole as PrismaRoleType, 'MAKE_PLEDGE', 'FAILURE', 'Pledge', undefined, { campaignId: data.campaignId, reason: `Campaign not active, status: ${targetCampaign.status}` });
    return { success: false, error: `Campaign "${targetCampaign.name}" is not currently active and cannot accept pledges.` };
  }

  try {
    // Ensure user exists for pledge or handle anonymous pledges if design allows
    const pledgeUser = await userService.getById(data.userId) || (await userService.findByPhoneNumber(data.userId)); // Or create a light user record
    if (!pledgeUser) {
        // Decide how to handle pledges from non-registered WhatsApp numbers if `data.userId` is a phone number
        // For now, let's assume `data.userId` must be a valid existing Kipochi user ID for simplicity
        await logAudit(pledgeeUserId, pledgeeRole as PrismaRoleType, 'MAKE_PLEDGE', 'FAILURE', 'Pledge', undefined, { campaignId: data.campaignId, reason: 'Pledger user not found by ID/Phone' });
        return { success: false, error: "Pledger user profile not found." };
    }


    const pledgeDataForService = {
      campaignId: data.campaignId,
      userId: pledgeUser.id, // Use the resolved Kipochi User ID
      userName: data.userName, 
      amount: new Prisma.Decimal(data.amount),
      currency: data.currency,
      // pledgeDate: new Date().toISOString(), // Prisma handles default
      status: 'PENDING' as Prisma.CampaignStatus, // Prisma enum
      expectedFulfilmentDate: data.expectedFulfilmentDate ? new Date(data.expectedFulfilmentDate) : undefined,
      notes: data.notes,
    };
    // addPledgeToCampaignService needs to be updated for Prisma
    const newPledge = await campaignService.addPledge(data.campaignId, pledgeDataForService);
    if (!newPledge) {
      await logAudit(pledgeeUserId, pledgeeRole as PrismaRoleType, 'MAKE_PLEDGE', 'FAILURE', 'Pledge', undefined, { campaignId: data.campaignId, reason: 'Failed to save pledge via service' });
      return { success: false, error: "Could not record pledge." };
    }
    // campaignService.addPledge logs its own audit
    return { success: true, pledge: newPledge };
  } catch (error: any) {
    await logAudit(pledgeeUserId, pledgeeRole as PrismaRoleType, 'MAKE_PLEDGE', 'FAILURE', 'Pledge', undefined, { campaignId: data.campaignId, reason: 'Server error', error: error.message, stack: error.stack });
    return { success: false, error: error.message || "Failed to make pledge." };
  }
}


// --- Admin/User Management Actions ---
export async function updateUserRoleAction(
  userIdToUpdate: string,
  newRole: PrismaRoleType // Use Prisma RoleType
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    const { user: adminUser, role: adminRole } = await getCurrentUserWithRole();
    await logAudit(adminUser?.id || null, adminRole as PrismaRoleType, 'UPDATE_USER_ROLE_ATTEMPT', 'INITIATED', 'UserRole', userIdToUpdate, { newRole });

    if (!adminUser || adminRole !== 'ADMIN') { // Check against Prisma RoleType
        await logAudit(adminUser?.id || null, adminRole as PrismaRoleType, 'UPDATE_USER_ROLE', 'FAILURE', 'UserRole', userIdToUpdate, { reason: 'Unauthorized - Admin only' });
        return { success: false, error: "Unauthorized: Only admins can change user roles." };
    }
    try {
        const updatedUser = await userService.updateUserRole(userIdToUpdate, newRole);
        // userService.updateUserRole logs its own audit
        if (updatedUser) {
            return { success: true, user: updatedUser };
        } else {
            return { success: false, error: "User not found or role update failed." };
        }
    } catch (error: any) {
        // userService.updateUserRole logs its own audit for failures
        return { success: false, error: error.message || "Failed to update user role." };
    }
}

// notifyWhatsAppGroupAboutStoryAction and notifyGroupCampaignCreatedAction
// would need updates to fetch Campaign data using the new campaignService.getById
// and pass Prisma Campaign type or mapped data to notificationService.

export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  const { user, role } = await getCurrentUserWithRole(); 
  await logAudit(user?.id || null, role as PrismaRoleType, 'NOTIFY_WHATSAPP_STORY_ATTEMPT_LEGACY', 'INITIATED', 'Notification', rawInput.groupId, { campaignName: rawInput.campaignName });

  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(user?.id || null, role as PrismaRoleType, 'NOTIFY_WHATSAPP_STORY_LEGACY', 'FAILURE', 'Notification', rawInput.groupId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;
  
  // Assuming campaignName can be an ID here for lookup
  const campaign = await campaignService.getById(input.campaignName); 
  if(campaign){
     await sendCampaignUpdateNotification(
         campaign, // Pass Prisma Campaign or ensure notificationService handles it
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
  await logAudit(user?.id || null, role as PrismaRoleType, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED_ATTEMPT_LEGACY', 'INITIATED', 'Notification', rawInput.groupId, { campaignName: rawInput.campaignName });

  // Assuming campaignName can be an ID here for lookup
  const campaign = await campaignService.getById(rawInput.campaignName); 
  if (campaign) {
      await sendNewCampaignNotification(campaign);  // Pass Prisma Campaign or ensure notificationService handles it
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
  await logAudit(user?.id || null, role as PrismaRoleType, 'RUN_RECONCILIATION_ATTEMPT', 'INITIATED', 'Reconciliation', rawInput.campaignId, { gateway: rawInput.gatewayName, period: `${rawInput.startDate}-${rawInput.endDate}` });

  if (!user || role !== 'ADMIN') {
    await logAudit(user?.id || null, role as PrismaRoleType, 'RUN_RECONCILIATION', 'FAILURE', 'Reconciliation', rawInput.campaignId, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: You do not have permission to run reconciliation.");
  }

  const validationResult = ReconciliationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(user.id, role as PrismaRoleType, 'RUN_RECONCILIATION', 'FAILURE', 'Reconciliation', rawInput.campaignId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid reconciliation input. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  // The reconcileTransactions service will now fetch campaigns using Prisma
  try {
    const result = await reconcileTransactions(
      input.campaignId,
      // allCampaignsForSim is removed; service fetches from DB
      input.gatewayName,
      { start: new Date(input.startDate), end: new Date(input.endDate) }
    );
    
    // Update donation statuses in DB via campaignService or a new donationService
    for (const update of result.updatedDonationStatuses) {
        await campaignService.updateDonationReconciliationStatus(
            input.campaignId, // This might be redundant if donationId is globally unique
            update.donationId,
            update.newStatus as Prisma.ReconciliationStatus, // Prisma enum
            update.gatewayTimestamp
        );
    }
    
    await logAudit(user.id, role as PrismaRoleType, 'RUN_RECONCILIATION', 'SUCCESS', 'Reconciliation', input.campaignId, /* simplified details */ { gateway: input.gatewayName, matched: result.report.matchedTransactions.length });
    return result; // Keep return structure for now

  } catch (error: any) {
    await logAudit(user.id, role as PrismaRoleType, 'RUN_RECONCILIATION', 'FAILURE', 'Reconciliation', input.campaignId, { reason: 'Server error', error: error.message, stack: error.stack });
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
    const { user: adminUser, role: adminRole } = await getCurrentUserWithRole(); // Mock session
    const performingUserId = adminUser?.id || 'system_scheduler';
    await logAudit(performingUserId, (adminUser?.role || 'SYSTEM') as PrismaRoleType, `TRIGGER_REMINDER_${reminderType.toUpperCase()}_ATTEMPT`, 'INITIATED', reminderType, relatedCampaignId);

    const recipientUser = await userService.getById(targetUserId); // Prisma User
    const campaign = await campaignService.getById(relatedCampaignId); // Prisma Campaign

    if (!recipientUser || !campaign) {
        const reason = !recipientUser ? `Recipient user ${targetUserId} not found.` : `Campaign ${relatedCampaignId} not found.`;
        await logAudit(performingUserId, (adminUser?.role || 'SYSTEM') as PrismaRoleType, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'FAILURE', reminderType, relatedCampaignId, { reason });
        return { success: false, error: `Cannot send reminder: ${reason}`};
    }

    const recipientContacts: RecipientContactDetails = {
        email: recipientUser.email,
        sms: recipientUser.phoneNumber || undefined,
        whatsapp: recipientUser.phoneNumber || targetUserId, 
    };

    let reminderDetails: any = { campaignName: campaign.name, donorName: recipientUser.name, campaignKeywordOrId: campaign.id };

    if (reminderType === 'recurring_donation_due' && relatedDonationId) {
        // Fetch recurring donation details from DB via campaignService or recurringDonationService
        const donation = campaign.donations.find(d => d.id === relatedDonationId && d.recurringDonationId); // Simplified, needs DB query
        if (donation?.recurringDonation) { // Assuming recurringDonation is populated
             reminderDetails = {
                ...reminderDetails,
                amount: donation.recurringDonation.amount.toNumber(),
                currency: donation.recurringDonation.currency,
                nextDonationDate: donation.recurringDonation.nextChargeDate.toISOString(),
            };
        } else {
             await logAudit(performingUserId, (adminUser?.role || 'SYSTEM') as PrismaRoleType, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'FAILURE', reminderType, relatedCampaignId, { reason: `Recurring donation ${relatedDonationId} details not found.` });
            return { success: false, error: "Could not find recurring donation details for reminder."};
        }
    } else if (reminderType === 'campaign_ending_soon') {
        reminderDetails.campaignEndDate = campaign.endDate?.toISOString();
    } else if (reminderType === 'pledge_due' && relatedPledgeId) {
        const pledge = campaign.pledges.find(p => p.id === relatedPledgeId); // Simplified, needs DB query
        if (pledge && pledge.status === 'PENDING') { 
            reminderDetails = {
                ...reminderDetails,
                amount: pledge.amount.toNumber(),
                currency: pledge.currency,
                pledgeDate: pledge.pledgeDate.toISOString(),
                expectedFulfilmentDate: pledge.expectedFulfilmentDate?.toISOString(),
            };
        } else {
            const reason = !pledge ? `Pledge ${relatedPledgeId} not found.` : `Pledge ${relatedPledgeId} is not pending (status: ${pledge?.status}).`;
            await logAudit(performingUserId, (adminUser?.role || 'SYSTEM') as PrismaRoleType, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'FAILURE', reminderType, relatedCampaignId, { reason });
            return { success: false, error: `Cannot send reminder: ${reason}` };
        }
    }
    
    try {
        await sendReminderNotification(reminderType, reminderDetails, recipientContacts);
        if (reminderType === 'pledge_due' && relatedPledgeId) {
            await campaignService.updatePledgeReminderSentTimestamp(relatedCampaignId, relatedPledgeId, new Date().toISOString());
        }
        await logAudit(performingUserId, (adminUser?.role || 'SYSTEM') as PrismaRoleType, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'SUCCESS', reminderType, relatedCampaignId, { recipientUserId: targetUserId });
        return { success: true };
    } catch (error: any) {
        await logAudit(performingUserId, (adminUser?.role || 'SYSTEM') as PrismaRoleType, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'FAILURE', reminderType, relatedCampaignId, { recipientUserId: targetUserId, error: error.message, stack: error.stack });
        return { success: false, error: error.message as string };
    }
}

export async function getAllUsersAction(): Promise<UserProfile[]> { // Should return UserProfile[]
  const { user, role } = await getCurrentUserWithRole();
  await logAudit(user?.id || null, role as PrismaRoleType, 'GET_ALL_USERS_ATTEMPT', 'INITIATED', 'UserManagement');

  if (!user || role !== 'ADMIN') {
    await logAudit(user?.id || null, role as PrismaRoleType, 'GET_ALL_USERS', 'FAILURE', 'UserManagement', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: Only admins can view all users.");
  }

  try {
    const {users: userProfiles } = await userService.getAll(); // userService.getAll now returns UserProfile[]
    // userService.getAll logs its own audit
    return userProfiles;
  } catch (error: any) {
    // userService.getAll logs its own audit for failures
    throw new Error("Failed to fetch users.");
  }
}

// --- FX Management Actions ---
// These FX actions might be deprecated if FX is handled by a dedicated fxService with DB storage.
// For now, adapting them to work with the new structure or marking as to-be-refactored.

// MOCK_FX_SETTINGS will be removed; fxService and DB will be source of truth.
// let MOCK_FX_SETTINGS ... no longer needed here.

export async function getFxSettingsAction(): Promise<FxSettingsOutput> {
  const { user, role } = await getCurrentUserWithRole();
  await logAudit(user?.id || null, role as PrismaRoleType, 'GET_FX_SETTINGS_ATTEMPT', 'INITIATED', 'FxSettings');

  if (!user || role !== 'ADMIN') {
    await logAudit(user?.id || null, role as PrismaRoleType, 'GET_FX_SETTINGS', 'FAILURE', 'FxSettings', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: Only admins can view FX settings.");
  }
  
  try {
    // This needs to be reimplemented to fetch from DB via a new fxConfigService or similar
    // For now, returning a placeholder structure based on Prisma schema.
    const ratesFromDb = await prisma.fXRate.findMany({ where: { validTo: null } }); // Get current rates
    
    const placeholderSettings = {
        globalBufferPercentage: GLOBAL_FX_BUFFER_PERCENTAGE * 100, // Example
        specificBuffers: {}, // Example
        rates: ratesFromDb.map(r => ({
            pair: `${r.fromCurrency}/${r.toCurrency}`,
            rate: r.rate.toNumber(),
            lastUpdated: r.updatedAt.toISOString(),
        })),
    };
    await logAudit(user.id, role as PrismaRoleType, 'GET_FX_SETTINGS', 'SUCCESS', 'FxSettings', undefined, { settings: placeholderSettings });
    return placeholderSettings;
  } catch (error: any) {
    await logAudit(user.id, role as PrismaRoleType, 'GET_FX_SETTINGS', 'FAILURE', 'FxSettings', undefined, { reason: 'Error fetching FX settings/rates', error: error.message });
    throw new Error("Failed to retrieve FX settings and rates.");
  }
}

export async function updateFxSettingsAction(
  rawInput: FxSettingsInput // This input might change based on how FX settings are stored in DB
): Promise<FxSettingsOutput> {
  const { user, role } = await getCurrentUserWithRole();
  await logAudit(user?.id || null, role as PrismaRoleType, 'UPDATE_FX_SETTINGS_ATTEMPT', 'INITIATED', 'FxSettings', undefined, { input: rawInput });

  if (!user || role !== 'ADMIN') {
    await logAudit(user?.id || null, role as PrismaRoleType, 'UPDATE_FX_SETTINGS', 'FAILURE', 'FxSettings', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: Only admins can update FX settings.");
  }

  const validationResult = FxSettingsInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    await logAudit(user.id, role as PrismaRoleType, 'UPDATE_FX_SETTINGS', 'FAILURE', 'FxSettings', undefined, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid FX settings data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const data = validationResult.data;

  // TODO: Implement logic to update global/specific FX buffers in the database
  // This might involve a dedicated FxConfiguration table or similar.
  console.warn("[TODO] Implement database update for FX settings in updateFxSettingsAction.");
  
  // For now, just log and return a conceptual updated state.
  const currentRates = await prisma.fXRate.findMany({ where: { validTo: null } });

  const updatedSettings = {
    globalBufferPercentage: data.globalBufferPercentage,
    specificBuffers: data.specificBuffers || {},
    rates: currentRates.map(r => ({
        pair: `${r.fromCurrency}/${r.toCurrency}`,
        rate: r.rate.toNumber(),
        lastUpdated: r.updatedAt.toISOString(),
    })),
  };

  await logAudit(user.id, role as PrismaRoleType, 'UPDATE_FX_SETTINGS', 'SUCCESS', 'FxSettings', undefined, { updatedSettings });
  return updatedSettings;
}
