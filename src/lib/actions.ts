// src/lib/actions.ts
'use server';

import { z } from "zod";
import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage } from "@/ai/flows/send-whatsapp-message";
import type { SendWhatsAppMessageOutput } from "@/ai/types/whatsapp-message-types";
// import { processPayment, type PaymentResult } from "@/services/paymentService"; // No longer directly called here
import { reconcileTransactions } from "@/services/reconciliationService";
import { 
  createCampaignService, 
  getCampaignByIdService, 
  updateCampaignService, 
  deleteCampaignService,
  // addDonationToCampaignService, // No longer directly called here for new donations
  addImpactStoryToCampaignService
} from "@/services/campaignService";
import { 
  createUser, 
  findUserByEmail, 
  updateUserRole as updateUserRoleService, 
  requestPasswordReset as requestPasswordResetService,
  resetPassword as resetPasswordService,
  findUserById as findUserByIdService,
  getAllUsers as getAllUsersService // Added for admin panel
} from "@/services/userService";
import { hashPassword, verifyPassword, generateToken } from "@/services/authService";
import { setMockSession, clearMockSession, getCurrentUserWithRole, getCurrentUser } from "@/lib/auth";
import { sendDonationReceiptNotification, sendNewCampaignNotification, sendCampaignUpdateNotification, sendReminderNotification, type RecipientContactDetails } from "@/services/notificationService"; 

import type { Campaign, Donation, ImpactStory, RecurringDonationDetails, ReconciliationReport, ReconciliationStatus, CampaignStatus, Role, User, UserProfile, FxSettings, FxRate, PlainTextPassword } from "./types";
import { parseISO, isFuture, isPast, format } from 'date-fns';
import { FX_BUFFER_PERCENTAGE } from "@/lib/config"; // Import FX_BUFFER_PERCENTAGE from new config file

// --- Utility for Logging ---
const logAudit = (
  actorId: string | null, // Can be null for anonymous actions initially
  actorRole: Role,
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'INITIATED',
  entityType?: string,
  entityId?: string,
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorId: actorId || 'anonymous_or_system',
    actorRole,
    action,
    status,
    entityType,
    entityId,
    details,
  };
  console.info(`[AUDIT_TRAIL_ACTION] ${JSON.stringify(logEntry)}`);
};


// --- Zod Schemas for Action Inputs ---
const RegisterUserInputSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email("Invalid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  phoneNumber: z.string().optional(),
  accountType: z.enum(['individual', 'corporate', 'nonprofit', 'church', 'mosque', 'orphanage']).default('individual'),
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
  currency: z.string().length(3, "Currency code must be 3 characters.").optional().default("KES"),
  category: z.string().min(3, "Category is required.").optional().default("General"),
  startDate: z.string().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "Start date must be a valid date string."
  }).optional(),
  endDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "End date must be a valid date string."
  }).refine(val => !val || new Date(val) > new Date(), {
    message: "End date must be in the future."
  }),
  coverImage: z.string().url("Cover image must be a valid URL.").optional().or(z.literal('')),
  isGroupOnly: z.boolean().optional().default(false),
  whatsAppGroupId: z.string().optional().or(z.literal('')),
  whatsAppGroupInviteLink: z.string().url("Must be a valid URL for WhatsApp group invite link").optional().or(z.literal('')),
  allowsRecurringDonations: z.boolean().optional().default(true),
  sendDonationUpdatesToGroup: z.boolean().optional().default(true),
});
type CreateCampaignActionInput = z.infer<typeof CreateCampaignActionInputSchema>;

const UpdateCampaignActionInputSchema = CreateCampaignActionInputSchema.partial().extend({
  id: z.string().min(1, "Campaign ID is required."),
});
type UpdateCampaignActionInput = z.infer<typeof UpdateCampaignActionInputSchema>;


const RecurringDonationDetailsSchema = z.object({
  frequency: z.enum(["weekly", "monthly"]),
  nextDonationDate: z.string().optional(), 
  endDate: z.string().optional(), 
  status: z.enum(["active", "paused", "cancelled", "completed"]).optional(),
}).optional();

// This schema is for the client-side action calling the orchestrator API
const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."), 
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.string().min(3, "Payment method is required."),
  recurringDetails: RecurringDonationDetailsSchema,
  // campaignInstanceForNotifications is no longer needed here, as API will handle it
  // Adding optional donorId if the donation is by a registered user.
  donorId: z.string().optional(), 
});
type MakeDonationActionInput = z.infer<typeof MakeDonationActionInputSchema>;


const GenerateStorySummaryActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  title: z.string().min(3, "Story title must be at least 3 characters."),
  mediaDataUri: z.string().startsWith("data:", "Media must be a valid data URI."),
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
  allCampaignsForSim: z.any().optional(), 
});
type ReconciliationActionInput = z.infer<typeof ReconciliationActionInputSchema>;

const ResetPasswordInputSchema = z.object({
    token: z.string().min(1, "Reset token is required."),
    newPassword: z.string().min(8, "New password must be at least 8 characters."),
});

const FxRateSchema = z.object({
  pair: z.string(),
  rate: z.number(),
  lastUpdated: z.string(),
});

const FxSettingsInputSchema = z.object({
  globalBufferPercentage: z.number().min(0).max(100),
  specificBuffers: z.record(z.string(), z.number().min(0).max(100)).optional(),
  // rates are typically not updated by user, but fetched from a provider
});
export type FxSettingsInput = z.infer<typeof FxSettingsInputSchema>;

const FxSettingsOutputSchema = z.object({
  globalBufferPercentage: z.number(),
  specificBuffers: z.record(z.string(), z.number()).optional(),
  rates: z.array(FxRateSchema),
});
export type FxSettingsOutput = z.infer<typeof FxSettingsOutputSchema>;


// --- Auth Actions ---
export async function registerUserAction(
  rawInput: RegisterUserInput
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
  logAudit(null, 'anonymous', 'REGISTER_USER_ATTEMPT', 'INITIATED', 'user', undefined, { email: rawInput.email, accountType: rawInput.accountType });
  const validationResult = RegisterUserInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(null, 'anonymous', 'REGISTER_USER', 'FAILURE', 'user', undefined, { reason: 'Validation failed', errors: errorDetails });
    return { success: false, error: `Invalid registration data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  try {
    const existingUser = await findUserByEmail(data.email);
    if (existingUser) {
      logAudit(null, 'anonymous', 'REGISTER_USER', 'FAILURE', 'user', undefined, { email: data.email, reason: 'Email already exists' });
      return { success: false, error: "An account with this email already exists." };
    }

    const hashedPassword = await hashPassword(data.password);
    const userProfile = await createUser({
      name: data.name,
      email: data.email,
      passwordHash: hashedPassword,
      phoneNumber: data.phoneNumber,
      accountType: data.accountType, // Pass accountType to createUser
    });
    logAudit(userProfile.id, userProfile.role, 'REGISTER_USER', 'SUCCESS', 'user', userProfile.id, { email: userProfile.email, accountType: userProfile.accountType });
    return { success: true, user: userProfile };
  } catch (error: any) {
    logAudit(null, 'anonymous', 'REGISTER_USER', 'FAILURE', 'user', undefined, { email: data.email, accountType: data.accountType, reason: 'Server error', error: error.message, stack: error.stack });
    // In a production system, this error might trigger an alert.
    return { success: false, error: error.message || "Failed to register user." };
  }
}

export async function loginUserAction(
  rawInput: LoginUserInput
): Promise<{ success: boolean; user?: UserProfile; token?: string; error?: string }> {
  logAudit(null, 'anonymous', 'LOGIN_USER_ATTEMPT', 'INITIATED', 'user_session', undefined, { email: rawInput.email });
  const validationResult = LoginUserInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(null, 'anonymous', 'LOGIN_USER', 'FAILURE', 'user_session', undefined, { reason: 'Validation failed', errors: errorDetails });
    return { success: false, error: `Invalid login data. Errors: ${JSON.stringify(errorDetails)}` };
  }
  const data = validationResult.data;

  try {
    const user = await findUserByEmail(data.email);
    if (!user) {
      logAudit(null, 'anonymous', 'LOGIN_USER', 'FAILURE', 'user_session', undefined, { email: data.email, reason: 'User not found' });
      return { success: false, error: "Invalid email or password." };
    }

    const passwordIsValid = await verifyPassword(data.password, user.passwordHash);
    if (!passwordIsValid) {
      logAudit(user.id, user.role, 'LOGIN_USER', 'FAILURE', 'user_session', user.id, { reason: 'Invalid password' });
      return { success: false, error: "Invalid email or password." };
    }

    const token = await generateToken(user.id, user.email, user.role);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...userProfile } = user;
    
    await setMockSession(userProfile, token); 

    logAudit(user.id, user.role, 'LOGIN_USER', 'SUCCESS', 'user_session', user.id, { accountType: userProfile.accountType });
    return { success: true, user: userProfile, token };
  } catch (error: any) {
    logAudit(null, 'anonymous', 'LOGIN_USER', 'FAILURE', 'user_session', undefined, { email: data.email, reason: 'Server error', error: error.message, stack: error.stack });
    // In a production system, this error might trigger an alert.
    return { success: false, error: error.message || "Failed to login." };
  }
}

export async function logoutUserAction(): Promise<void> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'LOGOUT_USER', 'INITIATED', 'user_session', user?.id);
  await clearMockSession(); 
  logAudit(user?.id || null, role, 'LOGOUT_USER', 'SUCCESS', 'user_session', user?.id);
}

export async function requestPasswordResetAction(
    email: string
): Promise<{ success: boolean; message?: string; error?: string }> {
    logAudit(null, 'anonymous', 'REQUEST_PASSWORD_RESET_ATTEMPT', 'INITIATED', 'password_reset', undefined, { email });
    if (!email || !z.string().email().safeParse(email).success) {
        logAudit(null, 'anonymous', 'REQUEST_PASSWORD_RESET', 'FAILURE', 'password_reset', undefined, { reason: 'Invalid email format' });
        return { success: false, error: "Please provide a valid email address." };
    }
    try {
        const result = await requestPasswordResetService(email);
        if (result) {
            logAudit(null, 'anonymous', 'REQUEST_PASSWORD_RESET', 'SUCCESS', 'password_reset', undefined, { email });
            return { success: true, message: "If an account with this email exists, a password reset link has been sent." };
        } else {
            logAudit(null, 'anonymous', 'REQUEST_PASSWORD_RESET', 'SUCCESS', 'password_reset', undefined, { email, note: "User not found or other issue, but pretending success." });
            return { success: true, message: "If an account with this email exists, a password reset link has been sent." };
        }
    } catch (error: any) {
        logAudit(null, 'anonymous', 'REQUEST_PASSWORD_RESET', 'FAILURE', 'password_reset', undefined, { email, reason: 'Server error', error: error.message, stack: error.stack });
        // In a production system, this error might trigger an alert.
        return { success: false, error: "An error occurred. Please try again." };
    }
}

export async function resetPasswordAction(
    rawInput: { token: string; newPassword: PlainTextPassword }
): Promise<{ success: boolean; message?: string; error?: string }> {
    logAudit(null, 'anonymous', 'RESET_PASSWORD_ATTEMPT', 'INITIATED', 'password_reset');
    const validationResult = ResetPasswordInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        const errorDetails = validationResult.error.flatten().fieldErrors;
        logAudit(null, 'anonymous', 'RESET_PASSWORD', 'FAILURE', 'password_reset', undefined, { reason: 'Validation failed', errors: errorDetails });
        return { success: false, error: `Invalid input. Errors: ${JSON.stringify(errorDetails)}` };
    }
    const { token, newPassword } = validationResult.data;

    try {
        const success = await resetPasswordService(token, newPassword);
        if (success) {
            logAudit(null, 'anonymous', 'RESET_PASSWORD', 'SUCCESS', 'password_reset');
            return { success: true, message: "Your password has been reset successfully." };
        } else {
            logAudit(null, 'anonymous', 'RESET_PASSWORD', 'FAILURE', 'password_reset', undefined, { reason: 'Invalid or expired token' });
            return { success: false, error: "Invalid or expired reset token." };
        }
    } catch (error: any) {
        logAudit(null, 'anonymous', 'RESET_PASSWORD', 'FAILURE', 'password_reset', undefined, { reason: 'Server error', error: error.message, stack: error.stack });
        // In a production system, this error might trigger an alert.
        return { success: false, error: "An error occurred while resetting your password." };
    }
}


// --- Campaign Actions ---
export async function createCampaignAction(
  rawInput: CreateCampaignActionInput
): Promise<Campaign> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'CREATE_CAMPAIGN_ATTEMPT', 'INITIATED', 'campaign', undefined, { name: rawInput.name });

  if (!user || (role !== 'admin' && role !== 'organizer')) {
    logAudit(user?.id || null, role, 'CREATE_CAMPAIGN', 'FAILURE', 'campaign', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: You do not have permission to create campaigns.");
  }

  const validationResult = CreateCampaignActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, role, 'CREATE_CAMPAIGN', 'FAILURE', 'campaign', undefined, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid campaign data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const data = validationResult.data;

  try {
    const campaignDataForService = { ...data };
    const newCampaign = await createCampaignService(campaignDataForService, user.id, user.name);
    
    logAudit(user.id, role, 'CREATE_CAMPAIGN', 'SUCCESS', 'campaign', newCampaign.id, { name: newCampaign.name, status: newCampaign.status });
    
    // Send notifications for new campaign (e.g., to WhatsApp group if configured)
    await sendNewCampaignNotification(newCampaign);

    return newCampaign;

  } catch (error: any) {
    logAudit(user.id, role, 'CREATE_CAMPAIGN', 'FAILURE', 'campaign', undefined, { reason: 'Server error', error: error.message, stack: error.stack });
    // In a production system, this error might trigger an alert.
    throw new Error(error.message || "Server error: Failed to create campaign. Please try again.");
  }
}

export async function updateCampaignAction(
  rawInput: UpdateCampaignActionInput
): Promise<{ success: boolean; campaign?: Campaign; error?: string }> {
    const { user, role } = await getCurrentUserWithRole();
    logAudit(user?.id || null, role, 'UPDATE_CAMPAIGN_ATTEMPT', 'INITIATED', 'campaign', rawInput.id);

    if (!user) {
        logAudit(null, 'anonymous', 'UPDATE_CAMPAIGN', 'FAILURE', 'campaign', rawInput.id, { reason: 'Unauthorized - Not logged in' });
        return { success: false, error: "Unauthorized: You must be logged in to update campaigns." };
    }
    
    const validationResult = UpdateCampaignActionInputSchema.safeParse(rawInput);
    if (!validationResult.success) {
        const errorDetails = validationResult.error.flatten().fieldErrors;
        logAudit(user.id, role, 'UPDATE_CAMPAIGN', 'FAILURE', 'campaign', rawInput.id, { reason: 'Validation failed', errors: errorDetails });
        return { success: false, error: `Invalid campaign data. Errors: ${JSON.stringify(errorDetails)}` };
    }
    const { id: campaignId, ...updateData } = validationResult.data;

    try {
        const updatedCampaign = await updateCampaignService(campaignId, updateData, user.id, role);
        if (!updatedCampaign) {
             logAudit(user.id, role, 'UPDATE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Campaign not found or update failed by service' });
            return { success: false, error: "Campaign not found or update failed." };
        }
        logAudit(user.id, role, 'UPDATE_CAMPAIGN', 'SUCCESS', 'campaign', updatedCampaign.id);
        // Potentially send campaign update notification if relevant fields changed
        // await sendCampaignUpdateNotification(updatedCampaign, { title: "Campaign Details Updated", summary: "Details for this campaign have been modified." }, { whatsappGroupId: updatedCampaign.whatsAppGroupId });
        return { success: true, campaign: updatedCampaign };
    } catch (error: any) {
        logAudit(user.id, role, 'UPDATE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Server error', error: error.message, stack: error.stack });
        // In a production system, this error might trigger an alert.
        return { success: false, error: error.message || "Failed to update campaign." };
    }
}

export async function deleteCampaignAction(
  campaignId: string
): Promise<{ success: boolean; error?: string }> {
    const { user, role } = await getCurrentUserWithRole();
    logAudit(user?.id || null, role, 'DELETE_CAMPAIGN_ATTEMPT', 'INITIATED', 'campaign', campaignId);

    if (!user) {
        logAudit(null, 'anonymous', 'DELETE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Unauthorized - Not logged in' });
        return { success: false, error: "Unauthorized: You must be logged in." };
    }
     if (role !== 'admin' && role !== 'organizer') { 
        logAudit(user.id, role, 'DELETE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Unauthorized - Insufficient role' });
        return { success: false, error: "Unauthorized: Insufficient permissions." };
    }

    try {
        const success = await deleteCampaignService(campaignId, user.id, role);
        if (success) {
            logAudit(user.id, role, 'DELETE_CAMPAIGN', 'SUCCESS', 'campaign', campaignId);
            return { success: true };
        } else {
            logAudit(user.id, role, 'DELETE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Campaign not found or delete failed by service' });
            return { success: false, error: "Campaign not found or delete failed." };
        }
    } catch (error: any) {
        logAudit(user.id, role, 'DELETE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Server error', error: error.message, stack: error.stack });
        // In a production system, this error might trigger an alert.
        return { success: false, error: error.message || "Failed to delete campaign." };
    }
}


// --- Donation Actions ---
export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<Donation> {
  const { user: currentUser, role } = await getCurrentUserWithRole();
  logAudit(currentUser?.id || rawInput.donorId || null, role, 'MAKE_DONATION_ACTION_CALL_API', 'INITIATED', 'donation_api_call', undefined, { campaignId: rawInput.campaignId, amount: rawInput.amount });

  const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(currentUser?.id || rawInput.donorId || null, role, 'MAKE_DONATION_ACTION_CALL_API', 'FAILURE', 'donation_api_call', undefined, { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid donation data for API call. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:9002';
    const response = await fetch(`${appUrl}/api/payments/initiate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.donation) {
      logAudit(currentUser?.id || rawInput.donorId || null, role, 'MAKE_DONATION_ACTION_CALL_API', 'FAILURE', 'donation_api_call', result.donation?.transactionId, { campaignId: input.campaignId, reason: 'API call failed or no donation object returned', error: result.error, details: result.details });
      // In a production system, this error might trigger an alert.
      throw new Error(result.error || `Failed to initiate payment via API. Status: ${response.status}`);
    }
    
    const savedDonation = result.donation as Donation;
    logAudit(currentUser?.id || rawInput.donorId || null, role, 'MAKE_DONATION_ACTION_CALL_API', 'SUCCESS', 'donation_api_call', savedDonation.transactionId, { campaignId: input.campaignId, amount: input.amount });

    const campaign = await getCampaignByIdService(savedDonation.campaignId);
    if (!campaign) {
        console.warn(`[MAKE_DONATION_ACTION_WARN] Campaign ${savedDonation.campaignId} not found after successful donation ${savedDonation.id}. Cannot send receipt.`);
    } else if (savedDonation.status === 'succeeded') { // Only send receipt for successful donations
        let donorProfile: UserProfile | null = null;
        if (savedDonation.donorId) {
            donorProfile = await findUserByIdService(savedDonation.donorId) || null;
        }
        // If donorId isn't set (e.g. anonymous web donation), user will be null.
        // The notification service will attempt to use WhatsApp number from donorId if it was a bot donation.
        await sendDonationReceiptNotification(savedDonation, campaign, donorProfile);
    }

    return savedDonation;

  } catch (error: any) {
    logAudit(currentUser?.id || rawInput.donorId || null, role, 'MAKE_DONATION_ACTION_CALL_API', 'FAILURE', 'donation_api_call', undefined, { campaignId: input.campaignId, reason: 'Fetch error or unexpected API response', error: error.message, stack: error.stack });
    // In a production system, this error might trigger an alert.
    throw new Error(`Failed to process donation: ${error.message || 'An unexpected error occurred.'}`);
  }
}


// --- Impact Story Actions ---
interface GenerateStorySummaryOutput extends Omit<ImpactStory, 'id' | 'date' | 'campaignId' > {}

export async function generateStorySummaryAction(
  input: GenerateStorySummaryActionInput
): Promise<GenerateStorySummaryOutput> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY_ATTEMPT', 'INITIATED', 'impact_story', undefined, { campaignId: input.campaignId, title: input.title });

  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(input);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: input.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid story data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  
  console.log("Server Action: Generating story summary for campaign", input.campaignId);
  
  let summary = "Impact story summary generated by AI."; // Default

  const campaign = await getCampaignByIdService(input.campaignId);
  if (!campaign) {
    logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: input.campaignId, reason: 'Campaign not found' });
    throw new Error("Campaign not found.");
  }
  if (role !== 'admin' && campaign.creatorId !== user?.id) {
    logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: input.campaignId, reason: 'Unauthorized to add story' });
    throw new Error("Unauthorized: You cannot add stories to this campaign.");
  }
  
  try {
    const flowInput = { mediaDataUri: input.mediaDataUri };
    const summaryOutput = await generateImpactStorySummary(flowInput);
    if (summaryOutput.summary) {
      summary = summaryOutput.summary;
    }
  } catch (aiError: any) {
    console.error("[GENERATE_STORY_SUMMARY_ACTION_ERROR] Error generating AI story summary:", { errorMessage: aiError.message, campaignId: input.campaignId, stack: aiError.stack });
     // In a production system, this error might trigger an alert.
  }

  const storyDataForService: Omit<ImpactStory, 'id' | 'date' | 'campaignId'> = {
    title: input.title,
    summary: summary,
    mediaDataUri: input.mediaDataUri, 
  };

  const savedStory = await addImpactStoryToCampaignService(input.campaignId, storyDataForService, user?.id);
  if (!savedStory) {
     logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: input.campaignId, reason: 'Failed to save story via service' });
    throw new Error("Failed to save impact story.");
  }
  
  const result: GenerateStorySummaryOutput = {
    title: savedStory.title,
    summary: savedStory.summary,
    mediaDataUri: savedStory.mediaDataUri, 
  };
  logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'SUCCESS', 'impact_story', savedStory.id, { campaignId: input.campaignId, title: result.title });
  
  // Send notification about the new story
  if (campaign.isGroupOnly && campaign.whatsAppGroupId) {
      await sendCampaignUpdateNotification(
          campaign,
          { title: savedStory.title, summary: savedStory.summary, mediaDataUri: savedStory.mediaDataUri },
          { whatsappGroupId: campaign.whatsAppGroupId }
      );
  }
  // TODO: Consider other notification channels for non-group campaigns (e.g., email to subscribers)

  return result;
}

// --- Admin/User Management Actions ---
export async function updateUserRoleAction(
  userIdToUpdate: string,
  newRole: Role
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    const { user: adminUser, role: adminRole } = await getCurrentUserWithRole();
    logAudit(adminUser?.id || null, adminRole, 'UPDATE_USER_ROLE_ATTEMPT', 'INITIATED', 'user_role', userIdToUpdate, { newRole });

    if (!adminUser || adminRole !== 'admin') {
        logAudit(adminUser?.id || null, adminRole, 'UPDATE_USER_ROLE', 'FAILURE', 'user_role', userIdToUpdate, { reason: 'Unauthorized - Admin only' });
        return { success: false, error: "Unauthorized: Only admins can change user roles." };
    }
    try {
        const updatedUser = await updateUserRoleService(userIdToUpdate, newRole);
        if (updatedUser) {
            logAudit(adminUser.id, adminRole, 'UPDATE_USER_ROLE', 'SUCCESS', 'user_role', userIdToUpdate, { newRole: updatedUser.role });
            return { success: true, user: updatedUser };
        } else {
            logAudit(adminUser.id, adminRole, 'UPDATE_USER_ROLE', 'FAILURE', 'user_role', userIdToUpdate, { reason: 'User not found or update failed by service' });
            return { success: false, error: "User not found or role update failed." };
        }
    } catch (error: any) {
        logAudit(adminUser.id, adminRole, 'UPDATE_USER_ROLE', 'FAILURE', 'user_role', userIdToUpdate, { reason: 'Server error', error: error.message, stack: error.stack });
        // In a production system, this error might trigger an alert.
        return { success: false, error: error.message || "Failed to update user role." };
    }
}

// Note: notifyWhatsAppGroupAboutStoryAction and notifyGroupCampaignCreatedAction might be deprecated
// in favor of more generic sendCampaignUpdateNotification and sendNewCampaignNotification from notificationService.
// Keeping them for now if they have very specific logic not covered by the generic ones.
// If they are simple wrappers, they can be removed and calls updated.

export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  const { user, role } = await getCurrentUserWithRole(); 
  logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_STORY_ATTEMPT_LEGACY', 'INITIATED', 'notification', rawInput.groupId, { campaignName: rawInput.campaignName });

  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_STORY_LEGACY', 'FAILURE', 'notification', rawInput.groupId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;
  
  // This logic is now better handled by sendCampaignUpdateNotification
  // Consider refactoring calls to this to use sendCampaignUpdateNotification directly if possible
  const campaign = await getCampaignByIdService(input.campaignName); // Assuming campaignName might be an ID here
  if(campaign){
     await sendCampaignUpdateNotification(
         campaign,
         { title: input.storyTitle || "New Update", summary: input.storySummary, mediaDataUri: input.mediaDataUri },
         { whatsappGroupId: input.groupId }
     );
     return { success: true, messageId: `sim_notif_${Date.now()}`}; // Simulate success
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
  logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED_ATTEMPT_LEGACY', 'INITIATED', 'notification', rawInput.groupId, { campaignName: rawInput.campaignName });

  const campaign = await getCampaignByIdService(rawInput.campaignName); // Assuming campaignName might be an ID
  if (campaign) {
      await sendNewCampaignNotification(campaign); // Use the new service
      return { success: true, messageId: `sim_new_camp_notif_${Date.now()}` }; // Simulate success
  } else {
      // Fallback if campaign object can't be fetched, use basic info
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
  logAudit(user?.id || null, role, 'RUN_RECONCILIATION_ATTEMPT', 'INITIATED', 'reconciliation', rawInput.campaignId, { gateway: rawInput.gatewayName, period: `${rawInput.startDate}-${rawInput.endDate}` });

  if (!user || role !== 'admin') {
    logAudit(user?.id || null, role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', rawInput.campaignId, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: You do not have permission to run reconciliation.");
  }

  const validationResult = ReconciliationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', rawInput.campaignId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid reconciliation input. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  if (!input.allCampaignsForSim) {
      logAudit(user.id, role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', rawInput.campaignId, { reason: 'Missing campaign data for simulation' });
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
    logAudit(user.id, role, 'RUN_RECONCILIATION', 'SUCCESS', 'reconciliation', input.campaignId, auditDetails);
    return {report, updatedDonationStatuses};

  } catch (error: any) {
    logAudit(user.id, role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', input.campaignId, { reason: 'Server error', error: error.message, stack: error.stack });
    // In a production system, this error might trigger an alert.
    throw new Error(`Server error: Reconciliation failed. ${error.message}`);
  }
}

// Action to trigger specific reminders (called by a scheduler perhaps, or manually for testing)
export async function triggerReminderAction(
    reminderType: 'recurring_donation_due' | 'campaign_ending_soon',
    targetUserId: string, // ID of the user to remind
    relatedCampaignId: string,
    relatedDonationId?: string // For recurring donation reminders
): Promise<{success: boolean, error?: string}> {
    const { user: adminUser, role: adminRole } = await getCurrentUserWithRole();
    logAudit(adminUser?.id || 'system_scheduler', adminRole, `TRIGGER_REMINDER_${reminderType.toUpperCase()}_ATTEMPT`, 'INITIATED', reminderType, relatedCampaignId);

    const recipientUser = await findUserByIdService(targetUserId);
    const campaign = await getCampaignByIdService(relatedCampaignId);

    if (!recipientUser || !campaign) {
        const reason = !recipientUser ? `Recipient user ${targetUserId} not found.` : `Campaign ${relatedCampaignId} not found.`;
        logAudit(adminUser?.id || 'system_scheduler', adminRole, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'FAILURE', reminderType, relatedCampaignId, { reason });
        return { success: false, error: `Cannot send reminder: ${reason}`};
    }

    const recipientContacts: RecipientContactDetails = {
        email: recipientUser.email,
        sms: recipientUser.phoneNumber,
        whatsapp: recipientUser.phoneNumber, // Assuming same for now
    };

    let reminderDetails: any = { campaignName: campaign.name, donorName: recipientUser.name };

    if (reminderType === 'recurring_donation_due' && relatedDonationId) {
        const donation = campaign.donations.find(d => d.id === relatedDonationId);
        if (donation && donation.recurringDetails) {
            reminderDetails = {
                ...reminderDetails,
                amount: donation.amount,
                currency: donation.currency || campaign.currency,
                nextDonationDate: donation.recurringDetails.nextDonationDate,
            };
        } else {
            logAudit(adminUser?.id || 'system_scheduler', adminRole, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'FAILURE', reminderType, relatedCampaignId, { reason: `Donation ${relatedDonationId} or its recurring details not found.` });
            return { success: false, error: "Could not find recurring donation details for reminder."};
        }
    } else if (reminderType === 'campaign_ending_soon') {
        reminderDetails.campaignEndDate = campaign.endDate;
    }
    
    try {
        await sendReminderNotification(reminderType, reminderDetails, recipientContacts);
        logAudit(adminUser?.id || 'system_scheduler', adminRole, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'SUCCESS', reminderType, relatedCampaignId, { recipientUserId: targetUserId });
        return { success: true };
    } catch (error: any) {
        logAudit(adminUser?.id || 'system_scheduler', adminRole, `TRIGGER_REMINDER_${reminderType.toUpperCase()}`, 'FAILURE', reminderType, relatedCampaignId, { recipientUserId: targetUserId, error: error.message, stack: error.stack });
        // In a production system, this error might trigger an alert.
        return { success: false, error: error.message };
    }
}

// Action to fetch all users (for admin panel)
export async function getAllUsersAction(): Promise<UserProfile[]> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'GET_ALL_USERS_ATTEMPT', 'INITIATED', 'user_management');

  if (!user || role !== 'admin') {
    logAudit(user?.id || null, role, 'GET_ALL_USERS', 'FAILURE', 'user_management', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: Only admins can view all users.");
  }

  try {
    const users = await getAllUsersService();
    logAudit(user.id, role, 'GET_ALL_USERS', 'SUCCESS', 'user_management', undefined, { count: users.length });
    return users;
  } catch (error: any) {
    logAudit(user.id, role, 'GET_ALL_USERS', 'FAILURE', 'user_management', undefined, { reason: 'Server error', error: error.message, stack: error.stack });
    // In a production system, this error might trigger an alert.
    throw new Error("Failed to fetch users.");
  }
}

// --- FX Management Actions ---
// Store FX settings in memory for simulation
let MOCK_FX_SETTINGS: FxSettings = {
  globalBufferPercentage: FX_BUFFER_PERCENTAGE * 100, // Store as percentage
  specificBuffers: {
    "USD/KES": 3.0, // 3% buffer specifically for USD to KES
  },
  rates: [ // These would be fetched from an external API in a real app
    { pair: "USD/KES", rate: 130.50, lastUpdated: new Date().toISOString() },
    { pair: "EUR/KES", rate: 140.20, lastUpdated: new Date().toISOString() },
    { pair: "GBP/KES", rate: 155.75, lastUpdated: new Date().toISOString() },
  ],
};


export async function getFxSettingsAction(): Promise<FxSettingsOutput> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'GET_FX_SETTINGS_ATTEMPT', 'INITIATED', 'fx_settings');

  if (!user || role !== 'admin') {
    logAudit(user?.id || null, role, 'GET_FX_SETTINGS', 'FAILURE', 'fx_settings', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: Only admins can view FX settings.");
  }
  // Simulate fetching FX rates - in a real app, this would call an FX API
  MOCK_FX_SETTINGS.rates = MOCK_FX_SETTINGS.rates.map(r => ({...r, rate: r.rate * (1 + (Math.random() -0.5) * 0.02 ), lastUpdated: new Date().toISOString() })); // Simulate slight fluctuations

  logAudit(user.id, role, 'GET_FX_SETTINGS', 'SUCCESS', 'fx_settings', undefined, { settings: MOCK_FX_SETTINGS });
  return MOCK_FX_SETTINGS;
}

export async function updateFxSettingsAction(
  rawInput: FxSettingsInput
): Promise<FxSettingsOutput> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'UPDATE_FX_SETTINGS_ATTEMPT', 'INITIATED', 'fx_settings', undefined, { input: rawInput });

  if (!user || role !== 'admin') {
    logAudit(user?.id || null, role, 'UPDATE_FX_SETTINGS', 'FAILURE', 'fx_settings', undefined, { reason: 'Unauthorized' });
    throw new Error("Unauthorized: Only admins can update FX settings.");
  }

  const validationResult = FxSettingsInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, role, 'UPDATE_FX_SETTINGS', 'FAILURE', 'fx_settings', undefined, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid FX settings data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const data = validationResult.data;

  // Update mock settings
  MOCK_FX_SETTINGS.globalBufferPercentage = data.globalBufferPercentage;
  if (data.specificBuffers) {
    MOCK_FX_SETTINGS.specificBuffers = { ...MOCK_FX_SETTINGS.specificBuffers, ...data.specificBuffers };
  }
  // Note: Rates are not updated by this action, only buffers.

  logAudit(user.id, role, 'UPDATE_FX_SETTINGS', 'SUCCESS', 'fx_settings', undefined, { updatedSettings: MOCK_FX_SETTINGS });
  return MOCK_FX_SETTINGS;
}
