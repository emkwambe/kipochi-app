// Please note: This file should be marked with "use server" at the top
// if you are using Next.js App Router and this file contains Server Actions.
// However, the build system might add this directive automatically or require it
// depending on the Next.js version and configuration.
// For clarity, I'm adding it as a comment.
"use server";

import { generateAutomatedReceipt } from "@/ai/flows/generate-receipt";
import { generateImpactStorySummary } from "@/ai/flows/generate-impact-summary";
import { sendWhatsAppMessage, type SendWhatsAppMessageOutput } from "@/ai/flows/send-whatsapp-message";
import type { Campaign, Donation, ImpactStory } from "./types";

// Helper to generate pseudo-UUID (if uuid package is not available)
const pseudoUuidV4 = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};


export async function createCampaignAction(
  data: Omit<Campaign, "id" | "currentAmount" | "donations" | "impactStories" | "startDate">
): Promise<Campaign> {
  console.log("Server Action: Creating campaign", data);
  // **DATABASE INTERACTION POINT**
  // In a real application, you would:
  // 1. Connect to your PostgreSQL database.
  // 2. Execute an INSERT statement to save the new campaign data.
  //    - Generate a unique ID (e.g., using database's UUID generation or a library).
  //    - Set currentAmount to 0.
  //    - Initialize donations and impactStories as empty arrays or handle via related tables.
  //    - Set startDate to the current timestamp.
  // 3. Return the newly created campaign object (including the database-generated ID).

  const newCampaign: Campaign = {
    ...data,
    id: data.name.toLowerCase().replace(/\s+/g, '-') + '-' + pseudoUuidV4().slice(0,4), // Simulated ID
    currentAmount: 0,
    donations: [],
    impactStories: [],
    startDate: new Date().toISOString(),
    currency: data.currency || 'KES',
    isGroupOnly: data.isGroupOnly || false,
    whatsAppGroupId: data.whatsAppGroupId || undefined,
  };
  
  // Simulate network latency for database operation
  await new Promise(resolve => setTimeout(resolve, 500)); 
  
  return newCampaign;
}

interface MakeDonationInput {
  campaignId: string;
  campaignName: string;
  donorName: string;
  amount: number;
  currency: string;
}

interface MakeDonationOutput extends Omit<Donation, 'id'> {
 receiptImage: string;
}

export async function makeDonationAction(
  input: MakeDonationInput
): Promise<MakeDonationOutput> {
  console.log("Server Action: Making donation", input);
  
  // **DATABASE INTERACTION POINT**
  // In a real application, you would:
  // 1. Connect to your PostgreSQL database.
  // 2. Start a transaction.
  // 3. INSERT the new donation record into a 'donations' table, linking it to the campaignId.
  //    - Generate a unique transaction ID.
  //    - Record the donation date.
  // 4. UPDATE the 'campaigns' table: increment currentAmount for the given campaignId.
  // 5. Commit the transaction.
  // 6. Generate the receipt (as currently done).
  // 7. Return the new donation details.

  const transactionId = pseudoUuidV4().slice(0, 10).toUpperCase(); // Simulated
  const donationDate = new Date();

  let receiptImage = "https://picsum.photos/seed/defaultreceipt/300/450"; 
  try {
    const receiptOutput = await generateAutomatedReceipt({
      donorName: input.donorName,
      amount: input.amount,
      campaignName: input.campaignName,
      transactionId: transactionId,
      date: donationDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    });
    if (receiptOutput.receiptImage) {
      receiptImage = receiptOutput.receiptImage;
    } else {
      console.warn("AI receipt generation did not return an image. Using placeholder.");
    }
  } catch (error) {
    console.error("Error generating AI receipt:", error);
  }
  
  // Simulate network latency for database operation
  await new Promise(resolve => setTimeout(resolve, 1000));

  return {
    donorName: input.donorName,
    amount: input.amount,
    transactionId: transactionId,
    date: donationDate.toISOString(),
    receiptImage: receiptImage,
    currency: input.currency,
  };
}

interface GenerateStorySummaryInput {
  campaignId: string;
  title: string;
  mediaDataUri: string; // For AI processing
  // In a real DB scenario, you might also pass mediaUrl if it's already uploaded
}

interface GenerateStorySummaryOutput extends Omit<ImpactStory, 'id' | 'date' | 'campaignId' > {}


export async function generateStorySummaryAction(
  input: GenerateStorySummaryInput
): Promise<GenerateStorySummaryOutput> {
  console.log("Server Action: Generating story summary for campaign", input.campaignId);
  
  // Generate summary using AI
  let summary = "Impact story summary generated by AI."; 
  try {
    const summaryOutput = await generateImpactStorySummary({
      mediaDataUri: input.mediaDataUri,
    });
    if (summaryOutput.summary) {
      summary = summaryOutput.summary;
    } else {
       console.warn("AI story summary generation did not return text. Using placeholder.");
    }
  } catch (error) {
    console.error("Error generating AI story summary:", error);
  }

  // **DATABASE INTERACTION POINT**
  // In a real application, you would:
  // 1. Connect to your PostgreSQL database.
  // 2. INSERT the new impact story into an 'impact_stories' table.
  //    - Link it to the campaignId.
  //    - Store the title, AI-generated summary, mediaDataUri (or a URL if media is stored elsewhere), and current date.
  //    - Generate a unique ID for the story.
  // 3. Return the relevant parts of the created story object.

  // Simulate network latency for AI processing and potential DB write
  await new Promise(resolve => setTimeout(resolve, 1500));

  // This return structure assumes the client will handle ID and date generation for the context,
  // or that the context is updated after this action and a subsequent fetch.
  // For consistency, the returned object from a DB write would include the ID and date.
  return {
    title: input.title,
    summary: summary,
    mediaDataUri: input.mediaDataUri, 
    // mediaUrl: would be set if media was uploaded to storage and URL obtained
  };
}

interface NotifyWhatsAppGroupInput {
  groupId: string;
  campaignName: string;
  storyTitle: string;
  storySummary?: string;
}

export async function notifyWhatsAppGroupAboutStoryAction(
  input: NotifyWhatsAppGroupInput
): Promise<SendWhatsAppMessageOutput> {
  // This action primarily interacts with an external service (WhatsApp simulation)
  // and typically wouldn't directly write to the campaign/donation database itself,
  // though it might log the notification attempt.
  console.log("Server Action: Notifying WhatsApp group about new story", input);
  const message = `📣 New Impact Story for "${input.campaignName}"!\n\nTitle: ${input.storyTitle}\n${input.storySummary ? `Summary: ${input.storySummary}\n` : ''}\nCheck out the campaign page for more details.`;

  try {
    const result = await sendWhatsAppMessage({
      phoneNumber: input.groupId, 
      message: message,
    });
    return result;
  } catch (error) {
    console.error("Error sending WhatsApp notification via action:", error);
    return {
      success: false,
      error: "Failed to send WhatsApp notification due to an internal error.",
    };
  }
}

interface NotifyGroupCampaignCreatedInput {
  groupId: string;
  campaignName: string;
}

export async function notifyGroupCampaignCreatedAction(
  input: NotifyGroupCampaignCreatedInput
): Promise<SendWhatsAppMessageOutput> {
  // Similar to the above, this interacts with an external service.
  console.log("Server Action: Notifying WhatsApp group about new campaign creation", input);
  const message = `Salaam! A new Kipochi fundraising campaign "${input.campaignName}" has been set up for this group. Let's make it a success! 🎉`;

  try {
    const result = await sendWhatsAppMessage({
      phoneNumber: input.groupId, 
      message: message,
    });
    return result;
  } catch (error) {
    console.error("Error sending WhatsApp notification for new campaign:", error);
    return {
      success: false,
      error: "Failed to send WhatsApp notification for new campaign due to an internal error.",
    };
  }
}
