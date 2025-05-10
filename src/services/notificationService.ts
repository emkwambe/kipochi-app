// src/services/notificationService.ts
'use server';

import type { Campaign, Donation, ImpactStory, UserProfile } from '@/lib/types';
import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import { sendSms } from './smsService'; // Mocked
import { sendEmail } from './emailService'; // Mocked
import { findUserById } from './userService'; // To get contact details

const logNotificationServiceAudit = (
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'ATTEMPTED' | 'SKIPPED',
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

interface RecipientContactDetails {
  whatsapp?: string; // Phone number for WhatsApp
  email?: string;
  sms?: string; // Phone number for SMS
}

/**
 * Sends a donation receipt notification through available channels.
 */
export async function sendDonationReceiptNotification(
  donation: Donation,
  campaign: Campaign,
  user?: UserProfile | null // Registered user, if available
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
    // Assuming WhatsApp number is same as registered phone number for simplicity
    // In a real app, user might have a separate WhatsApp number or opt-in preference
    recipientDetails.whatsapp = user.phoneNumber;
  } else {
    // If anonymous donor, we might only have WhatsApp if donation came via bot
    // Or, if web form collected a WA number explicitly for receipt
    // For now, if no user, we rely on donation.donorId if it implies a WA number (e.g. from bot)
    // This logic needs refinement based on how donor contact info is captured for anonymous web donations.
    if (donation.paymentMethod?.toLowerCase().includes('whatsapp') && donation.donorId) { // donorId might be the WhatsApp sender ID
         recipientDetails.whatsapp = donation.donorId;
    }
  }

  const baseMessage = `Thank you, ${donation.donorName}, for your generous donation of ${donation.amount} ${donation.currency || 'KES'} to "${campaign.name}"! Your Transaction ID: ${donation.transactionId}.`;

  // Send via WhatsApp
  if (recipientDetails.whatsapp) {
    let whatsappMessage = `${baseMessage}\n\nWe've attached your receipt.`;
    if (donation.recurringDetails && donation.recurringDetails.status === 'active') {
      whatsappMessage += `\nThis is the first of your ${donation.recurringDetails.frequency} recurring donations. Next one is on ${new Date(donation.recurringDetails.nextDonationDate || Date.now()).toLocaleDateString()}.`;
    }

    const whatsAppSent = await sendWhatsAppMessage({
      phoneNumber: recipientDetails.whatsapp,
      message: whatsappMessage,
      mediaDataUri: donation.receiptImage, // Send receipt image if available
    });
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_WHATSAPP', whatsAppSent.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, recipient: recipientDetails.whatsapp, error: whatsAppSent.error });
  } else {
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_WHATSAPP', 'SKIPPED', { ...actionDetails, reason: 'No WhatsApp contact' });
  }

  // Send via Email (Mocked)
  if (recipientDetails.email) {
    const emailSubject = `Your Donation Receipt for ${campaign.name}`;
    let emailBody = `<p>${baseMessage}</p><p>Thank you for your support!</p>`;
    if (donation.receiptImage) {
      // In a real email, you might attach the image or link to it.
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

  // Send via SMS (Mocked)
  if (recipientDetails.sms) {
    let smsMessage = `${baseMessage.substring(0, 120)}... Details sent to other channels. Kipochi.`; // Keep SMS brief
    const smsSent = await sendSms(recipientDetails.sms, smsMessage);
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_SMS', smsSent.success ? 'SUCCESS' : 'FAILURE', { ...actionDetails, recipient: recipientDetails.sms, error: smsSent.error });
  } else {
    logNotificationServiceAudit('SEND_DONATION_RECEIPT_SMS', 'SKIPPED', { ...actionDetails, reason: 'No SMS contact' });
  }
}

/**
 * Sends a campaign update notification.
 */
export async function sendCampaignUpdateNotification(
  campaign: Campaign,
  updateDetails: { title: string; summary?: string; mediaDataUri?: string },
  target: { whatsappGroupId?: string; /* emailList?: string[]; smsList?: string[] */ } // Future: target specific user lists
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

  // Send to WhatsApp Group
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

  // Placeholder for Email list sending
  // if (target.emailList && target.emailList.length > 0) {
  //   logNotificationServiceAudit('SEND_CAMPAIGN_UPDATE_EMAIL_LIST', 'SKIPPED', { ...actionDetails, reason: 'Email list sending not implemented' });
  // }

  // Placeholder for SMS list sending
  // if (target.smsList && target.smsList.length > 0) {
  //   logNotificationServiceAudit('SEND_CAMPAIGN_UPDATE_SMS_LIST', 'SKIPPED', { ...actionDetails, reason: 'SMS list sending not implemented' });
  // }
}

/**
 * Sends a reminder notification.
 * This is a placeholder; actual reminder logic (scheduling, triggers) is complex.
 */
export async function sendReminderNotification(
  reminderType: 'recurring_donation_due' | 'campaign_ending_soon',
  details: { campaignName: string; donorName?: string; amount?: number; currency?: string; nextDonationDate?: string; campaignEndDate?: string; },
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
  } else {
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

/**
 * Sends a notification when a new campaign is created, primarily to a WhatsApp group if configured.
 */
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

  // Potentially send email to admin/organizer or a mailing list
  // logNotificationServiceAudit('SEND_NEW_CAMPAIGN_NOTIFICATION_EMAIL', 'SKIPPED', { ...actionDetails, reason: 'Email notification for new campaign not implemented' });
}
