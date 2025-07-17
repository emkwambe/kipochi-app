// src/contexts/CampaignsContext.tsx
"use client";

import type { Campaign, Donation, ImpactStory, ReconciliationStatus, Pledge } from '@/lib/types';
import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect } from 'react';
import { getAllCampaignsAction } from '@/lib/actions';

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
    donationDataFromServer: Donation 
  ) => Donation | undefined;
  addImpactStory: (campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date'>) => ImpactStory | undefined;
  updateDonationReconciliationStatus: (campaignId: string, donationId: string, status: ReconciliationStatus, gatewayTimestamp?: string) => void;
  addPledge: (campaignId: string, pledgeData: Omit<Pledge, 'id'>) => Pledge | undefined;
  updatePledgeStatus: (campaignId: string, pledgeId: string, status: Pledge['status']) => Pledge | undefined;
  isLoading: boolean;
}

const CampaignsContext = createContext<CampaignsContextType | undefined>(undefined);

interface CampaignsProviderProps {
  children: ReactNode;
}

export const CampaignsProvider: React.FC<CampaignsProviderProps> = ({ children }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    async function fetchCampaigns() {
      try {
        setIsLoading(true);
        const fetchedCampaigns = await getAllCampaignsAction();
        setCampaigns(fetchedCampaigns.map(c => ({ ...c, pledges: c.pledges || [] })));
      } catch (error) {
        console.error("Failed to fetch campaigns in context:", error);
        setCampaigns([]);
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchCampaigns();

  }, []);


  const addCampaign = useCallback((newCampaignFromAction: Campaign) => {
    const campaignWithPledges = { ...newCampaignFromAction, pledges: newCampaignFromAction.pledges || [] };
    setCampaigns(prev => [campaignWithPledges, ...prev]);
    return campaignWithPledges;
  }, []);

  const getCampaignById = useCallback((id: string) => campaigns.find(c => c.id === id), [campaigns]);

  const addDonation = useCallback((
    campaignId: string, 
    newDonationFromServer: Donation
  ) => {
    let updatedDonationEntry : Donation | undefined = undefined;
    setCampaigns(prevCampaigns => prevCampaigns.map(campaign => {
      if (campaign.id === campaignId) {
        updatedDonationEntry = newDonationFromServer;

        const netAmountForUpdate = updatedDonationEntry.netAmount ?? 
                                  (updatedDonationEntry.amount - (updatedDonationEntry.fees || 0));

        const updatedCurrentAmount = (updatedDonationEntry.status === 'succeeded')
          ? campaign.currentAmount + netAmountForUpdate
          : campaign.currentAmount;
        
        const updatedDonations = [updatedDonationEntry, ...campaign.donations];

        return {
          ...campaign,
          currentAmount: updatedCurrentAmount,
          donations: updatedDonations,
          pledges: campaign.pledges || [],
          updatedAt: new Date().toISOString(),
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
          pledges: campaign.pledges || [],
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
            pledges: campaign.pledges || [],
          };
        }
        return campaign;
      })
    );
  }, []);

  const addPledge = useCallback((campaignId: string, pledgeData: Omit<Pledge, 'id'>) => {
    let newPledge: Pledge | undefined = undefined;
    setCampaigns(prevCampaigns =>
      prevCampaigns.map(campaign => {
        if (campaign.id === campaignId) {
          newPledge = {
            id: pseudoUuidV4(),
            ...pledgeData,
            pledgeDate: pledgeData.pledgeDate || new Date().toISOString(),
            status: pledgeData.status || 'pending',
          };
          const updatedPledges = [...(campaign.pledges || []), newPledge];
          return { ...campaign, pledges: updatedPledges, updatedAt: new Date().toISOString() };
        }
        return campaign;
      })
    );
    return newPledge;
  }, []);

  const updatePledgeStatus = useCallback((campaignId: string, pledgeId: string, status: Pledge['status']) => {
    let updatedPledge: Pledge | undefined = undefined;
    setCampaigns(prevCampaigns =>
      prevCampaigns.map(campaign => {
        if (campaign.id === campaignId) {
          const updatedPledges = (campaign.pledges || []).map(pledge => {
            if (pledge.id === pledgeId) {
              updatedPledge = { ...pledge, status };
              return updatedPledge;
            }
            return pledge;
          });
          return { ...campaign, pledges: updatedPledges, updatedAt: new Date().toISOString() };
        }
        return campaign;
      })
    );
    return updatedPledge;
  }, []);


  return (
    <CampaignsContext.Provider value={{ 
        campaigns, 
        addCampaign, 
        getCampaignById, 
        addDonation, 
        addImpactStory, 
        updateDonationReconciliationStatus,
        addPledge,
        updatePledgeStatus,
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
