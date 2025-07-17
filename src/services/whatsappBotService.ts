

// src/services/whatsappBotService.ts

import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import type { WhatsAppInteractiveMessage } from '@/ai/types/whatsapp-message-types';
import { makeDonationAction, makePledgeAction } from '@/lib/actions'; // Added makePledgeAction
import type { Campaign, Donation, UserProfile, Pledge } from '@/lib/types'; 
import { sendDonationReceiptNotification } from './notificationService'; 
import { userService } from './userService'; 
import { campaignService } from './campaignService';
import { format } from 'date-fns';

// This is a placeholder. Ideally, this service should fetch campaign data as needed.
const getCampaignByIdentifier = async (identifier: string): Promise<Campaign | undefined> => {
  console.info(`[WHATSAPP_BOT_DATA_ACCESS_INFO] Attempting to get campaign by identifier: "${identifier}"`);
    
  // Use the campaignsStore from campaignService by calling the service function
  const mockCampaigns: Campaign[] = await campaignService.getAll();

  let foundCampaign = mockCampaigns.find(c => 
    c.id.toLowerCase() === identifier.toLowerCase() || 
    c.name.toLowerCase().includes(identifier.toLowerCase()) ||
    (c.category && c.category.toLowerCase().includes(identifier.toLowerCase())) // Allow matching by category as a keyword
  );
  
  if (!foundCampaign && mockCampaigns.length > 0 && (identifier.toLowerCase() === "default" || identifier.toLowerCase() === "general")) {
    console.info(`[WHATSAPP_BOT_DATA_ACCESS_INFO] Campaign for identifier "${identifier}" not found, defaulting to first available active campaign: ${mockCampaigns.find(c => c.status === 'active')?.name || mockCampaigns[0].name}`);
    foundCampaign = mockCampaigns.find(c => c.status === 'active') || mockCampaigns[0]; 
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
  const message = `Karibu ${welcomeName} to Kipochi! 🐘 Your WhatsApp fundraising companion.\n\nHere's how you can interact:\n➡️ To donate, type: *GIVE <amount> [campaign_keyword_or_id]*\n   (e.g., GIVE 500 school, or GIVE 1000 maji-moto)\n➡️ To pledge an amount, type: *PLEDGE <amount> [campaign_keyword_or_id]*\n   (e.g., PLEDGE 200 wedding)\n➡️ To get a campaign's status, type: *STATUS [campaign_keyword_or_id]*\n   (e.g., STATUS school)\n\nTo start your own fundraising campaign, please visit our website (link coming soon!).\n\nNeed help? Type HELP.`;
  const result = await sendWhatsAppMessage({ phoneNumber: senderId, message });
  logWhatsAppBotAudit(senderId, 'COMMAND_START_RESPONSE', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });
}

async function handleHelpCommand(senderId: string, contactName?: string) {
  logWhatsAppBotAudit(senderId, 'COMMAND_HELP', 'PROCESSING', { contactName });
  const helpMessage = `👋 ${contactName || 'There'}, need some help with Kipochi?\n\nHere are the main commands:\n1️⃣ *Donate to a specific campaign:*\n   Type: GIVE <amount> <campaign_id_or_keyword>\n   Example: GIVE 500 school-fees\n\n2️⃣ *Pledge an amount for a campaign:*\n   Type: PLEDGE <amount> <campaign_id_or_keyword>\n   Example: PLEDGE 200 wedding-fund\n\n3️⃣ *Get a campaign status update:*\n   Type: STATUS <campaign_id_or_keyword>\n   Example: STATUS school-fees\n\n4️⃣ *Donate to the general fund:*\n   Type: GIVE <amount>\n   Example: GIVE 200\n\n5️⃣ *Get this help message again:*\n   Type: HELP\n\nRemember to replace <amount> and <campaign_id_or_keyword> with actual values. Happy giving!`;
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
  let targetCampaign: Campaign | undefined | null = await getCampaignByIdentifier(campaignIdentifier);

  if (!targetCampaign || targetCampaign.status !== 'active') {
      const notFoundReason = !targetCampaign ? 'Campaign not found' : `Campaign "${targetCampaign.name}" is not active (status: ${targetCampaign.status}).`;
      logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_CAMPAIGN_LOOKUP', 'FAILURE', { campaignIdentifier, reason: notFoundReason });
      
      let suggestion = "Please check the campaign keyword or ID and try again, or ensure the campaign is currently active.";
      if (targetCampaign && targetCampaign.status !== 'active') {
        suggestion = `The campaign "${targetCampaign.name}" is currently ${targetCampaign.status} and not accepting donations.`;
      } else {
        const defaultCampaign = await getCampaignByIdentifier("default");
        if (defaultCampaign && defaultCampaign.status === 'active') {
            suggestion = `If you'd like to donate to our current main cause ("${defaultCampaign.name}"), you can type: GIVE ${amount}`;
        }
      }
      await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, I couldn't proceed with campaign "${campaignIdentifier}". ${suggestion} Type HELP for command examples.` });
      return;
  }
  logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_CAMPAIGN_LOOKUP', 'SUCCESS', { campaignId: targetCampaign.id, campaignName: targetCampaign.name });
  
  const currency = targetCampaign.currency || 'KES';
  const interactiveMessage: WhatsAppInteractiveMessage = {
    type: 'button',
    header: {
      type: 'text',
      text: `Confirm Donation to "${targetCampaign.name}"`
    },
    body: {
      text: `You are about to donate *${amount} ${currency}*.\n\nThis will be processed via ${DEFAULT_PAYMENT_METHOD}.`
    },
    footer: {
      text: "Tap a button to proceed or cancel."
    },
    action: {
      buttons: [
        { type: 'reply', reply: { id: `CONFIRM_DONATION|${targetCampaign.id}|${amount}|${currency}|${DEFAULT_PAYMENT_METHOD}`, title: `Confirm (${amount} ${currency})` } },
        { type: 'reply', reply: { id: `CANCEL_DONATION|${targetCampaign.id}`, title: 'Cancel' } }
      ]
    }
  };

  const result = await sendWhatsAppMessage({ phoneNumber: senderId, interactivePayload: interactiveMessage });
  logWhatsAppBotAudit(senderId, 'COMMAND_GIVE_CONFIRMATION_SENT', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error, interactiveMessage });
}

async function handlePledgeCommand(senderId: string, commandArgs: string, contactName?: string) {
  logWhatsAppBotAudit(senderId, 'COMMAND_PLEDGE', 'PROCESSING', { commandArgs, contactName });
  const parts = commandArgs.trim().split(/\s+/);

  if (parts.length < 1 || parts[0] === "") {
    logWhatsAppBotAudit(senderId, 'COMMAND_PLEDGE_VALIDATION', 'FAILURE', { reason: 'No amount provided for pledge' });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Please specify an amount to pledge. Example: PLEDGE 500 school-fees. Type HELP for more info." });
    return;
  }

  const amountStr = parts[0];
  const amount = parseInt(amountStr, 10);

  if (isNaN(amount) || amount <= 0) {
    logWhatsAppBotAudit(senderId, 'COMMAND_PLEDGE_VALIDATION', 'FAILURE', { reason: 'Invalid pledge amount', amountStr });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `"${amountStr}" is not a valid amount for a pledge. Please enter a positive number. Example: PLEDGE 500 school-fees.` });
    return;
  }

  const campaignIdentifier = parts.length > 1 ? parts.slice(1).join(' ') : "default";
  const targetCampaign = await getCampaignByIdentifier(campaignIdentifier);

  if (!targetCampaign || targetCampaign.status !== 'active') {
    const notFoundReason = !targetCampaign ? 'Campaign not found for pledge' : `Campaign "${targetCampaign.name}" is not active (status: ${targetCampaign.status}) for pledging.`;
    logWhatsAppBotAudit(senderId, 'COMMAND_PLEDGE_CAMPAIGN_LOOKUP', 'FAILURE', { campaignIdentifier, reason: notFoundReason });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, I couldn't find an active campaign "${campaignIdentifier}" to pledge to. Please check the keyword/ID.` });
    return;
  }

  logWhatsAppBotAudit(senderId, 'COMMAND_PLEDGE_CAMPAIGN_LOOKUP', 'SUCCESS', { campaignId: targetCampaign.id, campaignName: targetCampaign.name });
  const currency = targetCampaign.currency || 'KES';
  const pledgeUserName = contactName || `WA User ${senderId.slice(-4)}`;

  try {
    const pledgeResult = await makePledgeAction({
      campaignId: targetCampaign.id,
      userId: senderId, // Use senderId (WhatsApp ID) as the userId for the pledge
      userName: pledgeUserName,
      amount,
      currency,
    });

    if (pledgeResult.success && pledgeResult.pledge) {
      logWhatsAppBotAudit(senderId, 'MAKE_PLEDGE_ACTION', 'SUCCESS', { pledgeId: pledgeResult.pledge.id, campaignId: targetCampaign.id, amount });
      await sendWhatsAppMessage({
        phoneNumber: senderId,
        message: `Thank you, ${pledgeUserName}! 🙏\nYour pledge of ${amount} ${currency} for "${targetCampaign.name}" has been recorded.\nWe'll send you a reminder to fulfill it. You can also donate directly by typing: GIVE ${amount} ${campaignIdentifier}`
      });
    } else {
      logWhatsAppBotAudit(senderId, 'MAKE_PLEDGE_ACTION', 'FAILURE', { error: pledgeResult.error, campaignId: targetCampaign.id, amount });
      await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, there was an issue recording your pledge: ${pledgeResult.error || 'Unknown error'}. Please try again.` });
    }
  } catch (error: any) {
    logWhatsAppBotAudit(senderId, 'MAKE_PLEDGE_ACTION_EXCEPTION', 'FAILURE', { error: error.message, campaignId: targetCampaign.id, amount });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `An unexpected error occurred while recording your pledge. Please try again later.` });
  }
}

async function handleStatusCommand(senderId: string, commandArgs: string) {
  logWhatsAppBotAudit(senderId, 'COMMAND_STATUS', 'PROCESSING', { commandArgs });

  const campaignIdentifier = commandArgs.trim() || "default";
  const targetCampaign = await getCampaignByIdentifier(campaignIdentifier);

  if (!targetCampaign) {
    logWhatsAppBotAudit(senderId, 'COMMAND_STATUS_CAMPAIGN_LOOKUP', 'FAILURE', { campaignIdentifier, reason: 'Campaign not found' });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, I couldn't find a campaign for "${campaignIdentifier}". Please check the keyword/ID.` });
    return;
  }
  
  logWhatsAppBotAudit(senderId, 'COMMAND_STATUS_CAMPAIGN_LOOKUP', 'SUCCESS', { campaignId: targetCampaign.id, campaignName: targetCampaign.name });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:9002';
  const campaignUrl = `${appUrl}/campaigns/${targetCampaign.id}`;
  
  const currency = targetCampaign.currency || 'KES';
  const progress = targetCampaign.goalAmount > 0 ? (targetCampaign.currentAmount / targetCampaign.goalAmount) * 100 : 0;

  const statusMessage = `📊 *Status for "${targetCampaign.name}"*\n\n*Raised:* ${new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(targetCampaign.currentAmount)}\n*Goal:* ${new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(targetCampaign.goalAmount)}\n*Progress:* ${progress.toFixed(1)}%\n\nView more details and contribute here:\n${campaignUrl}`;
  
  const result = await sendWhatsAppMessage({ phoneNumber: senderId, message: statusMessage });
  logWhatsAppBotAudit(senderId, 'COMMAND_STATUS_LINK_SENT', result.success ? 'SUCCESS' : 'FAILURE', { campaignId: targetCampaign.id, messageId: result.messageId, error: result.error });
}


async function processDonation(senderId: string, campaignId: string, amount: number, currency: string, paymentMethod: string, contactName?: string) {
  logWhatsAppBotAudit(senderId, 'PROCESS_DONATION', 'PROCESSING', { campaignId, amount, currency, paymentMethod });
  const targetCampaign = await campaignService.getById(campaignId);
  if (!targetCampaign || targetCampaign.status !== 'active') {
    const reason = !targetCampaign ? 'Campaign not found' : `Campaign "${targetCampaign.name}" is no longer active (status: ${targetCampaign.status}).`;
    logWhatsAppBotAudit(senderId, 'PROCESS_DONATION_CAMPAIGN_LOOKUP', 'FAILURE', { campaignId, reason });
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, there was an issue finding active campaign details for "${targetCampaign?.name || campaignId}". Please try starting the donation again.` });
    return;
  }

  await sendWhatsAppMessage({ phoneNumber: senderId, message: `Great! Processing your donation of ${amount} ${currency} to "${targetCampaign.name}" via ${paymentMethod}... ⏳ This may take a moment.` });

  let donorUser: UserProfile | null = null;
  try {
    donorUser = await userService.findUserByPhoneNumber(senderId) || null;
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
      donorId: donorUser?.id || senderId, 
      recurringDetails: undefined, 
    };
    const savedDonation = await makeDonationAction(donationInput);

    // Receipt notification is now handled within makeDonationAction via the API route
    // No need to call sendDonationReceiptNotification explicitly here if the API handles it.
    
    let replyMessage = ` Asante Sana, ${savedDonation.donorName}! 🙏\nYour generous donation of ${savedDonation.amount} ${savedDonation.currency} to "${targetCampaign.name}" has been successfully processed!`;
    replyMessage += `\nTransaction ID: ${savedDonation.transactionId}`;
    
    // Check if pledge was fulfilled
    const fulfilledPledge = targetCampaign.pledges.find(
        p => p.userId === (donorUser?.id || senderId) &&
             p.campaignId === targetCampaign.id &&
             p.amount === savedDonation.amount &&
             p.currency === savedDonation.currency &&
             p.status === 'fulfilled' // Status should be updated by makeDonationAction
    );

    if (fulfilledPledge) {
        replyMessage += `\n\nThis donation also fulfills your pending pledge. Thank you for following through!`;
    }
    
    replyMessage += `\n\nYour support is making a real difference. Thank you! ✨`;
    await sendWhatsAppMessage({ phoneNumber: senderId, message: replyMessage });
    
    logWhatsAppBotAudit(senderId, 'PROCESS_DONATION_ACTION', 'SUCCESS', { transactionId: savedDonation.transactionId, campaignId: targetCampaign.id, amount, pledgeFulfilled: !!fulfilledPledge });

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
    } else if (command === 'PLEDGE' || command === 'NAHIDI') {
       await handlePledgeCommand(from, args, contactProfileName);
    } else if (command === 'STATUS' || command === 'PROGRESS') {
      await handleStatusCommand(from, args);
    } else if (command === 'HELP' || command === 'INFO') {
       await handleHelpCommand(from, contactProfileName);
    }
    else {
      logWhatsAppBotAudit(from, 'UNKNOWN_TEXT_COMMAND', 'RECEIVED', { messageId, command, args });
      const helpMessage = `Hi ${contactProfileName || 'there'}! I'm the Kipochi Bot 🐘.\nI'm not sure I understand "${textBody.substring(0,20)}${textBody.length > 20 ? '...' : ''}".\n\nTry one of these:\n- *GIVE <amount> [campaign_keyword]* (to donate)\n- *PLEDGE <amount> [campaign_keyword]* (to pledge)\n- *STATUS [campaign_keyword]* (for updates)\n- *HELP* (for more commands)\n\nExample: GIVE 500 school`;
      const result = await sendWhatsAppMessage({ phoneNumber: from, message: helpMessage });
      logWhatsAppBotAudit(from, 'UNKNOWN_COMMAND_RESPONSE', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });
    }
  } else if (messageType === 'interactive' && message.interactive?.type === 'button_reply') {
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
    } else {
      logWhatsAppBotAudit(from, 'INTERACTIVE_BUTTON_UNKNOWN_ACTION', 'FAILURE', { buttonId: buttonReplyId });
      await sendWhatsAppMessage({ phoneNumber: from, message: "I didn't understand that button press. Please try using text commands like 'GIVE' or 'HELP'." });
    }

  } else if (messageType === 'interactive') { 
    const interactiveType = message.interactive?.type;
    logWhatsAppBotAudit(from, 'INTERACTIVE_MESSAGE_RECEIVED_OTHER', 'RECEIVED', { messageId, interactiveType, interactiveData: message.interactive });
    
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "Thanks for your interaction! We're still building out full support for all interactive features. For now, please use text commands like 'GIVE 100 campaign_name' or 'HELP'." });
    logWhatsAppBotAudit(from, 'INTERACTIVE_MESSAGE_RESPONSE_OTHER', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });

  } else { 
    logWhatsAppBotAudit(from, 'UNHANDLED_MESSAGE_TYPE', 'RECEIVED', { messageId, messageType });
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "I can best understand text commands right now (like 'GIVE 100 campaign_name' or 'HELP'). Please try typing your request." });
     logWhatsAppBotAudit(from, 'UNHANDLED_MESSAGE_TYPE_RESPONSE', result.success ? 'SUCCESS' : 'FAILURE', { messageId: result.messageId, error: result.error });
  }
  logWhatsAppBotAudit(from, 'PROCESS_INCOMING_MESSAGE_END', 'SUCCESS', { messageId });
}
