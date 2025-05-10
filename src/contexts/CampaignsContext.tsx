// src/contexts/CampaignsContext.tsx
"use client";

import type { Campaign, Donation, ImpactStory, ReconciliationStatus } from '@/lib/types';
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
  addCampaign: (campaign: Campaign) => Campaign;
  getCampaignById: (id: string) => Campaign | undefined;
  addDonation: (
    campaignId: string, 
    // donationData is now the full Donation object as returned by makeDonationAction (which calls the API)
    donationDataFromServer: Donation 
  ) => Donation | undefined;
  addImpactStory: (campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date'>) => ImpactStory | undefined;
  updateDonationReconciliationStatus: (campaignId: string, donationId: string, status: ReconciliationStatus, gatewayTimestamp?: string) => void;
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
    } else if (!initialData && campaigns.length > 0) {
      setIsLoading(false);
    }
  }, [initialData, campaigns.length]);


  const addCampaign = useCallback((newCampaignFromAction: Campaign) => {
    setCampaigns(prev => [newCampaignFromAction, ...prev]);
    return newCampaignFromAction;
  }, []);

  const getCampaignById = useCallback((id: string) => campaigns.find(c => c.id === id), [campaigns]);

  const addDonation = useCallback((
    campaignId: string, 
    newDonationFromServer: Donation // This now receives the full Donation object
  ) => {
    let updatedDonationEntry : Donation | undefined = undefined;
    setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        // newDonationFromServer already has id, receiptImage, status, etc.
        updatedDonationEntry = newDonationFromServer;

        // Ensure netAmount is considered for currentAmount update
        const netAmountForUpdate = updatedDonationEntry.netAmount ?? 
                                  (updatedDonationEntry.amount - (updatedDonationEntry.fees || 0));

        const updatedCurrentAmount = (updatedDonationEntry.status === 'succeeded')
          ? campaign.currentAmount + netAmountForUpdate
          : campaign.currentAmount;
        
        // Prepend the new donation to the list
        const updatedDonations = [updatedDonationEntry, ...campaign.donations];

        return {
          ...campaign,
          currentAmount: updatedCurrentAmount,
          donations: updatedDonations,
          updatedAt: new Date().toISOString(), // Also update campaign's updatedAt
        };
      }
      return campaign;
    }));
    return updatedDonationEntry;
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

  const updateDonationReconciliationStatus = useCallback((
    campaignId: string, 
    donationId: string, 
    status: ReconciliationStatus,
    gatewayTimestamp?: string
  ) => {
    setCampaigns(prevCampaigns => 
      prevCampaigns.map(campaign => {
        if (campaign.id === campaignId) {
          return {
            ...campaign,
            donations: campaign.donations.map(donation => {
              if (donation.id === donationId) {
                return { ...donation, reconciliationStatus: status, gatewayTimestamp: gatewayTimestamp || donation.gatewayTimestamp };
              }
              return donation;
            }),
          };
        }
        return campaign;
      })
    );
  }, []);


  return (
    <CampaignsContext.Provider value={{ 
        campaigns, 
        addCampaign, 
        getCampaignById, 
        addDonation, 
        addImpactStory, 
        updateDonationReconciliationStatus,
        isLoading 
    }}>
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

