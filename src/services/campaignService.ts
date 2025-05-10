// src/services/campaignService.ts
'use server';

import type { Campaign, Donation, ImpactStory, Role, CampaignStatus } from '@/lib/types';
import { parseISO, isFuture, isPast } from 'date-fns';
import { sendKafkaMessage, KAFKA_TOPIC_CAMPAIGN_EVENTS, publishRabbitMQMessage, RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_CAMPAIGN_CREATED } from '@/lib/messageBroker';

// SENSITIVE: In-memory store for campaigns. Replace with a database in production.
export let campaignsStore: Campaign[] = [];

// Initialize with some mock data (simplified from RootLayout for backend service)
const initializeMockCampaigns = () => {
  if (campaignsStore.length > 0) return;

  const pseudoUuidV4 = () => 'campaign-' + 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16));
  const mockOrganizerId = 'admin-user-001'; // Assume admin user creates these for now

  const initialCampaignsSeed: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'status' | 'startDate' | 'createdAt' | 'updatedAt'>[] = [
    {
      name: 'Kibera School Fees Drive',
      description: 'Help us send 50 children in Kibera to school this year.',
      goalAmount: 500000,
      creatorId: mockOrganizerId,
      creatorName: 'Kipochi Admin', // Should be fetched from user service or passed in
      endDate: new Date(2024, 11, 31).toISOString(),
      currency: 'KES',
      category: 'Education',
      coverImage: 'https://picsum.photos/seed/kibera-school/600/400',
      allowsRecurringDonations: true,
    },
    {
      name: 'Maji Moto Health Clinic Equipment',
      description: 'Our community clinic needs vital medical equipment.',
      goalAmount: 1200000,
      creatorId: mockOrganizerId,
      creatorName: 'Kipochi Admin',
      currency: 'KES',
      category: 'Health',
      coverImage: 'https://picsum.photos/seed/maji-moto-clinic/600/400',
      isGroupOnly: true,
      whatsAppGroupId: 'XYZ123GROUPID456',
      allowsRecurringDonations: false,
    },
  ];

  campaignsStore = initialCampaignsSeed.map(seed => {
    const startDateISO = new Date().toISOString(); // Default to now for simplicity
    let status: CampaignStatus = 'active';
    const campaignStartDate = parseISO(startDateISO);
    const campaignEndDate = seed.endDate ? parseISO(seed.endDate) : null;

    if (campaignEndDate && isPast(campaignEndDate)) {
      status = 'ended';
    } else if (isFuture(campaignStartDate)) {
      status = 'upcoming';
    }

    return {
      ...seed,
      id: pseudoUuidV4(),
      currentAmount: 0,
      donations: [],
      impactStories: [],
      startDate: startDateISO,
      status,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });
  console.log('[CAMPAIGN_SERVICE_INFO] Mock campaigns initialized for backend service.');
};

initializeMockCampaigns();

// --- Service Functions ---

export async function createCampaignService(
  data: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'status' | 'startDate' | 'createdAt' | 'updatedAt'> & { startDate?: string },
  creatorId: string,
  creatorName: string
): Promise<Campaign> {
  const pseudoUuidV4 = () => 'campaign-' + 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16));
  
  const campaignStartDateISO = data.startDate ? new Date(data.startDate).toISOString() : new Date().toISOString();
  let status: CampaignStatus = 'active';
  const campaignStartDate = parseISO(campaignStartDateISO);
  const campaignEndDate = data.endDate ? parseISO(data.endDate) : null;

  if (campaignEndDate && isPast(campaignEndDate)) {
    status = 'ended';
  } else if (isFuture(campaignStartDate)) {
    status = 'upcoming';
  }

  const newCampaign: Campaign = {
    ...data,
    id: pseudoUuidV4(),
    currentAmount: 0,
    donations: [],
    impactStories: [],
    creatorId: creatorId, 
    creatorName: creatorName, 
    startDate: campaignStartDateISO,
    status,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  campaignsStore.push(newCampaign);
  console.log(`[CAMPAIGN_SERVICE_INFO] Campaign created: ${newCampaign.name} by ${creatorName}`);

  // Publish CampaignCreated event
  const campaignCreatedEvent = {
    eventType: 'CampaignCreated',
    timestamp: new Date().toISOString(),
    payload: {
      campaignId: newCampaign.id,
      campaignName: newCampaign.name,
      creatorId: newCampaign.creatorId,
      creatorName: newCampaign.creatorName,
      goalAmount: newCampaign.goalAmount,
      currency: newCampaign.currency,
      category: newCampaign.category,
      startDate: newCampaign.startDate,
      endDate: newCampaign.endDate,
      isGroupOnly: newCampaign.isGroupOnly,
      whatsAppGroupId: newCampaign.whatsAppGroupId,
    }
  };
  await sendKafkaMessage(KAFKA_TOPIC_CAMPAIGN_EVENTS, [{ value: JSON.stringify(campaignCreatedEvent) }]);
  await publishRabbitMQMessage(RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_CAMPAIGN_CREATED, campaignCreatedEvent);

  return newCampaign;
}

export async function getCampaignByIdService(id: string): Promise<Campaign | undefined> {
  return campaignsStore.find(c => c.id === id);
}

export async function getAllCampaignsService(): Promise<Campaign[]> {
  return [...campaignsStore]; 
}

export async function updateCampaignService(
  id: string,
  data: Partial<Omit<Campaign, 'id' | 'creatorId' | 'creatorName' | 'currentAmount' | 'donations' | 'impactStories' | 'createdAt' | 'updatedAt'>>,
  currentUserId: string,
  userRole: Role
): Promise<Campaign | null> {
  const campaignIndex = campaignsStore.findIndex(c => c.id === id);
  if (campaignIndex === -1) {
    return null;
  }

  const campaign = campaignsStore[campaignIndex];
  if (userRole !== 'admin' && campaign.creatorId !== currentUserId) {
    console.warn(`[CAMPAIGN_SERVICE_WARN] Unauthorized attempt to update campaign ${id} by user ${currentUserId}`);
    throw new Error("Unauthorized: You can only update your own campaigns.");
  }

  let newStatus = campaign.status;
  const newStartDate = data.startDate ? new Date(data.startDate) : new Date(campaign.startDate);
  const newEndDate = data.endDate ? new Date(data.endDate) : (campaign.endDate ? new Date(campaign.endDate) : null);

  if (newEndDate && isPast(newEndDate)) {
    newStatus = 'ended';
  } else if (isFuture(newStartDate)) {
    newStatus = 'upcoming';
  } else {
    newStatus = campaign.status === 'draft' && data.status !== 'draft' ? 'active' : campaign.status; // Preserve draft status unless explicitly changed
    if (data.status && data.status !== 'draft' && newStatus === 'draft') newStatus = 'active'; // If status is being set and it was draft, make active
    else if (data.status) newStatus = data.status; // Allow direct status update
  }


  const updatedCampaign = {
    ...campaign,
    ...data,
    startDate: newStartDate.toISOString(),
    endDate: newEndDate ? newEndDate.toISOString() : undefined,
    status: newStatus,
    updatedAt: new Date().toISOString(),
  };
  campaignsStore[campaignIndex] = updatedCampaign;
  console.log(`[CAMPAIGN_SERVICE_INFO] Campaign updated: ${updatedCampaign.name}`);

  // Publish CampaignUpdated event
  const campaignUpdatedEvent = {
    eventType: 'CampaignUpdated',
    timestamp: new Date().toISOString(),
    payload: {
      campaignId: updatedCampaign.id,
      updatedFields: Object.keys(data), // List of fields that were part of the update request
      newData: updatedCampaign, // Send the full updated campaign object
    }
  };
  await sendKafkaMessage(KAFKA_TOPIC_CAMPAIGN_EVENTS, [{ value: JSON.stringify(campaignUpdatedEvent) }]);
  // await publishRabbitMQMessage(RABBITMQ_EXCHANGE_MAIN, 'campaign.updated', campaignUpdatedEvent);

  return updatedCampaign;
}

export async function deleteCampaignService(id: string, currentUserId: string, userRole: Role): Promise<boolean> {
  const campaignIndex = campaignsStore.findIndex(c => c.id === id);
  if (campaignIndex === -1) {
    return false;
  }

  const campaign = campaignsStore[campaignIndex];
  if (userRole !== 'admin' && campaign.creatorId !== currentUserId) {
    console.warn(`[CAMPAIGN_SERVICE_WARN] Unauthorized attempt to delete campaign ${id} by user ${currentUserId}`);
    throw new Error("Unauthorized: You can only delete your own campaigns.");
  }

  const deletedCampaign = campaignsStore.splice(campaignIndex, 1)[0];
  console.log(`[CAMPAIGN_SERVICE_INFO] Campaign deleted: ${deletedCampaign.name}`);

  // Publish CampaignDeleted event
  const campaignDeletedEvent = {
    eventType: 'CampaignDeleted',
    timestamp: new Date().toISOString(),
    payload: {
      campaignId: deletedCampaign.id,
      campaignName: deletedCampaign.name,
      deleterId: currentUserId,
    }
  };
  await sendKafkaMessage(KAFKA_TOPIC_CAMPAIGN_EVENTS, [{ value: JSON.stringify(campaignDeletedEvent) }]);
  // await publishRabbitMQMessage(RABBITMQ_EXCHANGE_MAIN, 'campaign.deleted', campaignDeletedEvent);

  return true;
}

export async function addDonationToCampaignService(
  campaignId: string,
  donationData: Omit<Donation, 'id'>
): Promise<Donation | null> {
  const campaignIndex = campaignsStore.findIndex(c => c.id === campaignId);
  if (campaignIndex === -1) {
    console.error(`[CAMPAIGN_SERVICE_ERROR] Campaign ${campaignId} not found for adding donation.`);
    return null;
  }
  const pseudoUuidV4 = () => 'donation-' + 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16));
  const newDonation: Donation = {
    ...donationData,
    id: pseudoUuidV4(),
    date: donationData.date || new Date().toISOString(), 
  };

  campaignsStore[campaignIndex].donations.push(newDonation);
  if (newDonation.status === 'succeeded') {
    const netAmountToAdd = newDonation.netAmount ?? (newDonation.amount - (newDonation.fees || 0));
    campaignsStore[campaignIndex].currentAmount += netAmountToAdd;
  }
  campaignsStore[campaignIndex].updatedAt = new Date().toISOString();
  console.log(`[CAMPAIGN_SERVICE_INFO] Donation of ${newDonation.amount} added to campaign ${campaignsStore[campaignIndex].name}`);
  return newDonation;
}

export async function addImpactStoryToCampaignService(
  campaignId: string,
  storyData: Omit<ImpactStory, 'id' | 'date'>,
  postedByUserId?: string
): Promise<ImpactStory | null> {
  const campaignIndex = campaignsStore.findIndex(c => c.id === campaignId);
  if (campaignIndex === -1) {
    console.error(`[CAMPAIGN_SERVICE_ERROR] Campaign ${campaignId} not found for adding impact story.`);
    return null;
  }
  const pseudoUuidV4 = () => 'story-' + 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16));
  const newStory: ImpactStory = {
    ...storyData,
    id: pseudoUuidV4(),
    date: new Date().toISOString(),
    postedBy: postedByUserId,
  };
  campaignsStore[campaignIndex].impactStories.push(newStory);
  campaignsStore[campaignIndex].updatedAt = new Date().toISOString();
  console.log(`[CAMPAIGN_SERVICE_INFO] Impact story "${newStory.title}" added to campaign ${campaignsStore[campaignIndex].name}`);

  // Publish ImpactStoryAdded event
  const impactStoryAddedEvent = {
    eventType: 'ImpactStoryAdded',
    timestamp: new Date().toISOString(),
    payload: {
      storyId: newStory.id,
      campaignId: newStory.campaignId,
      title: newStory.title,
      summary: newStory.summary,
      mediaUrl: newStory.mediaUrl, // or mediaDataUri if preferred for event
      postedBy: newStory.postedBy,
    }
  };
  await sendKafkaMessage(KAFKA_TOPIC_CAMPAIGN_EVENTS, [{ value: JSON.stringify(impactStoryAddedEvent) }]);
  // await publishRabbitMQMessage(RABBITMQ_EXCHANGE_MAIN, 'campaign.impact_story.added', impactStoryAddedEvent);


  return newStory;
}

export async function clearCampaignsByOrganizer(organizerId: string): Promise<void> {
    const initialLength = campaignsStore.length;
    campaignsStore = campaignsStore.filter(c => c.creatorId !== organizerId);
    const numDeleted = initialLength - campaignsStore.length;
    if (numDeleted > 0) {
        console.log(`[CAMPAIGN_SERVICE_INFO] Deleted ${numDeleted} campaigns organized by user ${organizerId}.`);
    }
}


