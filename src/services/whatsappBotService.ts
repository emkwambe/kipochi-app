
// src/services/whatsappBotService.ts
'use server';

import { sendWhatsAppMessage } from '@/ai/flows/send-whatsapp-message';
import { makeDonationAction } from '@/lib/actions';
import type { Campaign, Donation } from '@/lib/types';
import { CampaignsProvider, useCampaignsContext } from '@/contexts/CampaignsContext'; // We can't use context hooks in server actions/services directly
                                                                          // We'll need a way to access campaign data, perhaps by fetching.

// For now, let's simulate campaign data access. In a real app, fetch this from DB.
// This is a placeholder. Ideally, this service should fetch campaign data as needed.
const getCampaignByIdentifier = async (identifier: string): Promise<Campaign | undefined> => {
  // Simulate fetching all campaigns and finding one
  // This is NOT how it should be done in production due to context limitations in server components.
  // You would typically query your database here.
  // For demonstration, we'll assume a direct ID match or a keyword match (simplified).
  console.warn("[WHATSAPP_BOT_WARN] Using simulated campaign data access in whatsappBotService. Replace with DB access.");
  
  // Placeholder: Trying to find a campaign that might match a keyword (very basic)
  // This would require a proper DB query in a real app.
  // For now, let's assume identifier could be an ID.
  // const campaigns = await getInitialCampaignsData(); // This function needs to be accessible or replicated.
  // Let's mock this specific part as we cannot call RootLayout's function here easily.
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
      donations: [], impactStories: [],
    },
     {
      id: 'maji-moto-clinic-2', // More distinct ID
      name: 'Maji Moto Health Clinic Equipment',
      description: 'Our community clinic in Maji Moto needs vital medical equipment.',
      goalAmount: 1200000,
      currentAmount: 450000,
      creatorName: 'Dr. David Okello',
      startDate: new Date(2024, 6, 1).toISOString(),
      currency: 'KES',
      category: 'Health',
      coverImage: `https://picsum.photos/seed/maji-moto-clinic/600/400`,
      donations: [], impactStories: [], isGroupOnly: true, whatsAppGroupId: 'XYZ123GROUPID456'
    },
  ];

  let foundCampaign = mockCampaigns.find(c => c.id.toLowerCase() === identifier.toLowerCase() || c.name.toLowerCase().includes(identifier.toLowerCase()));
  
  if (!foundCampaign && mockCampaigns.length > 0) {
    console.log(`[WHATSAPP_BOT_INFO] Campaign for identifier "${identifier}" not found, defaulting to first campaign: ${mockCampaigns[0].name}`);
    foundCampaign = mockCampaigns[0]; // Default to first campaign if specific one not found
  }
  return foundCampaign;
};


async function handleStartCommand(senderId: string) {
  console.log(`[WHATSAPP_BOT_INFO] Handling START command for sender: ${senderId}`);
  const message = `Welcome to Kipochi! 🐘\n\nTo start a new fundraising campaign, please visit our website: [Link to Kipochi Web App - e.g., https://your-kipochi-app.com/campaigns/create]\n\nTo donate, type 'GIVE <amount> <campaign_keyword_or_id>'. For example: 'GIVE 500 school' or 'GIVE 1000 maji-moto-clinic-2'.`;
  await sendWhatsAppMessage({ phoneNumber: senderId, message });
}

async function handleGiveCommand(senderId: string, commandArgs: string, contactName?: string) {
  console.log(`[WHATSAPP_BOT_INFO] Handling GIVE command for sender: ${senderId} with args: "${commandArgs}"`);
  const parts = commandArgs.trim().split(/\s+/); // Split by one or more spaces
  
  if (parts.length < 1) {
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Please specify an amount. Example: GIVE 500 school-fees" });
    return;
  }

  const amountStr = parts[0];
  const amount = parseInt(amountStr, 10);

  if (isNaN(amount) || amount <= 0) {
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Invalid amount. Please enter a positive number. Example: GIVE 500 school-fees" });
    return;
  }
  
  // If campaign identifier is provided, use it. Otherwise, it's undefined.
  const campaignIdentifier = parts.length > 1 ? parts.slice(1).join(' ') : undefined;


  let targetCampaign: Campaign | undefined;

  if (campaignIdentifier) {
    targetCampaign = await getCampaignByIdentifier(campaignIdentifier);
    if (!targetCampaign) {
        await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, I couldn't find a campaign matching "${campaignIdentifier}". Please check the keyword/ID or try 'GIVE ${amount}' to donate to a default campaign.` });
        return;
    }
  } else {
    // Attempt to donate to a default campaign if no identifier is provided
    targetCampaign = await getCampaignByIdentifier("default"); // Special keyword for default
     if (!targetCampaign) {
        await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, no campaigns are available to donate to right now. Please try again later.` });
        return;
    }
     await sendWhatsAppMessage({ phoneNumber: senderId, message: `You are donating ${amount} ${targetCampaign.currency || 'KES'} to "${targetCampaign.name}". Processing...` });
  }
  
  if (!targetCampaign) { // Should be caught above, but as a fallback
    await sendWhatsAppMessage({ phoneNumber: senderId, message: "Could not identify a campaign to donate to. Please specify a campaign keyword or ID." });
    return;
  }

  try {
    const donationResult = await makeDonationAction({
      campaignId: targetCampaign.id,
      campaignName: targetCampaign.name,
      donorName: contactName || `WhatsApp User ${senderId.slice(-4)}`, // Use profile name if available
      amount: amount,
      currency: targetCampaign.currency || 'KES',
      paymentMethod: 'WhatsApp/M-Pesa (Simulated)', // Placeholder
    });

    let replyMessage = `Thank you, ${donationResult.donorName}! 🙏\nYour donation of ${donationResult.amount} ${donationResult.currency} to "${targetCampaign.name}" is being processed.`;
    replyMessage += `\nTransaction ID: ${donationResult.transactionId}`;

    await sendWhatsAppMessage({ phoneNumber: senderId, message: replyMessage });

    // Send receipt if available
    if (donationResult.receiptImage) {
      await sendWhatsAppMessage({
        phoneNumber: senderId,
        message: "Here is your donation receipt:",
        mediaDataUri: donationResult.receiptImage,
      });
    }

  } catch (error: any) {
    console.error('[WHATSAPP_BOT_ERROR] Error processing GIVE command:', error);
    await sendWhatsAppMessage({ phoneNumber: senderId, message: `Sorry, there was an error processing your donation: ${error.message}. Please try again later.` });
  }
}

export async function processIncomingWhatsAppMessage(message: any, metadata: any, contacts: any[]) {
  const messageType = message.type;
  const from = message.from; // Sender's WhatsApp ID
  const contactProfileName = contacts?.[0]?.profile?.name;

  console.log(`[WHATSAPP_BOT_INFO] Processing message type "${messageType}" from ${from} (Name: ${contactProfileName || 'N/A'})`);

  if (messageType === 'text') {
    const textBody = message.text.body.trim().toUpperCase();
    const commandParts = message.text.body.trim().split(/\s+/);
    const command = commandParts[0].toUpperCase();
    const args = commandParts.slice(1).join(' ');

    if (command === 'START') {
      await handleStartCommand(from);
    } else if (command === 'GIVE') {
      await handleGiveCommand(from, args, contactProfileName);
    } else if (command === 'DONATE') { // Alias for GIVE
       await handleGiveCommand(from, args, contactProfileName);
    } else {
      // Default response or help message
      const helpMessage = `Hi ${contactProfileName || 'there'}! I'm the Kipochi Bot.\n\nCommands:\n- Type 'START' for info on creating a campaign.\n- Type 'GIVE <amount> [campaign_id_or_keyword]' to donate (e.g., GIVE 500 school-fees).`;
      await sendWhatsAppMessage({ phoneNumber: from, message: helpMessage });
    }
  } else if (messageType === 'interactive') {
    // Handle interactive messages (e.g., button replies)
    // const interactiveResponse = message.interactive;
    // console.log('[WHATSAPP_BOT_INFO] Received interactive response:', interactiveResponse);
    // Example: if (interactiveResponse.type === 'button_reply') { ... }
    await sendWhatsAppMessage({ phoneNumber: from, message: "Thanks for your interaction! Button handling is coming soon." });

  } else {
    console.log(`[WHATSAPP_BOT_INFO] Received unhandled message type: ${messageType}`);
    await sendWhatsAppMessage({ phoneNumber: from, message: "I can only understand text messages and button clicks for now." });
  }
}
