export interface RecurringDonationDetails {
  frequency: 'weekly' | 'monthly';
  nextDonationDate?: string; // ISO date string for the next scheduled payment
  endDate?: string; // Optional: ISO date string for when recurrence should stop
  status?: 'active' | 'paused' | 'cancelled' | 'completed';
}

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
  isGroupOnly?: boolean; // True if the campaign is primarily run within a specific WhatsApp group
  whatsAppGroupId?: string; // Optional ID of the WhatsApp group
  whatsAppGroupInviteLink?: string; // Optional invite link for the WhatsApp group
  allowsRecurringDonations?: boolean; // Flag to indicate if campaign accepts recurring donations
}

export interface Donation {
  id: string;
  donorName: string;
  amount: number; // Gross amount donated
  fees?: number; // Transaction fees
  netAmount?: number; // Amount after fees (amount - fees)
  transactionId: string; // This will now be the ID from the payment gateway simulation
  paymentMethod: string; // The method used for payment (e.g., "M-Pesa", "Card")
  date: string; // ISO date string
  receiptImage?: string; // Data URI for the receipt
  currency?: string;
  paymentGatewayReference?: string; // Optional additional reference from the payment gateway
  recurringDetails?: RecurringDonationDetails; // Details if this is a recurring donation
  status?: 'succeeded' | 'pending' | 'failed' | 'refunded' | 'disputed'; // Status of the donation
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


