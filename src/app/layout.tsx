
import React from 'react'; // Added this line
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { SidebarProvider } from "@/components/ui/sidebar";
import { CampaignsProvider } from '@/contexts/CampaignsContext';
import type { Campaign, CampaignStatus, UserProfile } from '@/lib/types'; // Import UserProfile
import { getCurrentUser } from '@/lib/auth'; // Import getCurrentUser

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Kipochi - Fundraising Platform',
  description: 'WhatsApp-integrated fundraising and payments for East Africa.',
};

// Simulate fetching initial campaign data (replace with actual DB call in a real app)
async function getInitialCampaignsData(): Promise<Campaign[]> {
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

  const campaigns: Omit<Campaign, 'status'>[] = [
    {
      id: 'school-fees-drive-1',
      name: 'Kibera School Fees Drive',
      description: 'Help us send 50 children in Kibera to school this year. Every shilling counts towards books, uniforms, and tuition for these bright young minds. Join us in making a difference in their lives and empowering the next generation through education.',
      goalAmount: 500000,
      currentAmount: 125000,
      creatorId: 'user-mchanga-admin', // Added for organizer dashboard
      creatorName: 'Alice Wangari',
      startDate: new Date(2024, 5, 1).toISOString(), // June 1, 2024
      endDate: new Date(2024, 11, 31).toISOString(), // Dec 31, 2024
      currency: 'KES',
      category: 'Education',
      coverImage: 'https://picsum.photos/seed/kibera-school/600/400',
      isGroupOnly: false,
      allowsRecurringDonations: true,
      sendDonationUpdatesToGroup: false,
      donations: [
        { id: pseudoUuidV4(), donorName: 'John Doe', amount: 5000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 5, 15, 10, 30).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt1/300/450', paymentMethod: 'M-Pesa', status: 'succeeded', netAmount: 4900, fees: 100 },
        { 
          id: pseudoUuidV4(), 
          donorName: 'Jane Smith', 
          amount: 10000, 
          transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), 
          date: new Date(2024, 5, 16, 14,0).toISOString(), 
          currency: 'KES', 
          receiptImage: 'https://picsum.photos/seed/receipt2/300/450',
          paymentMethod: 'Card',
          status: 'succeeded',
          netAmount: 9700, fees: 300,
          recurringDetails: {
            frequency: 'monthly',
            status: 'active',
            nextDonationDate: new Date(2024, 6, 16).toISOString(),
          }
        },
      ],
      impactStories: [
        {id: pseudoUuidV4(), campaignId: 'school-fees-drive-1', title: "Mary's New Books!", summary: "Thanks to your generous donations, little Mary received her new school books and uniform today! She's excited to start the new term.", date: new Date(2024, 5, 20).toISOString(), mediaDataUri: 'https://picsum.photos/seed/story_mary/400/300', mediaUrl: 'https://picsum.photos/seed/story_mary/400/300' }
      ],
    },
    {
      id: 'community-health-clinic-2',
      name: 'Maji Moto Health Clinic Equipment',
      description: 'Our community clinic in Maji Moto needs vital medical equipment to provide better healthcare. We are fundraising for a new ultrasound machine and basic diagnostic tools. Your support can save lives.',
      goalAmount: 1200000,
      currentAmount: 450000,
      creatorId: 'another-organizer-id', // Added for organizer dashboard
      creatorName: 'Dr. David Okello',
      startDate: new Date(2024, 6, 1).toISOString(), // July 1, 2024
      currency: 'KES',
      category: 'Health',
      coverImage: 'https://picsum.photos/seed/maji-moto-clinic/600/400',
      isGroupOnly: true,
      whatsAppGroupId: 'XYZ123GROUPID456',
      allowsRecurringDonations: false,
      sendDonationUpdatesToGroup: true,
      donations: [
         { id: pseudoUuidV4(), donorName: 'Global Charity Fund', amount: 150000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 6, 10, 9,0).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt3/300/450', paymentMethod: 'WorldRemit', status: 'succeeded', netAmount: 145000, fees: 5000  },
      ],
      impactStories: [],
    },
    {
      id: 'future-event-3',
      name: 'Future Tech Workshop 2025',
      description: 'Planning a workshop to teach coding skills to youth.',
      goalAmount: 200000,
      currentAmount: 0,
      creatorId: 'user-mchanga-admin',
      creatorName: 'Tech Innovators Kenya',
      startDate: new Date(2025, 0, 15).toISOString(), // Jan 15, 2025
      endDate: new Date(2025, 2, 15).toISOString(), // Mar 15, 2025
      currency: 'KES',
      category: 'Technology',
      coverImage: 'https://picsum.photos/seed/future-tech/600/400',
      isGroupOnly: false,
      allowsRecurringDonations: true,
      sendDonationUpdatesToGroup: false,
      donations: [],
      impactStories: [],
    },
    {
      id: 'ended-campaign-4',
      name: 'Past Disaster Relief Fund',
      description: 'Emergency fund for flood victims in early 2024.',
      goalAmount: 300000,
      currentAmount: 350000, // Exceeded goal
      creatorId: 'another-organizer-id',
      creatorName: 'Community Response Team',
      startDate: new Date(2024, 0, 1).toISOString(), // Jan 1, 2024
      endDate: new Date(2024, 2, 28).toISOString(), // Mar 28, 2024 (Past)
      currency: 'KES',
      category: 'Emergency',
      coverImage: 'https://picsum.photos/seed/past-relief/600/400',
      isGroupOnly: true,
      whatsAppGroupId: 'PASTRELIEFGRP123',
      allowsRecurringDonations: false,
      sendDonationUpdatesToGroup: true,
      donations: [
        { id: pseudoUuidV4(), donorName: 'Anonymous Donor', amount: 200000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 1, 10).toISOString(), currency: 'KES', paymentMethod: 'Bank Transfer', status: 'succeeded', netAmount: 200000, fees: 0 },
      ],
      impactStories: [
        { id: pseudoUuidV4(), campaignId: 'ended-campaign-4', title: "Families Receive Aid", summary: "Emergency supplies distributed to 100 families.", date: new Date(2024, 2, 1).toISOString(), mediaDataUri: 'https://picsum.photos/seed/relief-story/400/300' }
      ],
    },
  ];

  const now = new Date();
  return campaigns.map(campaign => {
    let status: CampaignStatus = 'active';
    const startDate = new Date(campaign.startDate);
    const endDate = campaign.endDate ? new Date(campaign.endDate) : null;

    if (endDate && endDate < now) {
      status = 'ended';
    } else if (startDate > now) {
      status = 'upcoming';
    }
    // Could add 'draft' or 'paused' logic here if those become actual states managed by users
    return { ...campaign, status };
  });
}


export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialCampaignsData = await getInitialCampaignsData();
  const currentUser = await getCurrentUser(); // Fetch current user

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <CampaignsProvider initialData={initialCampaignsData}>
          <SidebarProvider defaultOpen={true}>
            {/* Pass currentUser to a client component wrapper if AppLayout itself needs to be client */}
            {React.cloneElement(children as React.ReactElement, { currentUser })}
          </SidebarProvider>
        </CampaignsProvider>
        <Toaster />
      </body>
    </html>
  );
}
