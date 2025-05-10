

// src/services/whatsappBotService.ts
'use server';

import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import { makeDonationAction } from '@/lib/actions';
import type { Campaign } from '@/lib/types'; // Removed Donation as it's inferred or handled by makeDonationAction output

// This is a placeholder. Ideally, this service should fetch campaign data as needed.
const getCampaignByIdentifier = async (identifier: string): Promise<Campaign | undefined> => {
  console.log(`[WHATSAPP_BOT_DATA_ACCESS] Attempting to get campaign by identifier: "${identifier}"`);
  // Simulate fetching all campaigns and finding one
  console.warn("[WHATSAPP_BOT_WARN] Using simulated campaign data access in whatsappBotService. Replace with DB access for production.");
  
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
  
  if (!foundCampaign && mockCampaigns.length > 0 && identifier.toLowerCase() === "default") {
    console.log(`[WHATSAPP_BOT_INFO] Campaign for identifier "${identifier}" not found, defaulting to first campaign: ${mockCampaigns[0].name}`);
    foundCampaign = mockCampaigns[0]; 
  } else if (!foundCampaign) {
    console.log(`[WHATSAPP_BOT_INFO] No campaign found for identifier "${identifier}" and not a "default" request.`);
  } else {
    console.log(`[WHATSAPP_BOT_INFO] Found campaign for identifier "${identifier}": ${foundCampaign.name}`);
  }
  return foundCampaign;
};


async function handleStartCommand(senderId: string, contactName?: string) {
  console.log(`[WHATSAPP_BOT_CMD_START] Handling START command for sender: ${senderId}, Name: ${contactName || 'N/A'}`);
  const message = `Welcome to Kipochi, ${contactName || 'friend'}! 🐘\n\nTo start a new fundraising campaign, please visit our website: [Link to Kipochi Web App - e.g., https://your-kipochi-app.com/campaigns/create]\n\nTo donate, type 'GIVE <amount> <campaign_keyword_or_id>'.\nFor example: 'GIVE 500 school' or 'GIVE 1000 maji-moto-clinic-2'.\n\nYou can also just type 'GIVE <amount>' to donate to a default campaign.`;
  const result = await sendWhatsAppMessage({ phoneNumber: senderId, message });
  console.log(`[WHATSAPP_BOT_CMD_START] START command response sent to ${senderId}. Success: ${result.success}, MsgID: ${result.messageId}`);
}

async function handleGiveCommand(senderId: string, commandArgs: string, contactName?: string) {
  console.log(`[WHATSAPP_BOT_CMD_GIVE] Handling GIVE command for sender: ${senderId}, Name: ${contactName || 'N/A'}, Args: "${commandArgs}"`);
  const parts = commandArgs.trim().split(/\s+/); 
  
  if (parts.length < 1 || parts[0] === "") {
    console.warn(`[WHATSAPP_BOT_CMD_GIVE_VALIDATION_FAIL] No amount provided by sender ${senderId}.`);
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Please specify an amount. Example: GIVE 500 school-fees" });
    return;
  }

  const amountStr = parts[0];
  const amount = parseInt(amountStr, 10);

  if (isNaN(amount) || amount <= 0) {
    console.warn(`[WHATSAPP_BOT_CMD_GIVE_VALIDATION_FAIL] Invalid amount "${amountStr}" from sender ${senderId}.`);
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Invalid amount. Please enter a positive number. Example: GIVE 500 school-fees" });
    return;
  }
  console.log(`[WHATSAPP_BOT_CMD_GIVE_VALIDATION_PASS] Amount validated: ${amount} for sender ${senderId}.`);
  
  const campaignIdentifier = parts.length > 1 ? parts.slice(1).join(' ') : "default"; // Default to "default" if no specific identifier
  console.log(`[WHATSAPP_BOT_CMD_GIVE] Attempting to find campaign with identifier: "${campaignIdentifier}"`);

  let targetCampaign: Campaign | undefined = await getCampaignByIdentifier(campaignIdentifier);

  if (!targetCampaign) {
      console.warn(`[WHATSAPP_BOT_CMD_GIVE_CAMPAIGN_NOT_FOUND] Campaign not found for identifier "${campaignIdentifier}". Sender: ${senderId}.`);
      await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, I couldn't find a campaign matching "${campaignIdentifier}". Please check the keyword/ID or try 'GIVE ${amount}' to donate to our current main cause.` });
      return;
  }
  console.log(`[WHATSAPP_BOT_CMD_GIVE_CAMPAIGN_FOUND] Target campaign: "${targetCampaign.name}" (ID: ${targetCampaign.id}) for donation of ${amount} ${targetCampaign.currency || 'KES'}.`);
  
  await sendWhatsAppMessage({ phoneNumber: senderId, message: `Processing your donation of ${amount} ${targetCampaign.currency || 'KES'} to "${targetCampaign.name}"...` });

  try {
    const donationInput = {
      campaignId: targetCampaign.id,
      campaignName: targetCampaign.name,
      donorName: contactName || `WhatsApp User ${senderId.slice(-4)}`,
      amount: amount,
      currency: targetCampaign.currency || 'KES',
      paymentMethod: 'WhatsApp/M-Pesa (Simulated)', // Placeholder
      // Recurring details would need more complex state management or keywords
    };
    console.log("[WHATSAPP_BOT_CMD_GIVE] Calling makeDonationAction with input:", donationInput);
    const donationResult = await makeDonationAction(donationInput);
    console.log("[WHATSAPP_BOT_CMD_GIVE] makeDonationAction returned:", donationResult);


    let replyMessage = `Thank you, ${donationResult.donorName}! 🙏\nYour donation of ${donationResult.amount} ${donationResult.currency} to "${targetCampaign.name}" has been processed.`;
    replyMessage += `\nTransaction ID: ${donationResult.transactionId}`;
    if (donationResult.recurringDetails) {
      replyMessage += `\nThis is the first of your ${donationResult.recurringDetails.frequency} donations.`;
    }

    await sendWhatsAppMessage({ phoneNumber: senderId, message: replyMessage });
    console.log(`[WHATSAPP_BOT_CMD_GIVE_CONFIRMATION] Sent confirmation to ${senderId}. TxID: ${donationResult.transactionId}`);

    // Send receipt if available
    if (donationResult.receiptImage) {
      console.log(`[WHATSAPP_BOT_CMD_GIVE_RECEIPT] Sending receipt image to ${senderId} for TxID: ${donationResult.transactionId}`);
      const receiptSentResult = await sendWhatsAppMessage({
        phoneNumber: senderId,
        message: "Here is your donation receipt:",
        mediaDataUri: donationResult.receiptImage,
      });
      console.log(`[WHATSAPP_BOT_CMD_GIVE_RECEIPT] Receipt send status: Success: ${receiptSentResult.success}, MsgID: ${receiptSentResult.messageId}`);
    } else {
      console.warn(`[WHATSAPP_BOT_CMD_GIVE_RECEIPT] No receipt image available for TxID: ${donationResult.transactionId}`);
    }

  } catch (error: any) {
    console.error('[WHATSAPP_BOT_CMD_GIVE_ERROR] Error processing GIVE command execution:', {errorMessage: error.message, errorStack: error.stack, senderId});
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, there was an error processing your donation: ${error.message}. Please try again later or contact support.` });
  }
}

export async function processIncomingWhatsAppMessage(message: any, metadata: any, contacts: any[]) {
  const messageType = message.type;
  const from = message.from; 
  const contactProfileName = contacts?.[0]?.profile?.name;

  console.log(`[WHATSAPP_BOT_PROCESS_MSG_START] Processing incoming message. Type: "${messageType}", From: ${from}, Name: ${contactProfileName || 'N/A'}, FullMsg: ${JSON.stringify(message).substring(0,150)}...`);

  if (messageType === 'text') {
    const textBody = message.text.body.trim();
    const commandParts = textBody.split(/\s+/);
    const command = commandParts[0].toUpperCase();
    const args = commandParts.slice(1).join(' ');
    console.log(`[WHATSAPP_BOT_TEXT_COMMAND] Parsed command: "${command}", Args: "${args}"`);


    if (command === 'START' || command === 'HI' || command === 'HELLO') {
      await handleStartCommand(from, contactProfileName);
    } else if (command === 'GIVE' || command === 'DONATE') {
       await handleGiveCommand(from, args, contactProfileName);
    } else {
      console.log(`[WHATSAPP_BOT_UNKNOWN_COMMAND] Received unknown text command: "${command}" from ${from}.`);
      const helpMessage = `Hi ${contactProfileName || 'there'}! I'm the Kipochi Bot.\n\nI didn't understand "${textBody.substring(0,20)}${textBody.length > 20 ? '...' : ''}".\n\nCommon Commands:\n- Type 'START' for info on creating a campaign.\n- Type 'GIVE <amount> [campaign_id_or_keyword]' to donate (e.g., GIVE 500 school-fees).`;
      const result = await sendWhatsAppMessage({ phoneNumber: from, message: helpMessage });
      console.log(`[WHATSAPP_BOT_UNKNOWN_COMMAND] Help message sent to ${from}. Success: ${result.success}, MsgID: ${result.messageId}`);
    }
  } else if (messageType === 'interactive') {
    const interactiveType = message.interactive.type;
    console.log(`[WHATSAPP_BOT_INTERACTIVE_MSG] Received interactive message. Type: "${interactiveType}" from ${from}. InteractiveData: ${JSON.stringify(message.interactive)}`);
    // Example: if (interactiveType === 'button_reply') { const buttonId = message.interactive.button_reply.id; ... }
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "Thanks for your interaction! Button-specific actions are being developed." });
    console.log(`[WHATSAPP_BOT_INTERACTIVE_MSG] Interactive response sent to ${from}. Success: ${result.success}, MsgID: ${result.messageId}`);

  } else {
    console.log(`[WHATSAPP_BOT_UNHANDLED_MSG_TYPE] Received unhandled message type: "${messageType}" from ${from}. FullMsg: ${JSON.stringify(message)}`);
    const result = await sendWhatsAppMessage({ phoneNumber: from, message: "I can only understand text messages and button clicks for now. Please try typing your command." });
    console.log(`[WHATSAPP_BOT_UNHANDLED_MSG_TYPE] Fallback message sent to ${from}. Success: ${result.success}, MsgID: ${result.messageId}`);
  }
  console.log(`[WHATSAPP_BOT_PROCESS_MSG_END] Finished processing message from ${from}.`);
}
