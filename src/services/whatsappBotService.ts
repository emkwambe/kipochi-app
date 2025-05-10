// src/services/whatsappBotService.ts
'use server';

import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import { makeDonationAction } from '@/lib/actions';
import type { Campaign } from '@/lib/types'; 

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
      creatorName: 'Alice Wangari',
      startDate: new Date(2024, 5, 1).toISOString(),
      endDate: new Date(2024, 11, 31).toISOString(),
      currency: 'KES',
      category: 'Education',
      coverImage: `https://picsum.photos/seed/kibera-school/600/400`,
      donations: [], impactStories: [], allowsRecurringDonations: true,
    },
     {
      id: 'maji-moto-clinic-2', 
      name: 'Maji Moto Health Clinic Equipment',
      description: 'Our community clinic in Maji Moto needs vital medical equipment.',
      goalAmount: 1200000,
      currentAmount: 450000,
      creatorName: 'Dr. David Okello',
      startDate: new Date(2024, 6, 1).toISOString(),
      currency: 'KES',
      category: 'Health',
      coverImage: `https://picsum.photos/seed/maji-moto-clinic/600/400`,
      donations: [], impactStories: [], isGroupOnly: true, whatsAppGroupId: 'XYZ123GROUPID456', allowsRecurringDonations: false,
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


async function handleStartCommand(senderId: string, contactName?: string) {
  console.info(`[WHATSAPP_BOT_CMD_START_INFO] Handling START command for sender: ${senderId}, Name: ${contactName || 'N/A'}`);
  const welcomeName = contactName || 'Friend';
  const message = `Karibu ${welcomeName} to Kipochi! 🐘 Your WhatsApp fundraising companion.\n\nHere's how you can contribute:\n➡️ To donate, type: *GIVE <amount> <campaign_keyword_or_id>*\n   (e.g., GIVE 500 school, or GIVE 1000 maji-moto-clinic)\n➡️ To donate to our general fund, type: *GIVE <amount>*\n\nTo start your own fundraising campaign, please visit our website (link coming soon!). For now, focus is on donations via WhatsApp.\n\nNeed help? Type HELP.`;
  const result = await sendWhatsAppMessage({ phoneNumber: senderId, message });
  console.info(`[WHATSAPP_BOT_CMD_START_RESULT] START command response sent to ${senderId}. Success: ${result.success}, MsgID: ${result.messageId}`);
}

async function handleHelpCommand(senderId: string, contactName?: string) {
  console.info(`[WHATSAPP_BOT_CMD_HELP_INFO] Handling HELP command for sender: ${senderId}`);
  const helpMessage = `👋 ${contactName || 'There'}, need some help with Kipochi?\n\nHere are the main commands:\n1️⃣ *Donate to a specific campaign:*\n   Type: GIVE <amount> <campaign_id_or_keyword>\n   Example: GIVE 500 school-fees\n\n2️⃣ *Donate to the general fund:*\n   Type: GIVE <amount>\n   Example: GIVE 200\n\n3️⃣ *Get this help message again:*\n   Type: HELP\n\nRemember to replace <amount> and <campaign_id_or_keyword> with actual values. Happy giving!`;
  const result = await sendWhatsAppMessage({ phoneNumber: senderId, message: helpMessage });
  console.info(`[WHATSAPP_BOT_CMD_HELP_RESULT] Help response sent to ${senderId}. Success: ${result.success}, MsgID: ${result.messageId}`);
}


async function handleGiveCommand(senderId: string, commandArgs: string, contactName?: string) {
  console.info(`[WHATSAPP_BOT_CMD_GIVE_INFO] Handling GIVE command for sender: ${senderId}, Name: ${contactName || 'N/A'}, Args: "${commandArgs}"`);
  const parts = commandArgs.trim().split(/\s+/); 
  
  if (parts.length < 1 || parts[0] === "") {
    console.warn(`[WHATSAPP_BOT_CMD_GIVE_VALIDATION_FAIL_WARN] No amount provided by sender ${senderId}.`);
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Please specify an amount to donate. Example: GIVE 500 school-fees. Type HELP for more info." });
    return;
  }

  const amountStr = parts[0];
  const amount = parseInt(amountStr, 10);

  if (isNaN(amount) || amount <= 0) {
    console.warn(`[WHATSAPP_BOT_CMD_GIVE_VALIDATION_FAIL_WARN] Invalid amount "${amountStr}" from sender ${senderId}.`);
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `"${amountStr}" is not a valid amount. Please enter a positive number (e.g., 500, 1000). Example: GIVE 500 school-fees. Type HELP for more info.` });
    return;
  }
  console.info(`[WHATSAPP_BOT_CMD_GIVE_VALIDATION_PASS_INFO] Amount validated: ${amount} for sender ${senderId}.`);
  
  const campaignIdentifier = parts.length > 1 ? parts.slice(1).join(' ') : "default";
  console.info(`[WHATSAPP_BOT_CMD_GIVE_INFO] Attempting to find campaign with identifier: "${campaignIdentifier}"`);

  let targetCampaign: Campaign | undefined = await getCampaignByIdentifier(campaignIdentifier);

  if (!targetCampaign) {
      console.warn(`[WHATSAPP_BOT_CMD_GIVE_CAMPAIGN_NOT_FOUND_WARN] Campaign not found for identifier "${campaignIdentifier}". Sender: ${senderId}.`);
      const defaultCampaign = await getCampaignByIdentifier("default");
      let suggestion = "Please check the campaign keyword or ID and try again.";
      if (defaultCampaign) {
          suggestion = `If you'd like to donate to our current main cause ("${defaultCampaign.name}"), you can type: GIVE ${amount}`;
      }
      await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, I couldn't find a campaign matching "${campaignIdentifier}". ${suggestion} Type HELP for command examples.` });
      return;
  }
  console.info(`[WHATSAPP_BOT_CMD_GIVE_CAMPAIGN_FOUND_INFO] Target campaign: "${targetCampaign.name}" (ID: ${targetCampaign.id}) for donation of ${amount} ${targetCampaign.currency || 'KES'}.`);
  
  await sendWhatsAppMessage({ phoneNumber: senderId, message: `Great! Processing your donation of ${amount} ${targetCampaign.currency || 'KES'} to the "${targetCampaign.name}" campaign... ⏳` });

  try {
    const donationInput = {
      campaignId: targetCampaign.id,
      campaignName: targetCampaign.name,
      donorName: contactName || `WhatsApp User ${senderId.slice(-4)}`, 
      amount: amount,
      currency: targetCampaign.currency || 'KES',
      paymentMethod: 'WhatsApp/M-Pesa (Simulated)', 
      // recurringDetails: undefined, // Add if WhatsApp bot supports initiating recurring donations
    };
    console.info("[WHATSAPP_BOT_CMD_GIVE_INFO] Calling makeDonationAction with input:", donationInput);
    const donationResult = await makeDonationAction(donationInput);
    console.info("[WHATSAPP_BOT_CMD_GIVE_INFO] makeDonationAction returned:", {
      transactionId: donationResult.transactionId, 
      amount: donationResult.amount, 
      currency: donationResult.currency,
      receiptProvided: !!donationResult.receiptImage,
    });


    let replyMessage = ` Asante Sana, ${donationResult.donorName}! 🙏\nYour generous donation of ${donationResult.amount} ${donationResult.currency} to "${targetCampaign.name}" has been successfully processed!`;
    replyMessage += `\nTransaction ID: ${donationResult.transactionId}`;
    if (donationResult.recurringDetails) { 
      replyMessage += `\nThis is the first of your ${donationResult.recurringDetails.frequency} donations.`;
    }
    replyMessage += `\n\nYour support is making a real difference. Thank you! ✨`;

    await sendWhatsAppMessage({ phoneNumber: senderId, message: replyMessage });
    console.info(`[WHATSAPP_BOT_CMD_GIVE_CONFIRMATION_SENT_INFO] Sent confirmation to ${senderId}. TxID: ${donationResult.transactionId}`);

    if (donationResult.receiptImage) {
      console.info(`[WHATSAPP_BOT_CMD_GIVE_RECEIPT_SENDING_INFO] Sending receipt image to ${senderId} for TxID: ${donationResult.transactionId}`);
      const receiptSentResult = await sendWhatsAppMessage({
        phoneNumber: senderId,
        message: "Here is your donation receipt:",
        mediaDataUri: donationResult.receiptImage,
      });
      console.info(`[WHATSAPP_BOT_CMD_GIVE_RECEIPT_SENT_INFO] Receipt send status: Success: ${receiptSentResult.success}, MsgID: ${receiptSentResult.messageId}`);
    } else {
      console.warn(`[WHATSAPP_BOT_CMD_GIVE_RECEIPT_NOT_AVAILABLE_WARN] No receipt image available for TxID: ${donationResult.transactionId}. Will send text confirmation only.`);
    }

  } catch (error: any) {
    console.error('[WHATSAPP_BOT_CMD_GIVE_ERROR] Error processing GIVE command execution:', {errorMessage: error.message, errorStack: error.stack, senderId, commandArgs});
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `Oh no! 😟 There was an error processing your donation: "${error.message}". Please try again in a few moments. If the problem persists, contact our support team. Type HELP for more info.` });
  }
}

export async function processIncomingWhatsAppMessage(message: any, metadata: any, contacts: any[]) {
  const messageType = message.type;
  const from = message.from; 
  const contactProfileName = contacts?.[0]?.profile?.name;

  console.info(`[WHATSAPP_BOT_PROCESS_MSG_START_INFO] Processing incoming message. Type: "${messageType}", From: ${from}, Name: ${contactProfileName || 'N/A'}, MsgID: ${message.id}. FullMsg (truncated): ${JSON.stringify(message).substring(0,200)}...`);

  if (messageType === 'text') {
    const textBody = message.text.body.trim();
    const commandParts = textBody.split(/\s+/);
    const command = commandParts[0].toUpperCase();
    const args = commandParts.slice(1).join(' ');
    console.info(`[WHATSAPP_BOT_TEXT_COMMAND_INFO] Parsed command: "${command}", Args: "${args}" from ${from}`);


    if (command === 'START' || command === 'HI' || command === 'HELLO' || command === 'MENU') {
      await handleStartCommand(from, contactProfileName);
    } else if (command === 'GIVE' || command === 'DONATE' || command === 'CONTRIBUTE') {
       await handleGiveCommand(from, args, contactProfileName);
    } else if (command === 'HELP' || command === 'INFO') {
       await handleHelpCommand(from, contactProfileName);
    }
    else {
      console.warn(`[WHATSAPP_BOT_UNKNOWN_COMMAND_WARN] Received unknown text command: "${command}" with args: "${args}" from ${from}.`);
      const helpMessage = `Hi ${contactProfileName || 'there'}! I'm the Kipochi Bot 🐘.\nI'm not sure I understand "${textBody.substring(0,20)}${textBody.length > 20 ? '...' : ''}".\n\nTry one of these:\n- *GIVE <amount> [campaign_keyword]* (to donate)\n- *HELP* (for more commands)\n\nExample: GIVE 500 school`;
      const result = await sendWhatsAppMessage({ phoneNumber: from, message: helpMessage });
      console.info(`[WHATSAPP_BOT_UNKNOWN_COMMAND_RESPONSE_INFO] Help message sent to ${from}. Success: ${result.success}, MsgID: ${result.messageId}`);
    }
  } else if (messageType === 'interactive') {
    const interactiveType = message.interactive.type;
    console.info(`[WHATSAPP_BOT_INTERACTIVE_MSG_INFO] Received interactive message. Type: "${interactiveType}" from ${from}. InteractiveData: ${JSON.stringify(message.interactive)}`);
    
    // Placeholder for future interactive message handling
    // e.g., if (interactiveType === 'button_reply') { const buttonId = message.interactive.button_reply.id; ... }
    // e.g., if (interactiveType === 'list_reply') { const listId = message.interactive.list_reply.id; const listItemTitle = message.interactive.list_reply.title; ... }
    
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "Thanks for your interaction! We're still building out full support for buttons and lists. For now, please use text commands like 'GIVE 100 campaign_name' or 'HELP'." });
    console.info(`[WHATSAPP_BOT_INTERACTIVE_MSG_RESPONSE_INFO] Interactive response sent to ${from}. Success: ${result.success}, MsgID: ${result.messageId}`);

  } else {
    console.warn(`[WHATSAPP_BOT_UNHANDLED_MSG_TYPE_WARN] Received unhandled message type: "${messageType}" from ${from}. FullMsg: ${JSON.stringify(message)}`);
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "I can best understand text commands right now (like 'GIVE 100 campaign_name' or 'HELP'). Please try typing your request." });
    console.info(`[WHATSAPP_BOT_UNHANDLED_MSG_TYPE_RESPONSE_INFO] Fallback message sent to ${from}. Success: ${result.success}, MsgID: ${result.messageId}`);
  }
  console.info(`[WHATSAPP_BOT_PROCESS_MSG_END_INFO] Finished processing message from ${from}, MsgID: ${message.id}.`);
}

