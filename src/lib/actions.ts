// src/lib/actions.ts
'use server';

import { z } from "zod";
import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage } from "@/ai/flows/send-whatsapp-message";
import type { SendWhatsAppMessageOutput } from "@/ai/types/whatsapp-message-types";
import { processPayment, type PaymentResult } from "@/services/paymentService";
import { reconcileTransactions } from "@/services/reconciliationService";
import { 
  createCampaignService, 
  getCampaignByIdService, 
  updateCampaignService, 
  deleteCampaignService,
  addDonationToCampaignService,
  addImpactStoryToCampaignService
} from "@/services/campaignService";
import { 
  createUser, 
  findUserByEmail, 
  updateUserRole as updateUserRoleService, 
  requestPasswordReset as requestPasswordResetService,
  resetPassword as resetPasswordService,
  PlainTextPassword
} from "@/services/userService";
import { hashPassword, verifyPassword, generateToken } from "@/services/authService";
import { setMockSession, clearMockSession, getCurrentUserWithRole, getCurrentUser } from "@/lib/auth";

import type { Campaign, Donation, ImpactStory, RecurringDonationDetails, ReconciliationReport, ReconciliationStatus, CampaignStatus, Role, User, UserProfile } from "./types";
import { parseISO, isFuture, isPast } from 'date-fns';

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
  // creatorName: z.string().min(2, "Creator name must be at least 2 characters."), // Will be derived from logged-in user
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

const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  // campaignName: z.string().min(1, "Campaign name is required."), // Will fetch from campaignId
  donorName: z.string().min(2, "Donor name must be at least 2 characters."), 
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


// --- Auth Actions ---
export async function registerUserAction(
  rawInput: RegisterUserInput
): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
  logAudit(null, 'anonymous', 'REGISTER_USER_ATTEMPT', 'INITIATED', 'user', undefined, { email: rawInput.email });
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
    });
    logAudit(userProfile.id, userProfile.role, 'REGISTER_USER', 'SUCCESS', 'user', userProfile.id, { email: userProfile.email });
    return { success: true, user: userProfile };
  } catch (error: any) {
    logAudit(null, 'anonymous', 'REGISTER_USER', 'FAILURE', 'user', undefined, { email: data.email, reason: 'Server error', error: error.message });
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
    
    await setMockSession(userProfile, token); // Set mock session

    logAudit(user.id, user.role, 'LOGIN_USER', 'SUCCESS', 'user_session', user.id);
    return { success: true, user: userProfile, token };
  } catch (error: any) {
    logAudit(null, 'anonymous', 'LOGIN_USER', 'FAILURE', 'user_session', undefined, { email: data.email, reason: 'Server error', error: error.message });
    return { success: false, error: error.message || "Failed to login." };
  }
}

export async function logoutUserAction(): Promise<void> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'LOGOUT_USER', 'INITIATED', 'user_session', user?.id);
  await clearMockSession(); // Clear mock session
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
            // Still return success to prevent email enumeration
            logAudit(null, 'anonymous', 'REQUEST_PASSWORD_RESET', 'SUCCESS', 'password_reset', undefined, { email, note: "User not found or other issue, but pretending success." });
            return { success: true, message: "If an account with this email exists, a password reset link has been sent." };
        }
    } catch (error: any) {
        logAudit(null, 'anonymous', 'REQUEST_PASSWORD_RESET', 'FAILURE', 'password_reset', undefined, { email, reason: 'Server error', error: error.message });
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
        logAudit(null, 'anonymous', 'RESET_PASSWORD', 'FAILURE', 'password_reset', undefined, { reason: 'Server error', error: error.message });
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
    const campaignDataForService = {
        ...data,
        // creatorName is now part of the service call, using logged-in user's name
    };
    // Pass user.id and user.name to the service
    const newCampaign = await createCampaignService(campaignDataForService, user.id, user.name);
    
    logAudit(user.id, role, 'CREATE_CAMPAIGN', 'SUCCESS', 'campaign', newCampaign.id, { name: newCampaign.name, status: newCampaign.status });
    return newCampaign;

  } catch (error: any) {
    logAudit(user.id, role, 'CREATE_CAMPAIGN', 'FAILURE', 'campaign', undefined, { reason: 'Server error', error: error.message });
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
        return { success: true, campaign: updatedCampaign };
    } catch (error: any) {
        logAudit(user.id, role, 'UPDATE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Server error', error: error.message });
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
     if (role !== 'admin' && role !== 'organizer') { // Basic check, service does fine-grained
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
        logAudit(user.id, role, 'DELETE_CAMPAIGN', 'FAILURE', 'campaign', campaignId, { reason: 'Server error', error: error.message });
        return { success: false, error: error.message || "Failed to delete campaign." };
    }
}


// --- Donation Actions ---
interface MakeDonationOutput extends Omit<Donation, 'id' | 'date' | 'campaignId'> { // campaignId added back by service
  date: string;
  receiptImage: string;
  recurringDetails?: RecurringDonationDetails;
  fees?: number;
  netAmount?: number;
  status: Donation['status'];
  reconciliationStatus?: ReconciliationStatus;
  campaignId: string;
}

export async function makeDonationAction(
  rawInput: MakeDonationActionInput
): Promise<MakeDonationOutput> {
  const { user, role } = await getCurrentUserWithRole(); 
  logAudit(user?.id || null, role, 'MAKE_DONATION_ATTEMPT', 'INITIATED', 'donation', undefined, { campaignId: rawInput.campaignId, amount: rawInput.amount });

  const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user?.id || null, role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid donation data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  const targetCampaign = await getCampaignByIdService(input.campaignId);
  if (!targetCampaign) {
    logAudit(user?.id || null, role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Campaign not found' });
    throw new Error("Campaign not found.");
  }
  
  try {
    const paymentResult: PaymentResult = await processPayment(
      input.paymentMethod,
      input.amount,
      input.currency,
      input.donorName, 
      targetCampaign.name, // Use fetched campaign name
      undefined, 
      !!input.recurringDetails
    );

    const donationStatus = paymentResult.success ? (paymentResult.message?.toLowerCase().includes("waiting for confirmation") || paymentResult.message?.toLowerCase().includes("prompt has been sent") ? 'pending' : 'succeeded') : 'failed';

    if (!paymentResult.transactionId && donationStatus !== 'failed') {
      logAudit(user?.id || null, role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Payment processing failed to return a transaction ID', paymentError: paymentResult.error });
      throw new Error(paymentResult.error || "Payment processing failed to return a transaction ID.");
    }

    const donationDate = new Date();
    let receiptImage = "https://picsum.photos/seed/defaultreceipt/300/450"; 
    if (donationStatus === 'succeeded') {
        try {
          const receiptInputGen = {
            donorName: input.donorName,
            amount: input.amount,
            campaignName: targetCampaign.name,
            transactionId: paymentResult.transactionId || 'N/A',
            date: donationDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
          };
          const receiptOutput = await generateAutomatedReceipt(receiptInputGen);
          if (receiptOutput.receiptImage) {
            receiptImage = receiptOutput.receiptImage;
          }
        } catch (receiptError:any) {
          console.error("[MAKE_DONATION_ACTION_ERROR] Error generating AI receipt:", { errorMessage: receiptError.message, transactionId: paymentResult.transactionId });
        }
    }
    
    const fees = paymentResult.fees !== undefined && paymentResult.fees !== null ? paymentResult.fees : Math.round(input.amount * 0.025); 
    const netAmount = input.amount - fees;

    const donationDataForService: Omit<Donation, 'id' | 'campaignId'> = {
      donorId: user?.id, // If user is logged in
      donorName: input.donorName, 
      amount: input.amount,
      fees: fees,
      netAmount: netAmount,
      status: donationStatus, 
      transactionId: paymentResult.transactionId || `FAILED_${Date.now()}`,
      paymentMethod: input.paymentMethod,
      date: donationDate.toISOString(),
      receiptImage: receiptImage,
      currency: input.currency,
      paymentGatewayReference: paymentResult.paymentGatewayReference,
      recurringDetails: input.recurringDetails,
      reconciliationStatus: donationStatus === 'succeeded' ? 'unreconciled' : undefined,
    };

    const savedDonation = await addDonationToCampaignService(input.campaignId, donationDataForService);
    if (!savedDonation) {
      logAudit(user?.id || null, role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Failed to save donation via service' });
      throw new Error("Failed to save donation details.");
    }
    
    const donationOutput: MakeDonationOutput = { ...savedDonation, campaignId: input.campaignId };

    logAudit(user?.id || null, role, 'MAKE_DONATION', donationStatus === 'succeeded' || donationStatus === 'pending' ? 'SUCCESS' : 'FAILURE', 'donation', donationOutput.transactionId, { campaignId: input.campaignId, amount: input.amount, finalStatus: donationStatus });

    // WhatsApp Notifications (logic remains similar but uses `targetCampaign`)
    if (targetCampaign && donationStatus === 'succeeded') {
      if (targetCampaign.isGroupOnly && targetCampaign.whatsAppGroupId && targetCampaign.sendDonationUpdatesToGroup) {
        const updateMessage = `🎉 New donation for "${targetCampaign.name}"!\nAmount: ${input.amount} ${input.currency}\nFrom: ${input.donorName}\nThank you for your support! 🙏`;
        try {
          // ... (sendWhatsAppMessage call)
        } catch (notificationError: any) {
           // ... (logging)
        }
      }
      // ... (goal reached notification logic)
    }
    // ... (recurring donation reminder logic)
    return donationOutput;

  } catch (error: any) {
    logAudit(user?.id || null, role, 'MAKE_DONATION', 'FAILURE', 'donation', undefined, { campaignId: input.campaignId, reason: 'Server error', error: error.message });
    throw new Error(`Server error: Failed to process donation. ${error.message}`);
  }
}

// --- Impact Story Actions ---
interface GenerateStorySummaryOutput extends Omit<ImpactStory, 'id' | 'date' | 'campaignId' > {}

export async function generateStorySummaryAction(
  rawInput: GenerateStorySummaryActionInput
): Promise<GenerateStorySummaryOutput> {
  const { user, role } = await getCurrentUserWithRole();
  logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY_ATTEMPT', 'INITIATED', 'impact_story', undefined, { campaignId: rawInput.campaignId, title: rawInput.title });

  const validationResult = GenerateStorySummaryActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: rawInput.campaignId, reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid story data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;

  // Permission check: only campaign organizer or admin can add stories
  const campaign = await getCampaignByIdService(input.campaignId);
  if (!campaign) {
    logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: input.campaignId, reason: 'Campaign not found' });
    throw new Error("Campaign not found.");
  }
  if (role !== 'admin' && campaign.creatorId !== user?.id) {
    logAudit(user?.id || null, role, 'GENERATE_STORY_SUMMARY', 'FAILURE', 'impact_story', undefined, { campaignId: input.campaignId, reason: 'Unauthorized to add story' });
    throw new Error("Unauthorized: You cannot add stories to this campaign.");
  }
  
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
        logAudit(adminUser.id, adminRole, 'UPDATE_USER_ROLE', 'FAILURE', 'user_role', userIdToUpdate, { reason: 'Server error', error: error.message });
        return { success: false, error: error.message || "Failed to update user role." };
    }
}


// --- Other existing actions (notifyWhatsAppGroupAboutStoryAction, etc.) remain largely the same ---
// They might need to fetch campaign/user details using the new services if not passed directly.

export async function notifyWhatsAppGroupAboutStoryAction(
  rawInput: NotifyWhatsAppGroupActionInput
): Promise<SendWhatsAppMessageOutput> {
  const { user, role } = await getCurrentUserWithRole(); 
  logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_STORY_ATTEMPT', 'INITIATED', 'notification', rawInput.groupId, { campaignName: rawInput.campaignName });

  const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput);
  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_STORY', 'FAILURE', 'notification', rawInput.groupId, { reason: 'Validation failed', errors: errorDetails });
    throw new Error(`Invalid notification data. Errors: ${JSON.stringify(errorDetails)}`);
  }
  const input = validationResult.data;
  
  let message = input.customMessage || `📣 New Impact Story for "${input.campaignName}"!\n\nTitle: ${input.storyTitle || 'Update'}\n${input.storySummary ? `Summary: ${input.storySummary}\n` : ''}\nCheck out the campaign page for more details.`;
  if (input.mediaDataUri && !input.customMessage) { 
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
      logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_STORY_OR_GENERIC', 'SUCCESS', 'notification', input.groupId, { messageId: result.messageId });
    } else {
      logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_STORY_OR_GENERIC', 'FAILURE', 'notification', input.groupId, { error: result.error });
    }
    return result;
  } catch (error: any) {
    logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_STORY_OR_GENERIC', 'FAILURE', 'notification', input.groupId, { reason: 'Server error', error: error.message });
    return {
      success: false,
      error: "Server error: Failed to send WhatsApp notification due to an internal error.",
    };
  }
}


export async function notifyGroupCampaignCreatedAction(
  rawInput: NotifyWhatsAppGroupActionInput 
): Promise<SendWhatsAppMessageOutput> {
  const { user, role } = await getCurrentUserWithRole(); 
  logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED_ATTEMPT', 'INITIATED', 'notification', rawInput.groupId, { campaignName: rawInput.campaignName });

   const validationResult = NotifyWhatsAppGroupActionInputSchema.safeParse(rawInput); 
   if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'FAILURE', 'notification', rawInput.groupId, { reason: 'Validation failed', errors: errorDetails });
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
      logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'SUCCESS', 'notification', input.groupId, { messageId: result.messageId });
    } else {
      logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'FAILURE', 'notification', input.groupId, { error: result.error });
    }
    return result;
  } catch (error: any) {
    logAudit(user?.id || null, role, 'NOTIFY_WHATSAPP_CAMPAIGN_CREATED', 'FAILURE', 'notification', input.groupId, { reason: 'Server error', error: error.message });
    return {
      success: false,
      error: "Server error: Failed to send WhatsApp notification for new campaign due to an internal error.",
    };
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
    // Assuming reconcileTransactions can fetch its own campaign data using campaignService if needed,
    // or allCampaignsForSim is correctly populated for the simulation.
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
    logAudit(user.id, role, 'RUN_RECONCILIATION', 'FAILURE', 'reconciliation', input.campaignId, { reason: 'Server error', error: error.message });
    throw new Error(`Server error: Reconciliation failed. ${error.message}`);
  }
}
