export interface RecurringDonationDetails {
  frequency: 'weekly' | 'monthly';
  nextDonationDate?: string; // ISO date string for the next scheduled payment
  endDate?: string; // Optional: ISO date string for when recurrence should stop
  status?: 'active' | 'paused' | 'cancelled' | 'completed';
}

export type ReconciliationStatus = 'unreconciled' | 'pending_gateway' | 'pending_internal' | 'reconciled' | 'discrepancy' | 'manual_review_needed';

export interface Donation {
  id: string;
  donorName: string;
  amount: number; // Gross amount donated by the user
  fees?: number; // Transaction fees charged by the payment gateway
  netAmount?: number; // Amount received by the campaign after fees (amount - fees)
  transactionId: string; // This will now be the ID from the payment gateway simulation
  paymentMethod: string; // The method used for payment (e.g., "M-Pesa", "Card")
  date: string; // ISO date string
  receiptImage?: string; // Data URI for the receipt
  currency?: string;
  paymentGatewayReference?: string; // Optional additional reference from the payment gateway
  recurringDetails?: RecurringDonationDetails; // Details if this is a recurring donation
  status?: 'succeeded' | 'pending' | 'failed' | 'refunded' | 'disputed'; // Status of the donation
  reconciliationStatus?: ReconciliationStatus; // Status of reconciliation with payment gateway
  gatewayTimestamp?: string; // Timestamp from the gateway, if different
}

export type CampaignStatus = 'active' | 'upcoming' | 'ended' | 'draft' | 'paused';

export interface Campaign {
  id: string;
  name: string;
  description: string;
  goalAmount: number;
  currentAmount: number; // This will represent the sum of netAmounts from successful donations
  creatorName: string;
  startDate: string; // ISO date string
  endDate?: string; // ISO date string
  donations: Donation[];
  impactStories: ImpactStory[];
  currency?: string; // e.g., KES, USD
  category?: string; // e.g., Education, Health
  coverImage?: string; // URL for a cover image
  status?: CampaignStatus; // Status of the campaign
  isGroupOnly?: boolean; // True if the campaign is primarily run within a specific WhatsApp group
  whatsAppGroupId?: string; // Optional ID of the WhatsApp group
  whatsAppGroupInviteLink?: string; // Optional invite link for the WhatsApp group
  allowsRecurringDonations?: boolean; // Flag to indicate if campaign accepts recurring donations
  sendDonationUpdatesToGroup?: boolean; // New field: Control for sending individual donation updates to group
}

export interface ImpactStory {
  id:string;
  campaignId: string;
  title: string;
  summary?: string;
  mediaUrl?: string; // URL of uploaded image/video if stored remotely
  mediaDataUri?: string; // Data URI for AI processing
  date: string; // ISO date string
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
  donorIdentifier?: string; // e.g., phone number, email, if provided by gateway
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

// User profile information
export interface UserProfile {
  id: string;
  name?: string;
  email?: string; // Sensitive PII
  phoneNumber?: string; // Sensitive PII
  avatarUrl?: string;
  // We can add preferences or roles here later
  // For example:
  // role: 'admin' | 'organizer' | 'donor';
  // notificationPreferences?: {
  //   email?: boolean;
  //   sms?: boolean;
  //   whatsapp?: boolean;
  // };
  // geograficalLocation?: string; // Based on user input or IP (with consent) - PII
}
