// src/lib/types.ts

import type { Prisma, PaymentMethod } from "@prisma/client";

export type Role = 'admin' | 'organizer' | 'donor' | 'anonymous' | 'corporate';

export interface User {
  id: string;
  email: string; // Sensitive PII
  passwordHash: string; // Never send to client
  name: string;
  role: Role;
  phoneNumber?: string; // Sensitive PII
  avatarUrl?: string;
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
  accountType?: 'individual' | 'corporate' | 'nonprofit' | 'church' | 'mosque' | 'orphanage';
}

export interface RecurringDonationDetails {
  frequency: 'weekly' | 'monthly';
  nextDonationDate?: string; // ISO date string for the next scheduled payment
  endDate?: string; // Optional: ISO date string for when recurrence should stop
  status?: 'active' | 'paused' | 'cancelled' | 'completed';
}

export type ReconciliationStatus = 'unreconciled' | 'pending_gateway' | 'pending_internal' | 'reconciled' | 'discrepancy' | 'manual_review_needed';

export interface Donation {
  id: string;
  donorId?: string; // Link to User ID if donor is registered
  donorName: string; // Name provided at donation time (could be different from registered user) - Potentially Sensitive PII depending on context
  campaignId: string;
  amount: number; // Gross amount donated by the user
  fees?: number; // Transaction fees charged by the payment gateway
  netAmount?: number; // Amount received by the campaign after fees (amount - fees)
  transactionId?: string; // This will now be the ID from the payment gateway simulation
  paymentMethod: string; // The method used for payment (e.g., "M-Pesa", "Card")
  date: string; // ISO date string
  receiptImage?: string; // Data URI for the receipt
  currency?: string;
  paymentGatewayReference?: string; // Optional additional reference from the payment gateway
  recurringDetails?: RecurringDonationDetails; // Details if this is a recurring donation
  status?: 'succeeded' | 'pending' | 'failed' | 'refunded' | 'disputed'; // Status of the donation
  reconciliationStatus?: ReconciliationStatus; // Status of reconciliation with payment gateway
  gatewayTimestamp?: string; // Timestamp from the gateway, if different
  suspiciousActivityLog?: string; // Log entry if flagged by AML/fraud checks
  fulfilledPledgeId?: string; // Optional ID of the pledge this donation fulfilled
}

export type CampaignStatus = 'active' | 'upcoming' | 'ended' | 'draft' | 'paused';

export interface Pledge {
  id: string;
  campaignId: string;
  userId: string; // Can be WhatsApp ID or Kipochi User ID if linked
  userName: string; // Name provided at time of pledge (e.g., WhatsApp profile name)
  amount: number;
  currency: string;
  pledgeDate: string; // ISO Date string
  status: 'pending' | 'fulfilled' | 'cancelled';
  reminderSentAt?: string; // ISO Date string, tracks last reminder
  expectedFulfilmentDate?: string; // Optional ISO Date string
  notes?: string;
}

export interface Campaign {
  id: string;
  name: string;
  description: string;
  goalAmount: number;
  currentAmount: number; // This will represent the sum of netAmounts from successful donations
  creatorId: string; // User ID of the organizer
  creatorName: string; // Organizer's name (denormalized for display)
  startDate: string; // ISO date string
  endDate?: string; // ISO date string
  donations: Donation[];
  impactStories: ImpactStory[];
  pledges: Pledge[]; // Added pledges array
  currency?: string; // e.g., KES, USD
  category?: string; // e.g., Education, Health
  coverImage?: string; // URL for a cover image
  status?: CampaignStatus; // Status of the campaign
  isGroupOnly?: boolean; // True if the campaign is primarily run within a specific WhatsApp group
  whatsAppGroupId?: string; // Optional ID of the WhatsApp group
  whatsAppGroupInviteLink?: string; // Optional invite link for the WhatsApp group
  allowsRecurringDonations?: boolean; // Flag to indicate if campaign accepts recurring donations
  sendDonationUpdatesToGroup?: boolean; // Control for sending individual donation updates to group
  fxBufferPercentage?: number; // Optional: Campaign-specific FX buffer (e.g., 0.05 for 5%)
  createdAt?: string; // ISO date string
  updatedAt?: string; // ISO date string
}

export interface ImpactStory {
  id:string;
  campaignId: string;
  title: string;
  summary?: string;
  mediaUrl?: string; // URL of uploaded image/video if stored remotely
  mediaDataUri?: string; // Data URI for AI processing
  date: string; // ISO date string
  postedBy?: string; // User ID of who posted it
}

// Types for Reconciliation
export interface GatewayTransaction {
  gatewayTransactionId: string; // Unique ID from the payment gateway
  kipochiTransactionId?: string; // Kipochi's internal transaction ID, if linked by gateway
  amount: number;
  currency: string;
  timestamp: string; // ISO date string from the gateway
  status: 'completed' | 'failed' | 'refunded' | 'pending_settlement';
  paymentMethod: string;
  donorIdentifier?: string; // e.g., phone number, email, if provided by gateway - Potentially PII
  fees?: number;
  netAmount?: number;
  description?: string; // Gateway's description for the transaction
}

export interface ReconciliationReport {
  reportDate: string;
  gatewayName: string;
  periodStart: string;
  periodEnd: string;
  totalGatewayTransactions: number;
  totalInternalDonationsInPeriod: number;
  matchedTransactions: Donation[];
  unmatchedGatewayTransactions: GatewayTransaction[]; // Transactions in gateway, not in Kipochi
  unmatchedInternalDonations: Donation[]; // Donations in Kipochi, not in gateway report for this period
  discrepancies: Array<{
    internalDonation: Donation;
    gatewayTransaction: GatewayTransaction;
    reason: string; // e.g., "Amount mismatch", "Status mismatch"
  }>;
  summary: {
    totalMatchedAmount: number;
    totalUnmatchedGatewayAmount: number;
    totalUnmatchedInternalAmount: number;
    totalDiscrepancyAmountInternal: number;
    totalDiscrepancyAmountGateway: number;
  };
}

// User profile information - Same as User but can be used for client-side display
export interface UserProfile extends Omit<User, 'passwordHash'> {}

// Auth related types
export interface AuthSession {
  user: UserProfile;
  token: string; // Simulated JWT
  expiresAt: string; // ISO Date string
}

// FX Management Types
export interface FxRate {
  pair: string; // e.g., "USD/KES"
  rate: number;
  lastUpdated: string; // ISO Date string
}

export interface FxSettings {
  globalBufferPercentage: number;
  specificBuffers?: Record<string, number>; // e.g., {"USD/KES": 0.03}
  rates: FxRate[]; // Mocked rates for display
}

// Type for plain text password, for clarity in function signatures
export type PlainTextPassword = string;

// Payment Service Types
export type PaymentResult = {
  success: boolean;
  transactionId: string | null;
  paymentGatewayReference: string | null;
  message: string;
  fees: number | null;
  error: string | null;
};
