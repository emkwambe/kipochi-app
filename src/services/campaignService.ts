// src/services/campaignService.ts

import prisma from '@/lib/prisma';
import { cache, cacheUtils } from '@/lib/cache';
import type { 
  Campaign, 
  Donation, 
  ImpactStory, 
  Pledge,
  Role,
  CampaignStatus,
  ReconciliationStatus
} from '@/lib/types';
import type { 
  Campaign as PrismaCampaign,
  Donation as PrismaDonation,
  ImpactStory as PrismaImpactStory,
  Pledge as PrismaPledge,
  User as PrismaUser,
  Prisma 
} from '@prisma/client';
import { parseISO, isWithinInterval } from 'date-fns';
import { sendKafkaMessage, KAFKA_TOPIC_CAMPAIGN_EVENTS, publishRabbitMQMessage, RABBITMQ_EXCHANGE_MAIN, RABBITMQ_ROUTING_KEY_CAMPAIGN_CREATED } from '@/lib/messageBroker';
import { auditService } from './auditService';

type PrismaCampaignWithRelations = PrismaCampaign & {
  donations: PrismaDonation[];
  impactStories: PrismaImpactStory[];
  pledges: PrismaPledge[];
  organizer: PrismaUser;
};

// --- Mappers to convert Prisma models to application types ---

function mapPrismaDonationToAppDonation(donation: PrismaDonation): Donation {
  return {
    ...donation,
    amount: donation.amount.toNumber(),
    fees: donation.fees?.toNumber(),
    netAmount: donation.netAmount?.toNumber(),
    date: donation.createdAt.toISOString(),
    receiptImage: donation.receiptImageUrl ?? undefined,
    transactionId: donation.paymentReference ?? donation.id, // Fallback to internal ID
    reconciliationStatus: donation.reconciliationStatus as ReconciliationStatus,
    status: donation.status as Donation['status'],
    paymentMethod: donation.paymentMethod as Donation['paymentMethod'],
    recurringDetails: undefined, // This would need to be fetched from recurringDonation relation
    suspiciousActivityLog: donation.suspiciousActivityLog ?? undefined,
    fulfilledPledgeId: donation.fulfilledPledgeId ?? undefined,
  };
}

function mapPrismaPledgeToAppPledge(pledge: PrismaPledge): Pledge {
    return {
        ...pledge,
        amount: pledge.amount.toNumber(),
        pledgeDate: pledge.pledgeDate.toISOString(),
        expectedFulfilmentDate: pledge.expectedFulfilmentDate?.toISOString(),
        reminderSentAt: pledge.reminderSentAt?.toISOString(),
        status: pledge.status as Pledge['status'],
    };
}

function mapPrismaImpactStoryToAppImpactStory(story: PrismaImpactStory): ImpactStory {
    return {
        ...story,
        date: story.createdAt.toISOString(),
        postedBy: story.authorId,
        mediaUrl: story.imageUrls?.[0] || story.videoUrl || undefined, // Simplified mapping
    };
}

function mapPrismaCampaignToAppCampaign(campaign: PrismaCampaignWithRelations): Campaign {
  return {
    id: campaign.id,
    name: campaign.name,
    description: campaign.description,
    goalAmount: campaign.goalAmount.toNumber(),
    currentAmount: campaign.currentAmount.toNumber(),
    creatorId: campaign.organizerId,
    creatorName: campaign.organizer.name,
    startDate: campaign.startDate.toISOString(),
    endDate: campaign.endDate?.toISOString(),
    donations: campaign.donations.map(mapPrismaDonationToAppDonation),
    impactStories: campaign.impactStories.map(mapPrismaImpactStoryToAppImpactStory),
    pledges: campaign.pledges.map(mapPrismaPledgeToAppPledge),
    currency: campaign.currency,
    category: campaign.category,
    coverImage: campaign.imageUrl ?? undefined,
    status: campaign.status as CampaignStatus,
    isGroupOnly: campaign.isWhatsAppOnly,
    whatsAppGroupId: campaign.whatsAppGroupId ?? undefined,
    whatsAppGroupInviteLink: campaign.whatsAppGroupInviteLink ?? undefined,
    allowsRecurringDonations: campaign.allowRecurring,
    sendDonationUpdatesToGroup: campaign.shareUpdatesInGroup,
    fxBufferPercentage: campaign.fxBufferPercentage?.toNumber(),
    createdAt: campaign.createdAt.toISOString(),
    updatedAt: campaign.updatedAt.toISOString(),
  };
}


class CampaignService {
  private readonly fullCampaignInclude: Prisma.CampaignInclude = {
    organizer: true,
    donations: { orderBy: { createdAt: 'desc' } },
    impactStories: { orderBy: { createdAt: 'desc' } },
    pledges: { orderBy: { createdAt: 'desc' } },
  };

  async getAll(): Promise<Campaign[]> {
    const campaigns = await prisma.campaign.findMany({
      include: this.fullCampaignInclude,
      orderBy: { createdAt: 'desc' },
    });
    return campaigns.map(mapPrismaCampaignToAppCampaign);
  }

  async getById(id: string): Promise<Campaign | null> {
    const getFromDb = async () => {
      const campaign = await prisma.campaign.findUnique({
        where: { id },
        include: this.fullCampaignInclude,
      });
      return campaign ? mapPrismaCampaignToAppCampaign(campaign) : null;
    };
    return cache.getOrSet(cacheUtils.campaign.key(id), getFromDb, { ttl: cacheUtils.campaign.ttl });
  }

  async getPrismaCampaignById(id: string): Promise<PrismaCampaign | null> {
     return prisma.campaign.findUnique({ where: {id} });
  }

  async create(data: Omit<Campaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'pledges' | 'creatorName'>, creatorId: string): Promise<Campaign> {
    const campaignData: Prisma.CampaignCreateInput = {
      name: data.name,
      description: data.description,
      goalAmount: data.goalAmount,
      currency: data.currency || 'KES',
      category: data.category as Prisma.CampaignCategory || 'OTHER',
      status: data.status as Prisma.CampaignStatus || 'ACTIVE',
      startDate: data.startDate ? new Date(data.startDate) : new Date(),
      endDate: data.endDate ? new Date(data.endDate) : undefined,
      imageUrl: data.coverImage,
      isWhatsAppOnly: data.isGroupOnly || false,
      whatsAppGroupId: data.whatsAppGroupId,
      whatsAppGroupInviteLink: data.whatsAppGroupInviteLink,
      allowRecurring: data.allowsRecurringDonations || true,
      shareUpdatesInGroup: data.sendDonationUpdatesToGroup || false,
      fxBufferPercentage: data.fxBufferPercentage,
      organizer: { connect: { id: creatorId } },
    };

    const newCampaign = await prisma.campaign.create({
      data: campaignData,
      include: this.fullCampaignInclude,
    });
    
    await auditService.log({ userId: creatorId, action: 'CREATE_CAMPAIGN', entity: 'Campaign', entityId: newCampaign.id, status: 'SUCCESS' });
    return mapPrismaCampaignToAppCampaign(newCampaign);
  }
  
  async update(id: string, data: Partial<Campaign>, performingUserId: string): Promise<Campaign | null> {
    const existingCampaign = await prisma.campaign.findUnique({ where: { id } });
    if (!existingCampaign) return null;
    if (existingCampaign.organizerId !== performingUserId) { // Add admin check later
        throw new Error("Unauthorized");
    }
    
    const updatedCampaign = await prisma.campaign.update({
        where: { id },
        data: {
            name: data.name,
            description: data.description,
            goalAmount: data.goalAmount,
            // ... other fields
        },
        include: this.fullCampaignInclude,
    });
    
    await cacheUtils.campaign.invalidate(id);
    await auditService.log({ userId: performingUserId, action: 'UPDATE_CAMPAIGN', entity: 'Campaign', entityId: id, changes: data, status: 'SUCCESS' });
    return mapPrismaCampaignToAppCampaign(updatedCampaign);
  }

  async addDonation(campaignId: string, donationData: Omit<Donation, 'id' | 'date'>): Promise<Donation> {
    const newDonation = await prisma.donation.create({
      data: {
        campaign: { connect: { id: campaignId } },
        donor: donationData.donorId ? { connect: { id: donationData.donorId } } : undefined,
        donorName: donationData.donorName,
        amount: donationData.amount,
        currency: donationData.currency || 'KES',
        fees: donationData.fees,
        netAmount: donationData.netAmount,
        status: (donationData.status?.toUpperCase() as Prisma.DonationStatus) || 'PENDING',
        paymentMethod: (donationData.paymentMethod?.toUpperCase() as Prisma.PaymentMethod) || 'MPESA',
        paymentReference: donationData.transactionId,
        receiptImageUrl: donationData.receiptImage,
        suspiciousActivityLog: donationData.suspiciousActivityLog,
        fulfilledPledgeId: donationData.fulfilledPledgeId,
      },
    });

    if (newDonation.status === 'SUCCEEDED') {
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { currentAmount: { increment: newDonation.netAmount || newDonation.amount } },
      });
    }

    await cacheUtils.campaign.invalidate(campaignId);
    await auditService.log({ userId: donationData.donorId, action: 'CREATE_DONATION', entity: 'Donation', entityId: newDonation.id, status: 'SUCCESS' });
    return mapPrismaDonationToAppDonation(newDonation);
  }

  async updateDonation(donationId: string, data: Partial<Omit<Donation, 'id'>>): Promise<Donation | null> {
    const existingDonation = await prisma.donation.findUnique({ where: { id: donationId }});
    if (!existingDonation) {
        return null;
    }

    const updatedDonation = await prisma.donation.update({
        where: { id: donationId },
        data: {
            status: data.status ? data.status.toUpperCase() as Prisma.DonationStatus : undefined,
            paymentReference: data.transactionId,
            paymentGatewayReference: data.paymentGatewayReference,
            fees: data.fees,
            netAmount: data.netAmount,
            receiptImageUrl: data.receiptImage,
        }
    });

    // If the status changed to SUCCEEDED, we might need to adjust the campaign total
    if (data.status === 'succeeded' && existingDonation.status !== 'SUCCEEDED') {
        const amountToAdd = updatedDonation.netAmount || updatedDonation.amount;
        await prisma.campaign.update({
            where: { id: updatedDonation.campaignId },
            data: { currentAmount: { increment: amountToAdd } }
        });
    }
    
    await cacheUtils.campaign.invalidate(updatedDonation.campaignId);
    await auditService.log({ action: 'UPDATE_DONATION', entity: 'Donation', entityId: donationId, changes: data, status: 'SUCCESS' });
    return mapPrismaDonationToAppDonation(updatedDonation);
  }


  async addImpactStory(campaignId: string, storyData: Omit<ImpactStory, 'id' | 'date' | 'postedBy' | 'mediaUrl'> & {authorId: string}): Promise<ImpactStory> {
      const newStory = await prisma.impactStory.create({
          data: {
              campaign: { connect: { id: campaignId } },
              author: { connect: { id: storyData.authorId } },
              title: storyData.title,
              content: storyData.summary || '',
              mediaDataUri: storyData.mediaDataUri,
          }
      });
      await cacheUtils.campaign.invalidate(campaignId);
      await auditService.log({ userId: storyData.authorId, action: 'ADD_IMPACT_STORY', entity: 'ImpactStory', entityId: newStory.id, status: 'SUCCESS' });
      return mapPrismaImpactStoryToAppImpactStory(newStory);
  }

  async addPledge(campaignId: string, pledgeData: Omit<Pledge, 'id' | 'pledgeDate'>): Promise<Pledge> {
      const newPledge = await prisma.pledge.create({
          data: {
              campaign: { connect: { id: campaignId } },
              user: { connect: { id: pledgeData.userId } },
              userName: pledgeData.userName,
              amount: pledgeData.amount,
              currency: pledgeData.currency,
              status: 'PENDING',
              expectedFulfilmentDate: pledgeData.expectedFulfilmentDate ? new Date(pledgeData.expectedFulfilmentDate) : undefined,
              notes: pledgeData.notes,
          }
      });
      await cacheUtils.campaign.invalidate(campaignId);
      await auditService.log({ userId: pledgeData.userId, action: 'ADD_PLEDGE', entity: 'Pledge', entityId: newPledge.id, status: 'SUCCESS' });
      return mapPrismaPledgeToAppPledge(newPledge);
  }

  async getPledgeById(id: string): Promise<Pledge | null> {
      const pledge = await prisma.pledge.findUnique({ where: { id }});
      return pledge ? mapPrismaPledgeToAppPledge(pledge) : null;
  }
  
  async getDonationById(id: string): Promise<Donation | null> {
      const donation = await prisma.donation.findUnique({ where: { id } });
      return donation ? mapPrismaDonationToAppDonation(donation) : null;
  }
  
  async updateDonationReconciliationStatus(donationId: string, status: Prisma.ReconciliationStatus, gatewayTimestamp?: string): Promise<void> {
      await prisma.donation.update({
          where: { id: donationId },
          data: { 
              reconciliationStatus: status,
              gatewayTimestamp: gatewayTimestamp ? new Date(gatewayTimestamp) : undefined,
          }
      });
  }

  async updatePledgeReminderSentTimestamp(pledgeId: string, reminderSentAt: string): Promise<void> {
      const pledge = await prisma.pledge.update({
          where: { id: pledgeId },
          data: { reminderSentAt: new Date(reminderSentAt) }
      });
      if (pledge) {
          await cacheUtils.campaign.invalidate(pledge.campaignId);
      }
  }

  async updatePledgeStatus(pledgeId: string, status: Pledge['status'], fulfilledByDonationId?: string): Promise<Pledge> {
    const updatedPledge = await prisma.pledge.update({
        where: { id: pledgeId },
        data: { 
          status: status.toUpperCase() as Prisma.PledgeStatus, 
          fulfilledByDonationId: fulfilledByDonationId,
        }
    });
    await cacheUtils.campaign.invalidate(updatedPledge.campaignId);
    await auditService.log({ action: 'UPDATE_PLEDGE_STATUS', entity: 'Pledge', entityId: pledgeId, changes: { status }, status: 'SUCCESS' });
    return mapPrismaPledgeToAppPledge(updatedPledge);
  }
}

export const campaignService = new CampaignService();
