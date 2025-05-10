"use client";

import type { Campaign, Donation, ImpactStory } from '@/lib/types';
import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react';

// Helper to generate pseudo-UUID (if uuid package is not available)
// In a real app, ensure `uuid` is installed or use crypto.randomUUID for modern browsers.
const pseudoUuidV4 = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for environments without crypto.randomUUID (like older Node.js for SSR if used there)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};


// Initial mock data
const initialCampaigns: Campaign[] = [
  {
    id: 'school-fees-drive-1',
    name: 'Kibera School Fees Drive',
    description: 'Help us send 50 children in Kibera to school this year. Every shilling counts towards books, uniforms, and tuition for these bright young minds. Join us in making a difference in their lives and empowering the next generation through education.',
    goalAmount: 500000,
    currentAmount: 125000,
    creatorName: 'Alice Wangari',
    startDate: new Date(2024, 5, 1).toISOString(),
    endDate: new Date(2024, 11, 31).toISOString(),
    currency: 'KES',
    category: 'Education',
    coverImage: 'https://picsum.photos/seed/kibera-school/600/400',
    isGroupOnly: false,
    donations: [
      { id: pseudoUuidV4(), donorName: 'John Doe', amount: 5000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 5, 15, 10, 30).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt1/300/450' },
      { id: pseudoUuidV4(), donorName: 'Jane Smith', amount: 10000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 5, 16, 14,0).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt2/300/450'  },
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
    creatorName: 'Dr. David Okello',
    startDate: new Date(2024, 6, 1).toISOString(),
    currency: 'KES',
    category: 'Health',
    coverImage: 'https://picsum.photos/seed/maji-moto-clinic/600/400',
    isGroupOnly: true,
    whatsAppGroupId: 'XYZ123GROUPID456',
    donations: [
       { id: pseudoUuidV4(), donorName: 'Global Charity Fund', amount: 150000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 6, 10, 9,0).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt3/300/450'  },
    ],
    impactStories: [],
  },
];

interface CampaignsContextType {
  campaigns: Campaign[];
  addCampaign: (campaignData: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>) => Campaign;
  getCampaignById: (id: string) => Campaign | undefined;
  addDonation: (campaignId: string, donationData: Omit<Donation, 'id' | 'date' | 'transactionId'>, receiptImage: string) => Donation | undefined;
  addImpactStory: (campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date'>) => ImpactStory | undefined;
}

const CampaignsContext = createContext<CampaignsContextType | undefined>(undefined);

export const CampaignsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>(initialCampaigns);

  const addCampaign = useCallback((campaignData: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>) => {
    const newCampaign: Campaign = {
      ...campaignData,
      id: campaignData.name.toLowerCase().replace(/\s+/g, '-') + '-' + pseudoUuidV4().slice(0,4), // More readable ID
      currentAmount: 0,
      donations: [],
      impactStories: [],
      startDate: new Date().toISOString(),
      currency: campaignData.currency || 'KES', // Default currency
      isGroupOnly: campaignData.isGroupOnly || false,
      whatsAppGroupId: campaignData.whatsAppGroupId || undefined,
    };
    setCampaigns(prev => [newCampaign, ...prev]);
    return newCampaign;
  }, []);

  const getCampaignById = useCallback((id: string) => campaigns.find(c => c.id === id), [campaigns]);

  const addDonation = useCallback((campaignId: string, donationData: Omit<Donation, 'id' | 'date' | 'transactionId'>, receiptImage: string) => {
    let newDonation : Donation | undefined = undefined;
    setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        newDonation = {
          ...donationData,
          id: pseudoUuidV4(),
          transactionId: pseudoUuidV4().slice(0,10).toUpperCase(),
          date: new Date().toISOString(),
          receiptImage: receiptImage,
          currency: donationData.currency || campaign.currency
        };
        return {
          ...campaign,
          currentAmount: campaign.currentAmount + newDonation.amount,
          donations: [newDonation, ...campaign.donations],
        };
      }
      return campaign;
    }));
    return newDonation;
  }, []);

  const addImpactStory = useCallback((campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date'>) => {
    let newStory : ImpactStory | undefined = undefined;
     setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        newStory = {
          ...storyData,
          campaignId,
          id: pseudoUuidV4(),
          date: new Date().toISOString(),
        };
        return {
          ...campaign,
          impactStories: [newStory, ...campaign.impactStories],
        };
      }
      return campaign;
    }));
    return newStory;
  }, []);

  return (
    <CampaignsContext.Provider value={{ campaigns, addCampaign, getCampaignById, addDonation, addImpactStory }}>
      {children}
    </CampaignsContext.Provider>
  );
};

export const useCampaignsContext = () => {
  const context = useContext(CampaignsContext);
  if (context === undefined) {
    throw new Error('useCampaignsContext must be used within a CampaignsProvider');
  }
  return context;
};
