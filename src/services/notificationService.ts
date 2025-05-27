
// src/services/notificationService.ts
'use server';

import type { Campaign, Donation, ImpactStory, UserProfile, Pledge } from '@/lib/types';
import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import { sendSms } from './smsService'; // Mocked
import { sendEmail } from './emailService'; // Mocked
import { findUserById as findUserByIdService, findUserByPhoneNumber } from './userService'; 
import { getCampaignByIdService } from './campaignService';
import { KAFKA_TOPIC_PAYMENT_EVENTS, KAFKA_TOPIC_CAMPAIGN_EVENTS, createKafkaConsumer } from '@/lib/messageBroker';
import type { EachMessageHandler } from 'kafkajs';
import { format } from 'date-fns';

const logNotificationServiceAudit = (
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'ATTEMPTED' | 'SKIPPED' | 'PROCESSING',
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorType: 'system_service',
    actorId: 'NotificationService',
    action: `NOTIFICATION_SERVICE_${action}`,
    status,
    details,
  };
  console.info(`[AUDIT_TRAIL_SERVICE] ${JSON.stringify(logEntry)}`);
};

export interface RecipientContactDetails {
  whatsapp?: string; 
  email?: string;
  sms?: string; 
}

export async function sendDonationReceiptNotification(
  donation: Donation,
  campaign: Campaign,
  user?: UserProfile | null 
): Promise<void> {
  const actionDetails = {
    donationId: donation.id,
    campaignId: campaign.id,
    donorName: donation.donorName,
    userId: user?.id,
  };
  logNotificationServiceAudit('SEND_DONATION_RECEIPT_ATTEMPT', 'ATTEMPTED', actionDetails);

  let recipientDetails: RecipientContactDetails = {};

  if (user) {
    recipientDetails.email = user.email;
    recipientDetails.sms = user.phoneNumber;
    recipientDetails.whatsapp = user.phoneNumber;
  } else if (donation.donorId) { // If donation has a donorId (could be WA phone number from bot context)
      const potentialUserByPhone = await findUserByPhoneNumber(donation.donorId);
      if(potentialUserByPhone) {
        recipientDetails.email = potentialUserByPhone.email;
        recipientDetails.sms = potentialUserByPhone.phoneNumber;
        recipientDetails.whatsapp = potentialUserByPhone.phoneNumber;
      } else {
        // Assume donorId IS the WhatsApp number if no user profile is found
        recipientDetails.whatsapp = donation.donorId;
      }
  }


  const baseMessage = `Thank you, ${donation.donorName}, for your generous donation of ${donation.amount} ${donation.currency || 'KES'} to "${campaign.name}"! Your Transaction ID: ${donation.transactionId}.`;

  if (recipientDetails.whatsapp) {
    let whatsappMessage = `${baseMessage}\n\nWe've attached your receipt.`;
    if (donation.recurringDetails && donation.recurringDetails.status === 'active') {
      whatsappMessage += `\nThis is the first of your ${donation.recurringDetails.frequency} recurring donations. Next one is on ${new Date(donation.recurringDetails.nextDonationDate || Date.now()).toLocaleDateString()}.`;
    }
    const whatsAppSent = await sendWhatsAppMessage({
      phoneNumber: recipientDetails.whatsapp,
      message: whatsappMessage,
      mediaDataUri: donation.receiptImage, 
    });
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_WHATSAPP', whatsAppSent.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, recipient: recipientDetails.whatsapp, error: whatsAppSent.error });
  } else {
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_WHATSAPP', 'SKIPPED', { ...actionDetails, reason: 'No WhatsApp contact' });
  }

  if (recipientDetails.email) {
    const emailSubject = `Your Donation Receipt for ${campaign.name}`;
    let emailBody = `<p>${baseMessage}</p><p>Thank you for your support!</p>`;
    if (donation.receiptImage) {
      emailBody += `<p>Your receipt image is being processed (simulated attachment/link).</p><img src="${donation.receiptImage}" alt="Donation Receipt" style="max-width: 300px;" />`;
    }
     if (donation.recurringDetails && donation.recurringDetails.status === 'active') {
      emailBody += `<p>This is the first of your ${donation.recurringDetails.frequency} recurring donations. Your next donation is scheduled for ${new Date(donation.recurringDetails.nextDonationDate || Date.now()).toLocaleDateString()}.</p>`;
    }
    const emailSent = await sendEmail(recipientDetails.email, emailSubject, emailBody);
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_EMAIL', emailSent.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, recipient: recipientDetails.email, error: emailSent.error });
  } else {
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_EMAIL', 'SKIPPED', { ...actionDetails, reason: 'No Email contact' });
  }

  if (recipientDetails.sms) {
    let smsMessage = `${baseMessage.substring(0, 120)}... Details sent to other channels. Kipochi.`; 
    const smsSent = await sendSms(recipientDetails.sms, smsMessage);
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_SMS', smsSent.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, recipient: recipientDetails.sms, error: smsSent.error });
  } else {
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_SMS', 'SKIPPED', { ...actionDetails, reason: 'No SMS contact' });
  }
}

export async function sendCampaignUpdateNotification(
  campaign: Campaign,
  updateDetails: { title: string; summary?: string; mediaDataUri?: string },
  target: { whatsappGroupId?: string; } 
): Promise<void> {
  const actionDetails = { campaignId: campaign.id, updateTitle: updateDetails.title, target };
  logNotificationServiceAudit('SEND_CAMPAIGN_UPDATE_ATTEMPT', 'ATTEMPTED', actionDetails);

  let message = `📢 Update for "${campaign.name}"!\n\nTitle: ${updateDetails.title}`;
  if (updateDetails.summary) {
    message += `\nSummary: ${updateDetails.summary}`;
  }
  if (updateDetails.mediaDataUri) {
    message += `\n(Includes an image/video update)`;
  }
  message += `\n\nCheck the campaign page for more details!`;

  if (target.whatsappGroupId) {
    const result = await sendWhatsAppMessage({
      phoneNumber: target.whatsappGroupId,
      message: message,
      mediaDataUri: updateDetails.mediaDataUri,
    });
    logNotificationServiceAudit('SEND_CAMPAIGN_UPDATE_WHATSAPP_GROUP', result.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, error: result.error });
  } else {
     logNotificationServiceAudit('SEND_CAMPAIGN_UPDATE_WHATSAPP_GROUP', 'SKIPPED', { ...actionDetails, reason: 'No WhatsApp Group ID' });
  }
}

export async function sendReminderNotification(
  reminderType: 'recurring_donation_due' | 'campaign_ending_soon' | 'pledge_due',
  details: { 
    campaignName: string; 
    donorName?: string; 
    amount?: number; 
    currency?: string; 
    nextDonationDate?: string; 
    campaignEndDate?: string;
    // Pledge specific
    pledgeDate?: string;
    expectedFulfilmentDate?: string;
    campaignKeywordOrId?: string; // For pledge fulfillment instruction
  },
  recipient: RecipientContactDetails
): Promise<void> {
  const actionDetails = { reminderType, details, recipient };
  logNotificationServiceAudit('SEND_REMINDER_ATTEMPT', 'ATTEMPTED', actionDetails);

  let messageSubject = '';
  let messageBody = '';

  if (reminderType === 'recurring_donation_due') {
    messageSubject = `Reminder: Your Recurring Donation for ${details.campaignName}`;
    messageBody = `Hi ${details.donorName || 'Donor'},\n\nThis is a friendly reminder that your recurring donation of ${details.amount} ${details.currency || 'KES'} for "${details.campaignName}" is due on ${details.nextDonationDate ? new Date(details.nextDonationDate).toLocaleDateString() : 'the scheduled date'}.\n\nThank you for your continued support!`;
  } else if (reminderType === 'campaign_ending_soon') {
    messageSubject = `Reminder: Campaign "${details.campaignName}" is Ending Soon!`;
    messageBody = `Hi ${details.donorName || 'Supporter'},\n\nThe campaign "${details.campaignName}" is ending on ${details.campaignEndDate ? new Date(details.campaignEndDate).toLocaleDateString() : 'its scheduled end date'}. There's still time to contribute!\n\nThank you!`;
  } else if (reminderType === 'pledge_due') {
    messageSubject = `Friendly Reminder: Your Pledge for ${details.campaignName}`;
    let fulfillmentDateInfo = '';
    if (details.expectedFulfilmentDate) {
      fulfillmentDateInfo = `It was expected by ${format(new Date(details.expectedFulfilmentDate), 'MMMM d, yyyy')}. `;
    } else if (details.pledgeDate) {
      fulfillmentDateInfo = `You made this pledge on ${format(new Date(details.pledgeDate), 'MMMM d, yyyy')}. `;
    }
    messageBody = `Hi ${details.donorName || 'Friend'},\n\nThis is a friendly reminder about your pledge of ${details.amount} ${details.currency || 'KES'} for the "${details.campaignName}" campaign. ${fulfillmentDateInfo}\n\nYou can fulfill your pledge now by replying to this group: GIVE ${details.amount} ${details.campaignKeywordOrId || details.campaignName}\n\nYour support is greatly appreciated!\nThe Kipochi Team`;
  }
  else {
    logNotificationServiceAudit('SEND_REMINDER', 'FAILURE', { ...actionDetails, reason: 'Unknown reminder type' });
    return;
  }

  if (recipient.whatsapp) {
    const result = await sendWhatsAppMessage({ phoneNumber: recipient.whatsapp, message: messageBody });
    logNotificationServiceAudit('SEND_REMINDER_WHATSAPP', result.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, type: reminderType, error: result.error });
  }
  if (recipient.email) {
    const result = await sendEmail(recipient.email, messageSubject, messageBody);
    logNotificationServiceAudit('SEND_REMINDER_EMAIL', result.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, type: reminderType, error: result.error });
  }
  if (recipient.sms) {
    const result = await sendSms(recipient.sms, messageBody.substring(0,150) + '...');
    logNotificationServiceAudit('SEND_REMINDER_SMS', result.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, type: reminderType, error: result.error });
  }
}

export async function sendNewCampaignNotification(
  campaign: Campaign
): Promise<void> {
  const actionDetails = { campaignId: campaign.id, campaignName: campaign.name };
  logNotificationServiceAudit('SEND_NEW_CAMPAIGN_NOTIFICATION_ATTEMPT', 'ATTEMPTED', actionDetails);

  if (campaign.isGroupOnly && campaign.whatsAppGroupId) {
    const message = `Salaam! A new Kipochi fundraising campaign "${campaign.name}" has been set up for this group. Let's make it a success! 🎉\nGoal: ${campaign.goalAmount} ${campaign.currency || 'KES'}\nPurpose: ${campaign.description.substring(0,100)}...`;
    
    const result = await sendWhatsAppMessage({
      phoneNumber: campaign.whatsAppGroupId,
      message: message,
    });
    logNotificationServiceAudit('SEND_NEW_CAMPAIGN_NOTIFICATION_WHATSAPP', result.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, groupId: campaign.whatsAppGroupId, error: result.error });
  } else {
    logNotificationServiceAudit('SEND_NEW_CAMPAIGN_NOTIFICATION_WHATSAPP', 'SKIPPED', { ...actionDetails, reason: 'Not a group-only campaign or no WhatsApp Group ID' });
  }
}


// --- Event Consumers (Conceptual) ---

// Handler for Payment Events
const handlePaymentEvent: EachMessageHandler = async ({ topic, partition, message }) => {
  logNotificationServiceAudit('KAFKA_PAYMENT_EVENT_RECEIVED', 'PROCESSING', { topic, partition, offset: message.offset });
  try {
    if (!message.value) {
        logNotificationServiceAudit('KAFKA_PAYMENT_EVENT_HANDLER', 'FAILURE', { reason: 'Empty message value' });
        return;
    }
    const eventData = JSON.parse(message.value.toString());
    logNotificationServiceAudit('KAFKA_PAYMENT_EVENT_PARSED', 'PROCESSING', { eventType: eventData.eventType, donationId: eventData.payload?.donationId });

    if (eventData.eventType === 'PaymentSucceeded' || eventData.eventType === 'PaymentConfirmed') {
      const { donationId, campaignId, donorId } = eventData.payload;
      const donationDetails = eventData.payload as Donation; // Assuming payload structure matches Donation
      
      if (!donationId || !campaignId) {
         logNotificationServiceAudit('KAFKA_PAYMENT_EVENT_HANDLER', 'FAILURE', { eventType: eventData.eventType, reason: 'Missing donationId or campaignId' });
         return;
      }

      const campaign = await getCampaignByIdService(campaignId);
      if (!campaign) {
        logNotificationServiceAudit('KAFKA_PAYMENT_EVENT_HANDLER', 'FAILURE', { eventType: eventData.eventType, donationId, campaignId, reason: 'Campaign not found for notification' });
        return;
      }

      let userProfile: UserProfile | null = null;
      if (donorId) {
        userProfile = await findUserByIdService(donorId);
      }
      
      await sendDonationReceiptNotification(donationDetails, campaign, userProfile);
      logNotificationServiceAudit('KAFKA_PAYMENT_EVENT_HANDLER', 'SUCCESS', { eventType: eventData.eventType, donationId });
    }
    // Handle other payment event types if needed (e.g., PaymentFailed, RefundProcessed)
  } catch (error: any) {
    logNotificationServiceAudit('KAFKA_PAYMENT_EVENT_HANDLER', 'FAILURE', { error: error.message, originalMessage: message.value?.toString() });
  }
};

// Handler for Campaign Events
const handleCampaignEvent: EachMessageHandler = async ({ topic, partition, message }) => {
  logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_RECEIVED', 'PROCESSING', { topic, partition, offset: message.offset });
   try {
    if (!message.value) {
        logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_HANDLER', 'FAILURE', { reason: 'Empty message value' });
        return;
    }
    const eventData = JSON.parse(message.value.toString());
    logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_PARSED', 'PROCESSING', { eventType: eventData.eventType, campaignId: eventData.payload?.campaignId });

    if (eventData.eventType === 'CampaignCreated') {
      const campaignDetails = eventData.payload as Campaign; // Assuming payload matches Campaign structure
      if (!campaignDetails || !campaignDetails.id) {
        logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_HANDLER', 'FAILURE', {eventType: eventData.eventType, reason: 'Missing campaignDetails or campaignId'});
        return;
      }
      await sendNewCampaignNotification(campaignDetails);
      logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_HANDLER', 'SUCCESS', { eventType: eventData.eventType, campaignId: campaignDetails.id });
    } else if (eventData.eventType === 'ImpactStoryAdded') {
      const { campaignId, title, summary, mediaUrl } = eventData.payload;
       const mediaDataUri = eventData.payload.mediaDataUri || mediaUrl; // Prefer data URI if present
      if (!campaignId || !title) {
          logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_HANDLER', 'FAILURE', {eventType: eventData.eventType, reason: 'Missing campaignId or title for impact story'});
          return;
      }
      const campaign = await getCampaignByIdService(campaignId);
      if (campaign && campaign.isGroupOnly && campaign.whatsAppGroupId) {
        await sendCampaignUpdateNotification(
          campaign,
          { title, summary, mediaDataUri },
          { whatsappGroupId: campaign.whatsAppGroupId }
        );
      }
       logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_HANDLER', 'SUCCESS', { eventType: eventData.eventType, campaignId });
    }
    // Handle other campaign event types (CampaignUpdated, CampaignGoalReached, etc.)
  } catch (error: any) {
    logNotificationServiceAudit('KAFKA_CAMPAIGN_EVENT_HANDLER', 'FAILURE', { error: error.message, originalMessage: message.value?.toString() });
  }
};


// Initialize Consumers (conceptual - this would run in a worker process)
// async function startNotificationConsumers() {
//   console.log("[NOTIFICATION_SERVICE_INFO] Initializing Kafka consumers for notifications...");
//   const paymentConsumer = await createKafkaConsumer('notification-service-payments-group');
//   if (paymentConsumer) {
//     await paymentConsumer.subscribe({ topic: KAFKA_TOPIC_PAYMENT_EVENTS, fromBeginning: false }); // false: only new messages
//     await paymentConsumer.run({ eachMessage: handlePaymentEvent });
//   } else {
//      console.error("[NOTIFICATION_SERVICE_ERROR] Failed to start Kafka consumer for payment events.");
//   }

//   const campaignConsumer = await createKafkaConsumer('notification-service-campaigns-group');
//   if (campaignConsumer) {
//     await campaignConsumer.subscribe({ topic: KAFKA_TOPIC_CAMPAIGN_EVENTS, fromBeginning: false });
//     await campaignConsumer.run({ eachMessage: handleCampaignEvent });
//   } else {
//     console.error("[NOTIFICATION_SERVICE_ERROR] Failed to start Kafka consumer for campaign events.");
//   }
// }

// // Call this function when your application/worker starts
// if (process.env.RUN_KAFKA_CONSUMERS === 'true') { // Control via env var
//    startNotificationConsumers().catch(console.error);
// }
```