// scripts/migrate-from-memory.ts - Migration script from in-memory to PostgreSQL

import { PrismaClient, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { Campaign, User, Donation, ImpactStory, Pledge } from '@/lib/types'; // Using App Types as source structure

const prisma = new PrismaClient();

// --- MOCK DATA ---
// This data is sourced from the initial state previously in RootLayout and services

const usersStore: User[] = [
  {
    id: 'admin-user-001',
    email: 'admin@kipochi.app',
    passwordHash: 'hashed_password_placeholder', // Will be re-hashed
    name: 'Kipochi Admin',
    role: 'admin',
    accountType: 'corporate',
    phoneNumber: '+254700000000',
    createdAt: new Date(2024, 0, 1).toISOString(),
    updatedAt: new Date(2024, 0, 1).toISOString(),
  },
  {
    id: 'user-mchanga-admin',
    email: 'alice@example.com',
    passwordHash: 'hashed_password_placeholder',
    name: 'Alice Wangari',
    role: 'organizer',
    accountType: 'individual',
    phoneNumber: '+254711111111',
    createdAt: new Date(2024, 0, 1).toISOString(),
    updatedAt: new Date(2024, 0, 1).toISOString(),
  },
  {
    id: 'another-organizer-id',
    email: 'david@example.com',
    passwordHash: 'hashed_password_placeholder',
    name: 'Dr. David Okello',
    role: 'organizer',
    accountType: 'nonprofit',
    phoneNumber: '+254722222222',
    createdAt: new Date(2024, 0, 1).toISOString(),
    updatedAt: new Date(2024, 0, 1).toISOString(),
  }
];

const campaignsStore: Campaign[] = [
    {
      id: 'school-fees-drive-1',
      name: 'Kibera School Fees Drive',
      description: 'Help us send 50 children in Kibera to school this year. Every shilling counts towards books, uniforms, and tuition for these bright young minds. Join us in making a difference in their lives and empowering the next generation through education.',
      goalAmount: 500000,
      currentAmount: 15000,
      creatorId: 'user-mchanga-admin',
      creatorName: 'Alice Wangari',
      startDate: new Date(2024, 5, 1).toISOString(),
      endDate: new Date(2024, 11, 31).toISOString(),
      currency: 'KES',
      category: 'EDUCATION',
      coverImage: 'https://picsum.photos/seed/kibera-school/600/400',
      isGroupOnly: false,
      allowsRecurringDonations: true,
      sendDonationUpdatesToGroup: false,
      status: 'active',
      donations: [
        { id: 'don-1', donorName: 'John Doe', amount: 5000, transactionId: 'TXN001', date: new Date(2024, 5, 15, 10, 30).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt1/300/450', paymentMethod: 'MPESA', status: 'succeeded', netAmount: 4900, fees: 100, campaignId: 'school-fees-drive-1' },
        { id: 'don-2', donorName: 'Jane Smith', amount: 10000, transactionId: 'TXN002', date: new Date(2024, 5, 16, 14,0).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt2/300/450', paymentMethod: 'CARD', status: 'succeeded', netAmount: 9700, fees: 300, campaignId: 'school-fees-drive-1' },
      ],
      impactStories: [
        {id: 'story-1', campaignId: 'school-fees-drive-1', title: "Mary's New Books!", summary: "Thanks to your generous donations, little Mary received her new school books and uniform today! She's excited to start the new term.", date: new Date(2024, 5, 20).toISOString(), mediaDataUri: 'https://picsum.photos/seed/story_mary/400/300', mediaUrl: 'https://picsum.photos/seed/story_mary/400/300' }
      ],
      pledges: [],
    },
    {
      id: 'community-health-clinic-2',
      name: 'Maji Moto Health Clinic Equipment',
      description: 'Our community clinic in Maji Moto needs vital medical equipment to provide better healthcare. We are fundraising for a new ultrasound machine and basic diagnostic tools. Your support can save lives.',
      goalAmount: 1200000,
      currentAmount: 150000,
      creatorId: 'another-organizer-id',
      creatorName: 'Dr. David Okello',
      startDate: new Date(2024, 6, 1).toISOString(),
      currency: 'KES',
      category: 'HEALTH',
      coverImage: 'https://picsum.photos/seed/maji-moto-clinic/600/400',
      isGroupOnly: true,
      whatsAppGroupId: 'XYZ123GROUPID456',
      allowsRecurringDonations: false,
      sendDonationUpdatesToGroup: true,
      status: 'active',
      donations: [
         { id: 'don-3', donorName: 'Global Charity Fund', amount: 150000, transactionId: 'TXN003', date: new Date(2024, 6, 10, 9,0).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt3/300/450', paymentMethod: 'WORLDREMIT', status: 'succeeded', netAmount: 145000, fees: 5000, campaignId: 'community-health-clinic-2'  },
      ],
      impactStories: [],
      pledges: [],
    },
];

async function migrateData() {
  console.log('🚀 Starting data migration from in-memory to PostgreSQL...\n');

  try {
    console.log('👥 Migrating users...');
    for (const user of usersStore) {
      await prisma.user.upsert({
        where: { email: user.email },
        update: {},
        create: {
          id: user.id,
          name: user.name,
          email: user.email,
          password: await bcrypt.hash('password123', 10), // Use a default password
          phoneNumber: user.phoneNumber,
          role: (user.role?.toUpperCase() as Prisma.RoleType) || 'DONOR',
          accountType: (user.accountType?.toUpperCase() as Prisma.AccountType) || 'INDIVIDUAL',
        }
      });
    }
    console.log(`✅ Migrated/Verified ${usersStore.length} users\n`);

    console.log('📢 Migrating campaigns...');
    for (const campaign of campaignsStore) {
      await prisma.campaign.upsert({
        where: { id: campaign.id },
        update: {},
        create: {
          id: campaign.id,
          name: campaign.name,
          description: campaign.description,
          goalAmount: campaign.goalAmount,
          currentAmount: campaign.currentAmount,
          currency: campaign.currency,
          category: (campaign.category as Prisma.CampaignCategory) || 'OTHER',
          status: (campaign.status?.toUpperCase() as Prisma.CampaignStatus) || 'ACTIVE',
          startDate: new Date(campaign.startDate),
          endDate: campaign.endDate ? new Date(campaign.endDate) : null,
          imageUrl: campaign.coverImage,
          isWhatsAppOnly: campaign.isGroupOnly || false,
          whatsAppGroupId: campaign.whatsAppGroupId,
          whatsAppGroupInviteLink: campaign.whatsAppGroupInviteLink,
          allowRecurring: campaign.allowsRecurringDonations || false,
          shareUpdatesInGroup: campaign.sendDonationUpdatesToGroup || false,
          organizer: { connect: { id: campaign.creatorId } },
        }
      });

      // Migrate related donations
      for (const donation of campaign.donations) {
        await prisma.donation.upsert({
            where: { id: donation.id },
            update: {},
            create: {
                id: donation.id,
                campaign: { connect: { id: campaign.id } },
                donorName: donation.donorName,
                amount: donation.amount,
                currency: donation.currency,
                fees: donation.fees,
                netAmount: donation.netAmount,
                status: (donation.status?.toUpperCase() as Prisma.DonationStatus) || 'SUCCEEDED',
                paymentMethod: (donation.paymentMethod as Prisma.PaymentMethod) || 'MPESA',
                paymentReference: donation.transactionId,
                receiptImageUrl: donation.receiptImage,
                createdAt: new Date(donation.date),
            }
        });
      }

      // Migrate related impact stories
      for (const story of campaign.impactStories) {
          await prisma.impactStory.upsert({
              where: { id: story.id },
              update: {},
              create: {
                  id: story.id,
                  campaign: { connect: { id: campaign.id } },
                  author: { connect: { id: campaign.creatorId } }, // Assume creator posted
                  title: story.title,
                  content: story.summary || 'No content provided.',
                  mediaDataUri: story.mediaDataUri,
                  imageUrls: story.mediaUrl ? [story.mediaUrl] : [],
                  createdAt: new Date(story.date),
              }
          });
      }
    }
    console.log(`✅ Migrated/Verified ${campaignsStore.length} campaigns and their related data\n`);

    console.log('🎉 Data migration completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run migration if this file is executed directly
if (require.main === module) {
  migrateData().catch(console.error);
}
