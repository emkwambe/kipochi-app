// src/contexts/CampaignsContext.tsx
"use client";

import type { Campaign, Donation, ImpactStory } from '@/lib/types';
import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect } from 'react';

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

interface CampaignsContextType {
  campaigns: Campaign[];
  addCampaign: (campaignData: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>) => Campaign;
  getCampaignById: (id: string) => Campaign | undefined;
  addDonation: (
    campaignId: string, 
    // The donationData now includes potential fees, netAmount, and status from the server action
    donationData: Omit<Donation, 'id'> & { fees?: number; netAmount?: number; status?: Donation['status'] }, 
    receiptImage: string 
  ) => Donation | undefined;
  addImpactStory: (campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date'>) => ImpactStory | undefined;
  isLoading: boolean;
}

const CampaignsContext = createContext<CampaignsContextType | undefined>(undefined);

interface CampaignsProviderProps {
  children: ReactNode;
  initialData?: Campaign[]; 
}

export const CampaignsProvider: React.FC<CampaignsProviderProps> = ({ children, initialData }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>(initialData || []);
  const [isLoading, setIsLoading] = useState<boolean>(!initialData);

  useEffect(() => {
    if (!initialData && campaigns.length === 0) {
      setIsLoading(true);
      if (initialData) {
        setCampaigns(initialData); 
        setIsLoading(false);
      }
    } else if (initialData && campaigns.length === 0 && initialData.length > 0) {
        setCampaigns(initialData); 
        setIsLoading(false);
    } else if (!initialData) {
      setIsLoading(false); 
    }
  }, [initialData, campaigns.length]);


  const addCampaign = useCallback((campaignData: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>) => {
    const newCampaignFromAction = campaignData as Campaign; 
    setCampaigns(prev => [newCampaignFromAction, ...prev]);
    return newCampaignFromAction;
  }, []);

  const getCampaignById = useCallback((id: string) => campaigns.find(c => c.id === id), [campaigns]);

  const addDonation = useCallback((
    campaignId: string, 
    donationData: Omit<Donation, 'id'> & { fees?: number; netAmount?: number; status?: Donation['status'] }, 
    receiptImage: string 
  ) => {
    let newDonationEntry : Donation | undefined = undefined;
    setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        // Ensure netAmount is calculated if not provided (should be from action)
        const netAmount = donationData.netAmount ?? (donationData.amount - (donationData.fees || 0));
        
        newDonationEntry = {
          id: pseudoUuidV4(), 
          ...donationData,
          netAmount: netAmount, // Ensure netAmount is set
          status: donationData.status || 'succeeded', // Default to succeeded if not provided
          receiptImage: receiptImage, 
        };

        // Update campaign's currentAmount with the net amount of the donation
        // Only add to currentAmount if the donation is successful
        const updatedCurrentAmount = (newDonationEntry.status === 'succeeded')
          ? campaign.currentAmount + (newDonationEntry.netAmount || 0)
          : campaign.currentAmount;

        return {
          ...campaign,
          currentAmount: updatedCurrentAmount,
          donations: [newDonationEntry, ...campaign.donations],
        };
      }
      return campaign;
    }));
    return newDonationEntry;
  }, []);

  const addImpactStory = useCallback((campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date'>) => {
    let newStory : ImpactStory | undefined = undefined;
     setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        newStory = {
          id: pseudoUuidV4(), 
          date: new Date().toISOString(), 
          ...storyData,
          campaignId, 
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
    <CampaignsContext.Provider value={{ campaigns, addCampaign, getCampaignById, addDonation, addImpactStory, isLoading }}>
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

