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
  // addCampaign expects the full Campaign object as returned by createCampaignAction
  addCampaign: (campaign: Campaign) => Campaign;
  getCampaignById: (id: string) => Campaign | undefined;
  addDonation: (
    campaignId: string, 
    donationData: Omit<Donation, 'id'> & { fees?: number; netAmount?: number; status?: Donation['status']; reconciliationStatus?: ReconciliationStatus }, 
    receiptImage: string 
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
      // In a real app, you might fetch initial data here if not provided
      // For now, if initialData is ever provided later, it will update.
      if (initialData) {
        setCampaigns(initialData); 
        setIsLoading(false);
      }
    } else if (initialData && campaigns.length === 0 && initialData.length > 0) {
        setCampaigns(initialData); 
        setIsLoading(false);
    } else if (!initialData && campaigns.length > 0) {
      // If campaigns are already populated (e.g. by actions) and no initial data was ever passed
      setIsLoading(false);
    }
  }, [initialData, campaigns.length]);


  const addCampaign = useCallback((newCampaignFromAction: Campaign) => {
    // The action already created the full campaign object, including ID and status.
    // The context just needs to add it to its state.
    setCampaigns(prev => [newCampaignFromAction, ...prev]);
    return newCampaignFromAction;
  }, []);

  const getCampaignById = useCallback((id: string) => campaigns.find(c => c.id === id), [campaigns]);

  const addDonation = useCallback((
    campaignId: string, 
    donationData: Omit<Donation, 'id'> & { fees?: number; netAmount?: number; status?: Donation['status']; reconciliationStatus?: ReconciliationStatus }, 
    receiptImage: string 
  ) => {
    let newDonationEntry : Donation | undefined = undefined;
    setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        const netAmount = donationData.netAmount ?? (donationData.amount - (donationData.fees || 0));
        
        newDonationEntry = {
          id: pseudoUuidV4(), 
          ...donationData,
          campaignId: campaignId, // Ensure campaignId is part of the donation object
          netAmount: netAmount, 
          status: donationData.status || 'succeeded', 
          receiptImage: receiptImage, 
          reconciliationStatus: donationData.reconciliationStatus || 'unreconciled',
        };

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
