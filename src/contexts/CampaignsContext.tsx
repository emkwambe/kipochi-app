"use client";

import type { Campaign, Donation, ImpactStory } from '@/lib/types';
import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect } from 'react';

// Helper to generate pseudo-UUID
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

// NOTE: The initial mock data previously here has been moved to RootLayout for simulated server-side fetching.
// This context now expects initial data to be passed via props.

interface CampaignsContextType {
  campaigns: Campaign[];
  addCampaign: (campaignData: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>) => Campaign;
  getCampaignById: (id: string) => Campaign | undefined;
  addDonation: (campaignId: string, donationData: Omit<Donation, 'id' | 'date' | 'transactionId'>, receiptImage: string) => Donation | undefined;
  addImpactStory: (campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date'>) => ImpactStory | undefined;
  isLoading: boolean;
}

const CampaignsContext = createContext<CampaignsContextType | undefined>(undefined);

interface CampaignsProviderProps {
  children: ReactNode;
  initialData?: Campaign[]; // Optional initial data, can be fetched server-side
}

export const CampaignsProvider: React.FC<CampaignsProviderProps> = ({ children, initialData }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>(initialData || []);
  const [isLoading, setIsLoading] = useState<boolean>(!initialData);

  // If initialData is not provided, this effect simulates fetching it.
  // In a real app with client-side only fetching, this is where you'd fetch.
  // However, with initialData prop, this effect is mainly for cases where initialData might be undefined.
  useEffect(() => {
    if (!initialData && campaigns.length === 0) {
      setIsLoading(true);
      // Simulate API call to fetch campaigns if not provided
      // For example: fetch('/api/campaigns').then(res => res.json()).then(data => {
      //   setCampaigns(data);
      //   setIsLoading(false);
      // });
      // For now, if initialData wasn't passed and we have no campaigns, we'd be in a loading state.
      // This example doesn't implement a fallback fetch if initialData is empty,
      // relying on the server component to provide it.
      // If `initialData` can truly be undefined and a fetch is needed, that logic would go here.
      // For now, if initialData is provided, isLoading is set to false initially.
      // If it's not, it remains true until data is potentially fetched.
      // Let's assume initialData is always provided by RootLayout.
      if (initialData) {
        setCampaigns(initialData);
        setIsLoading(false);
      }
    } else if (initialData && campaigns.length === 0 && initialData.length > 0) {
        // This handles the case where initialData is provided but state hasn't updated yet
        setCampaigns(initialData);
        setIsLoading(false);
    } else if (!initialData) {
      // If no initial data is provided and no fetch is simulated, ensure loading is false
      // if we intend to start with an empty list.
      // Or, keep it true if a fetch is expected.
      // For this pattern, we assume RootLayout provides the data.
      setIsLoading(false); 
    }
  }, [initialData, campaigns.length]);


  const addCampaign = useCallback((campaignData: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>) => {
    // This function relies on a Server Action (createCampaignAction) to "save" the campaign.
    // The Server Action returns the new campaign object, which is then added to the local state.
    // The ID generation and setting startDate happens in the Server Action.
    const newCampaignStub: Campaign = {
      ...campaignData,
      id: '', // Placeholder, will be overwritten by server action response
      currentAmount: 0,
      donations: [],
      impactStories: [],
      startDate: new Date().toISOString(), // Temporary, server action sets final
      currency: campaignData.currency || 'KES',
      isGroupOnly: campaignData.isGroupOnly || false,
      whatsAppGroupId: campaignData.whatsAppGroupId || undefined,
    };
    // Actual newCampaign object comes from the server action response
    // For context update, we add the stub then expect `createCampaignAction` to be called elsewhere
    // and the list to be refreshed or the new item to be properly added.
    // The `CampaignForm` calls `createCampaignAction` then `addCampaignToContext` (which is this `addCampaign`).
    // So, the campaignData here *is* the response from the server action.
    setCampaigns(prev => [campaignData as Campaign, ...prev]);
    return campaignData as Campaign; // Assuming campaignData is the fully formed Campaign from server action
  }, []);

  const getCampaignById = useCallback((id: string) => campaigns.find(c => c.id === id), [campaigns]);

  const addDonation = useCallback((campaignId: string, donationData: Omit<Donation, 'id' | 'date' | 'transactionId'>, receiptImage: string) => {
    // Similar to addCampaign, this assumes `makeDonationAction` is called,
    // and its result (the new donation object) is passed here.
    let newDonation : Donation | undefined = undefined;
    setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        // The donationData passed here should be the result from `makeDonationAction`
        // which already includes transactionId and date.
        newDonation = {
          id: pseudoUuidV4(), // Client-side ID for immediate UI update, real ID from server if different
          transactionId: (donationData as Donation).transactionId || pseudoUuidV4().slice(0,10).toUpperCase(),
          date: (donationData as Donation).date || new Date().toISOString(),
          ...donationData,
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
    // Similar to addCampaign, assumes `generateStorySummaryAction` is called,
    // and its result (the new story object) is passed here.
    let newStory : ImpactStory | undefined = undefined;
     setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        newStory = {
          id: pseudoUuidV4(), // Client-side ID
          date: new Date().toISOString(), // Client-side date
          ...storyData,
          campaignId, // Ensure campaignId is part of the story object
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
