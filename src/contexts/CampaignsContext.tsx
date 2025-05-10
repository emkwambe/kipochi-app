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
    donationData: Omit<Donation, 'id'>, 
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
    // [ENCRYPTION_NOTE] If sensitive fields like creatorName or donorName were encrypted in the database,
    // they would need to be decrypted after fetching and before setting them in the state here.
    // Example:
    // const decryptedCampaigns = initialData?.map(c => ({
    //   ...c,
    //   creatorName: decryptData(c.creatorName), // Assuming decryptData function exists
    //   donations: c.donations.map(d => ({ ...d, donorName: decryptData(d.donorName) }))
    // }));
    // setCampaigns(decryptedCampaigns || []);

    if (!initialData && campaigns.length === 0) {
      setIsLoading(true);
      if (initialData) {
        setCampaigns(initialData); // Use decryptedCampaigns if implementing decryption
        setIsLoading(false);
      }
    } else if (initialData && campaigns.length === 0 && initialData.length > 0) {
        setCampaigns(initialData); // Use decryptedCampaigns
        setIsLoading(false);
    } else if (!initialData) {
      setIsLoading(false); 
    }
  }, [initialData, campaigns.length]);


  const addCampaign = useCallback((campaignData: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>) => {
    // [ENCRYPTION_NOTE] campaignData received here from a server action might already contain encrypted PII.
    // Or, if PII is passed plain and encrypted in the action, this context would receive the plain version (or the action's return value).
    // If this context were to fetch directly, decryption would happen after fetch.
    const newCampaignFromAction = campaignData as Campaign; 
    setCampaigns(prev => [newCampaignFromAction, ...prev]);
    return newCampaignFromAction;
  }, []);

  const getCampaignById = useCallback((id: string) => campaigns.find(c => c.id === id), [campaigns]);

  const addDonation = useCallback((
    campaignId: string, 
    donationData: Omit<Donation, 'id'>, 
    receiptImage: string 
  ) => {
    // [ENCRYPTION_NOTE] Similar to addCampaign, donationData (especially donorName) might need decryption handling
    // if fetched directly, or is handled at the server action level.
    let newDonationEntry : Donation | undefined = undefined;
    setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        newDonationEntry = {
          id: pseudoUuidV4(), 
          ...donationData, 
          receiptImage: receiptImage, 
        };
        return {
          ...campaign,
          currentAmount: campaign.currentAmount + newDonationEntry.amount,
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
