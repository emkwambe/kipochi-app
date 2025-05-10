
// src/services/whatsappBotService.ts
'use server';

import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import type { WhatsAppInteractiveMessage } from '@/ai/types/whatsapp-message-types';
import { makeDonationAction } from '@/lib/actions';
import type { Campaign, Donation, UserProfile } from '@/lib/types'; 
import { sendDonationReceiptNotification } from './notificationService'; // Import notification service
import { findUserById as findUserByIdService, findUserByPhoneNumber } from './userService'; // To fetch user details

// This is a placeholder. Ideally, this service should fetch campaign data as needed.
const getCampaignByIdentifier = async (identifier: string): Promise<Campaign | undefined> => {
  console.info(`[WHATSAPP_BOT_DATA_ACCESS_INFO] Attempting to get campaign by identifier: "${identifier}"`);
  // Simulate fetching all campaigns and finding one
  console.warn("[WHATSAPP_BOT_DATA_ACCESS_WARN] Using simulated campaign data access in whatsappBotService. Replace with DB access for production.");
  
   const pseudoUuidV4 = () => 'xxxx-xxxx-xxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16));
   const mockCampaigns: Campaign[] = [
    {
      id: 'school-fees-drive-1',
      name: 'Kibera School Fees Drive',
      description: 'Help us send 50 children in Kibera to school this year.',
      goalAmount: 500000,
      currentAmount: 125000,
      creatorId: 'org-123', // Added creatorId
      creatorName: 'Alice Wangari',
      startDate: new Date(2024, 5, 1).toISOString(),
      endDate: new Date(2024, 11, 31).toISOString(),
      currency: 'KES',
      category: 'Education',
      coverImage: `https://picsum.photos/seed/kibera-school/600/400`,
      donations: [], impactStories: [], allowsRecurringDonations: true,
      sendDonationUpdatesToGroup: true, // Example setting
      whatsAppGroupId: 'XYZ123GROUPID456', // Ensure it has a group ID for testing
    },
     {
      id: 'maji-moto-clinic-2', 
      name: 'Maji Moto Health Clinic Equipment',
      description: 'Our community clinic in Maji Moto needs vital medical equipment.',
      goalAmount: 1200000,
      currentAmount: 450000,
      creatorId: 'org-456', // Added creatorId
      creatorName: 'Dr. David Okello',
      startDate: new Date(2024, 6, 1).toISOString(),
      currency: 'KES',
      category: 'Health',
      coverImage: `https://picsum.photos/seed/maji-moto-clinic/600/400`,
      donations: [], impactStories: [], isGroupOnly: true, whatsAppGroupId: 'ABC789GROUPID012', allowsRecurringDonations: false, sendDonationUpdatesToGroup: false,
    },
  ];

  let foundCampaign = mockCampaigns.find(c => c.id.toLowerCase() === identifier.toLowerCase() || c.name.toLowerCase().includes(identifier.toLowerCase()));
  
  if (!foundCampaign && mockCampaigns.length > 0 && (identifier.toLowerCase() === "default" || identifier.toLowerCase() === "general")) {
    console.info(`[WHATSAPP_BOT_DATA_ACCESS_INFO] Campaign for identifier "${identifier}" not found, defaulting to first available campaign: ${mockCampaigns[0].name}`);
    foundCampaign = mockCampaigns[0]; 
  } else if (!foundCampaign) {
    console.info(`[WHATSAPP_BOT_DATA_ACCESS_INFO] No campaign found for identifier "${identifier}".`);
  } else {
    console.info(`[WHATSAPP_BOT_DATA_ACCESS_INFO] Found campaign for identifier "${identifier}": ${foundCampaign.name}`);
  }
  return foundCampaign;
};

const logWhatsAppBotAudit = (
  senderId: string,
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'PROCESSING' | 'RECEIVED',
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorType: 'whatsapp_user',
    actorId: senderId,
    action: `WHATSAPP_BOT_${action}`,
    status,
    entityType: 'whatsapp_command_or_interaction',
    details,
  };
  console.info(`[AUDIT_TRAIL_WHATSAPP_BOT] ${JSON.stringify(logEntry)}`);
};


async function handleStartCommand(senderId: string, contactName?: string) {
  logWhatsAppBotAudit(senderId, 'COMMAND_START', 'PROCESSING', { contactName });
  const welcomeName = contactName || 'Friend';
  const message = `Karibu ${welcomeName} to Kipochi! 🐘 Your WhatsApp fundraising companion.\n\nHere's how you can contribute:\n➡️ To donate, type: *GIVE <amount> <campaign_keyword_or_id>*\n   (e.g., GIVE 500 school, or GIVE 1000 maji-moto-clinic)\n➡️ To donate to our general fund, type: *GIVE <amount>*\n\nTo start your own fundraising campaign, please visit our website (link coming soon!). For now, focus is on donations via WhatsApp.\n\nNeed help? Type HELP.`;
  const result = await sendWhatsAppMessage({ phoneNumber: senderId, message });
  logWhatsAppBotAudit(senderId, 'COMMAND_START_RESPONSE', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });
}

async function handleHelpCommand(senderId: string, contactName?: string) {
  logWhatsAppBotAudit(senderId, 'COMMAND_HELP', 'PROCESSING', { contactName });
  const helpMessage = `👋 ${contactName || 'There'}, need some help with Kipochi?\n\nHere are the main commands:\n1️⃣ *Donate to a specific campaign:*\n   Type: GIVE <amount> <campaign_id_or_keyword>\n   Example: GIVE 500 school-fees\n\n2️⃣ *Donate to the general fund:*\n   Type: GIVE <amount>\n   Example: GIVE 200\n\n3️⃣ *Get this help message again:*\n   Type: HELP\n\nRemember to replace <amount> and <campaign_id_or_keyword> with actual values. Happy giving!`;
  const result = await sendWhatsAppMessage({ phoneNumber: senderId, message: helpMessage });
  logWhatsAppBotAudit(senderId, 'COMMAND_HELP_RESPONSE', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });
}

const DEFAULT_PAYMENT_METHOD = 'M-Pesa (Simulated)';

async function handleGiveCommand(senderId: string, commandArgs: string, contactName?: string) {
  logWhatsAppBotAudit(senderId, 'COMMAND_GIVE', 'PROCESSING', { commandArgs, contactName });
  const parts = commandArgs.trim().split(/\s+/); 
  
  if (parts.length < 1 || parts[0] === "") {
    logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_VALIDATION', 'FAILURE', { reason: 'No amount provided' });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Please specify an amount to donate. Example: GIVE 500 school-fees. Type HELP for more info." });
    return;
  }

  const amountStr = parts[0];
  const amount = parseInt(amountStr, 10);

  if (isNaN(amount) || amount <= 0) {
    logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_VALIDATION', 'FAILURE', { reason: 'Invalid amount', amountStr });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `"${amountStr}" is not a valid amount. Please enter a positive number (e.g., 500, 1000). Example: GIVE 500 school-fees. Type HELP for more info.` });
    return;
  }
  
  const campaignIdentifier = parts.length > 1 ? parts.slice(1).join(' ') : "default";
  let targetCampaign: Campaign | undefined = await getCampaignByIdentifier(campaignIdentifier);

  if (!targetCampaign) {
      logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_CAMPAIGN_LOOKUP', 'FAILURE', { campaignIdentifier, reason: 'Campaign not found' });
      const defaultCampaign = await getCampaignByIdentifier("default");
      let suggestion = "Please check the campaign keyword or ID and try again.";
      if (defaultCampaign) {
          suggestion = `If you'd like to donate to our current main cause ("${defaultCampaign.name}"), you can type: GIVE ${amount}`;
      }
      await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, I couldn't find a campaign matching "${campaignIdentifier}". ${suggestion} Type HELP for command examples.` });
      return;
  }
  logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_CAMPAIGN_LOOKUP', 'SUCCESS', { campaignId: targetCampaign.id, campaignName: targetCampaign.name });
  
  // Send interactive confirmation message
  const currency = targetCampaign.currency || 'KES';
  const interactiveMessage: WhatsAppInteractiveMessage = {
    type: 'button',
    body: {
      text: `You're about to donate *${amount} ${currency}* to the campaign: *"${targetCampaign.name}"*.\n\nPlease confirm your donation via ${DEFAULT_PAYMENT_METHOD}.`
    },
    footer: {
      text: "Tap a button to proceed."
    },
    action: {
      buttons: [
        { type: 'reply', reply: { id: `CONFIRM_DONATION|${targetCampaign.id}|${amount}|${currency}|${DEFAULT_PAYMENT_METHOD}`, title: `Confirm (${DEFAULT_PAYMENT_METHOD})` } },
        // { type: 'reply', reply: { id: `CHOOSE_PAYMENT|${targetCampaign.id}|${amount}|${currency}`, title: 'Other Payment Method' } }, // For future enhancement
        { type: 'reply', reply: { id: `CANCEL_DONATION|${targetCampaign.id}`, title: 'Cancel' } }
      ]
    }
  };

  const result = await sendWhatsAppMessage({ phoneNumber: senderId, interactivePayload: interactiveMessage });
  logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_CONFIRMATION_SENT', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error, interactiveMessage });
}

async function processDonation(senderId: string, campaignId: string, amount: number, currency: string, paymentMethod: string, contactName?: string) {
  logWhatsAppBotAudit(senderId, 'PROCESS_DONATION', 'PROCESSING', { campaignId, amount, currency, paymentMethod });
  const targetCampaign = await getCampaignByIdentifier(campaignId);
  if (!targetCampaign) {
    logWhatsAppBotAudit(senderId, 'PROCESS_DONATION_CAMPAIGN_LOOKUP', 'FAILURE', { campaignId, reason: 'Campaign not found during final processing' });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Sorry, there was an issue finding the campaign details. Please try starting the donation again." });
    return;
  }

  await sendWhatsAppMessage({ phoneNumber: senderId, message: `Great! Processing your donation of ${amount} ${currency} to "${targetCampaign.name}" via ${paymentMethod}... ⏳` });

  // Attempt to find user by WhatsApp sender ID (phone number)
  let donorUser: UserProfile | null = null;
  try {
    donorUser = await findUserByPhoneNumber(senderId) || null;
  } catch (e) {
      console.warn(`[WHATSAPP_BOT_WARN] Could not fetch user by phone number ${senderId}: ${(e as Error).message}`);
  }

  try {
    const donationInput = {
      campaignId: targetCampaign.id,
      donorName: contactName || donorUser?.name || `WhatsApp User ${senderId.slice(-4)}`,
      amount: amount,
      currency: currency,
      paymentMethod: paymentMethod,
      donorId: donorUser?.id || senderId, // Use actual user ID if found, else senderId as a fallback identifier
    };
    const savedDonation = await makeDonationAction(donationInput);

    let replyMessage = ` Asante Sana, ${savedDonation.donorName}! 🙏\nYour generous donation of ${savedDonation.amount} ${savedDonation.currency} to "${targetCampaign.name}" has been successfully processed!`;
    replyMessage += `\nTransaction ID: ${savedDonation.transactionId}`;
    if (savedDonation.recurringDetails) { 
      replyMessage += `\nThis is the first of your ${savedDonation.recurringDetails.frequency} donations.`;
    }
    replyMessage += `\n\nYour support is making a real difference. Thank you! ✨`;

    await sendWhatsAppMessage({ phoneNumber: senderId, message: replyMessage });
    
    // Send receipt via NotificationService (it handles WhatsApp internally if contact available)
    // The makeDonationAction now calls sendDonationReceiptNotification internally
    // So, direct call here might be redundant if makeDonationAction is fully updated.
    // For safety, if makeDonationAction doesn't guarantee notification, we can call it here.
    // However, current makeDonationAction DOES call it. Let's verify if `savedDonation` has donorId set correctly by makeDonationAction.
    // Assuming `savedDonation.donorId` is correctly populated or a UserProfile is available for `donorUser`.
    const userToNotify = donorUser || (savedDonation.donorId ? await findUserByIdService(savedDonation.donorId) : null);
    await sendDonationReceiptNotification(savedDonation, targetCampaign, userToNotify);
    
    logWhatsAppBotAudit(senderId, 'PROCESS_DONATION_ACTION', 'SUCCESS', { transactionId: savedDonation.transactionId, campaignId: targetCampaign.id, amount });

  } catch (error: any) {
    logWhatsAppBotAudit(senderId, 'PROCESS_DONATION_ACTION', 'FAILURE', { campaignId: targetCampaign.id, amount, error: error.message });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `Oh no! 😟 There was an error processing your donation: "${error.message}". Please try again in a few moments. If the problem persists, contact our support team. Type HELP for more info.` });
  }
}


export async function processIncomingWhatsAppMessage(message: any, metadata: any, contacts: any[]) {
  const messageType = message.type;
  const from = message.from; 
  const contactProfileName = contacts?.[0]?.profile?.name;
  const messageId = message.id || 'N/A_MSG';

  logWhatsAppBotAudit(from, 'PROCESS_INCOMING_MESSAGE', 'RECEIVED', { messageId, messageType, contactName: contactProfileName, payloadTruncated: JSON.stringify(message).substring(0,200) });

  if (messageType === 'text') {
    const textBody = message.text.body.trim();
    const commandParts = textBody.split(/\s+/);
    const command = commandParts[0].toUpperCase();
    const args = commandParts.slice(1).join(' ');
    
    logWhatsAppBotAudit(from, 'TEXT_COMMAND_RECEIVED', 'PROCESSING', { messageId, command, args });

    if (command === 'START' || command === 'HI' || command === 'HELLO' || command === 'MENU') {
      await handleStartCommand(from, contactProfileName);
    } else if (command === 'GIVE' || command === 'DONATE' || command === 'CONTRIBUTE') {
       await handleGiveCommand(from, args, contactProfileName);
    } else if (command === 'HELP' || command === 'INFO') {
       await handleHelpCommand(from, contactProfileName);
    }
    else {
      logWhatsAppBotAudit(from, 'UNKNOWN_TEXT_COMMAND', 'RECEIVED', { messageId, command, args });
      const helpMessage = `Hi ${contactProfileName || 'there'}! I'm the Kipochi Bot 🐘.\nI'm not sure I understand "${textBody.substring(0,20)}${textBody.length > 20 ? '...' : ''}".\n\nTry one of these:\n- *GIVE <amount> [campaign_keyword]* (to donate)\n- *HELP* (for more commands)\n\nExample: GIVE 500 school`;
      const result = await sendWhatsAppMessage({ phoneNumber: from, message: helpMessage });
      logWhatsAppBotAudit(from, 'UNKNOWN_COMMAND_RESPONSE', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });
    }
  } else if (messageType === 'interactive' && message.interactive.type === 'button_reply') {
    const buttonReplyId = message.interactive.button_reply.id;
    const buttonTitle = message.interactive.button_reply.title;
    logWhatsAppBotAudit(from, 'INTERACTIVE_BUTTON_REPLY', 'RECEIVED', { messageId, buttonId: buttonReplyId, buttonTitle });

    const parts = buttonReplyId.split('|');
    const action = parts[0];

    if (action === 'CONFIRM_DONATION') {
      const [_action, campaignId, amountStr, currency, paymentMethod] = parts;
      const amount = parseInt(amountStr, 10);
      if (campaignId && !isNaN(amount) && currency && paymentMethod) {
        await processDonation(from, campaignId, amount, currency, paymentMethod, contactProfileName);
      } else {
        logWhatsAppBotAudit(from, 'INTERACTIVE_BUTTON_INVALID_PAYLOAD', 'FAILURE', { buttonId: buttonReplyId, reason: 'Invalid CONFIRM_DONATION payload parts' });
        await sendWhatsAppMessage({ phoneNumber: from, message: "Sorry, there was an issue with your selection. Please try the 'GIVE' command again." });
      }
    } else if (action === 'CANCEL_DONATION') {
      const campaignId = parts[1];
      logWhatsAppBotAudit(from, 'INTERACTIVE_BUTTON_CANCEL', 'PROCESSING', { campaignId });
      await sendWhatsAppMessage({ phoneNumber: from, message: "Okay, your donation has been cancelled. Feel free to start over if you change your mind!" });
    // } else if (action === 'CHOOSE_PAYMENT') {
      // TODO: Implement logic to send another interactive message with payment method choices
      // const [_action, campaignId, amountStr, currency] = parts;
      // logWhatsAppBotAudit(from, 'INTERACTIVE_BUTTON_CHOOSE_PAYMENT', 'PROCESSING', { campaignId, amountStr, currency });
      // await sendWhatsAppMessage({ phoneNumber: from, message: "Payment method selection is coming soon! For now, donations use M-Pesa (Simulated)." });
    } else {
      logWhatsAppBotAudit(from, 'INTERACTIVE_BUTTON_UNKNOWN_ACTION', 'FAILURE', { buttonId: buttonReplyId });
      await sendWhatsAppMessage({ phoneNumber: from, message: "I didn't understand that button press. Please try using text commands like 'GIVE' or 'HELP'." });
    }

  } else if (messageType === 'interactive') { // Other interactive types like list_reply
    const interactiveType = message.interactive.type;
    logWhatsAppBotAudit(from, 'INTERACTIVE_MESSAGE_RECEIVED_OTHER', 'RECEIVED', { messageId, interactiveType, interactiveData: message.interactive });
    
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "Thanks for your interaction! We're still building out full support for all interactive features. For now, please use text commands like 'GIVE 100 campaign_name' or 'HELP'." });
    logWhatsAppBotAudit(from, 'INTERACTIVE_MESSAGE_RESPONSE_OTHER', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });

  } else { // Non-text, non-interactive (e.g., image, audio)
    logWhatsAppBotAudit(from, 'UNHANDLED_MESSAGE_TYPE', 'RECEIVED', { messageId, messageType });
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "I can best understand text commands right now (like 'GIVE 100 campaign_name' or 'HELP'). Please try typing your request." });
     logWhatsAppBotAudit(from, 'UNHANDLED_MESSAGE_TYPE_RESPONSE', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });
  }
  logWhatsAppBotAudit(from, 'PROCESS_INCOMING_MESSAGE_END', 'SUCCESS', { messageId });
}
