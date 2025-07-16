
import React from 'react'; // Added this line
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { SidebarProvider } from "@/components/ui/sidebar";
import { CampaignsProvider } from '@/contexts/CampaignsContext';
import type { Campaign, UserProfile } from '@/lib/types'; // Import UserProfile
import { getCurrentUser } from '@/lib/auth';
import { campaignService } from '@/services/campaignService';


const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Kipochi - Fundraising Platform',
  description: 'WhatsApp-integrated fundraising and payments for East Africa.',
};

// Fetch initial campaign data from the new Prisma-backed service
async function getInitialCampaignsData(): Promise<Campaign[]> {
  try {
    const campaigns = await campaignService.getAll();
    return campaigns;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Failed to fetch initial campaign data:", errorMessage);
    // In case of DB error on first load, return an empty array
    // A more robust solution might have a static fallback or an error page
    return [];
  }
}


export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialCampaignsData = await getInitialCampaignsData();
  const currentUser = await getCurrentUser(); // Fetch current user

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <CampaignsProvider initialData={initialCampaignsData}>
          <SidebarProvider defaultOpen={true}>
            {/* Pass currentUser to a client component wrapper if AppLayout itself needs to be client */}
            {React.cloneElement(children as React.ReactElement, { currentUser })}
          </SidebarProvider>
        </CampaignsProvider>
        <Toaster />
      </body>
    </html>
  );
}
