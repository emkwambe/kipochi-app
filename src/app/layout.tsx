import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { SidebarProvider } from "@/components/ui/sidebar";
import { CampaignsProvider } from '@/contexts/CampaignsContext';
import type { Campaign } from '@/lib/types'; // Import Campaign type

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

// Simulate fetching initial campaign data (replace with actual DB call in a real app)
async function getInitialCampaignsData(): Promise<Campaign[]> {
  // In a real application, this would fetch from your PostgreSQL database
  // For now, we'll use the mock data structure.
  // This data should ideally be structured exactly as your Campaign type.
  // To avoid circular dependencies or directly importing mock data here,
  // we'll return a structure that CampaignsContext expects.
  // For the purpose of this simulation, we'll return the same structure as initialCampaigns from CampaignsContext.
  // A more robust solution would be to have a dedicated service or API endpoint for this.
  
  // Replicating the structure of initialCampaigns for simulation purposes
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

  return [
    {
      id: 'school-fees-drive-1',
      name: 'Kibera School Fees Drive',
      description: 'Help us send 50 children in Kibera to school this year. Every shilling counts towards books, uniforms, and tuition for these bright young minds. Join us in making a difference in their lives and empowering the next generation through education.',
      goalAmount: 500000,
      currentAmount: 125000,
      creatorName: 'Alice Wangari',
      startDate: new Date(2024, 5, 1).toISOString(),
      endDate: new Date(2024, 11, 31).toISOString(),
      currency: 'KES',
      category: 'Education',
      coverImage: 'https://picsum.photos/seed/kibera-school/600/400',
      isGroupOnly: false,
      donations: [
        { id: pseudoUuidV4(), donorName: 'John Doe', amount: 5000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 5, 15, 10, 30).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt1/300/450' },
        { id: pseudoUuidV4(), donorName: 'Jane Smith', amount: 10000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 5, 16, 14,0).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt2/300/450'  },
      ],
      impactStories: [
        {id: pseudoUuidV4(), campaignId: 'school-fees-drive-1', title: "Mary's New Books!", summary: "Thanks to your generous donations, little Mary received her new school books and uniform today! She's excited to start the new term.", date: new Date(2024, 5, 20).toISOString(), mediaDataUri: 'https://picsum.photos/seed/story_mary/400/300', mediaUrl: 'https://picsum.photos/seed/story_mary/400/300' }
      ],
    },
    {
      id: 'community-health-clinic-2',
      name: 'Maji Moto Health Clinic Equipment',
      description: 'Our community clinic in Maji Moto needs vital medical equipment to provide better healthcare. We are fundraising for a new ultrasound machine and basic diagnostic tools. Your support can save lives.',
      goalAmount: 1200000,
      currentAmount: 450000,
      creatorName: 'Dr. David Okello',
      startDate: new Date(2024, 6, 1).toISOString(),
      currency: 'KES',
      category: 'Health',
      coverImage: 'https://picsum.photos/seed/maji-moto-clinic/600/400',
      isGroupOnly: true,
      whatsAppGroupId: 'XYZ123GROUPID456',
      donations: [
         { id: pseudoUuidV4(), donorName: 'Global Charity Fund', amount: 150000, transactionId: pseudoUuidV4().slice(0,8).toUpperCase(), date: new Date(2024, 6, 10, 9,0).toISOString(), currency: 'KES', receiptImage: 'https://picsum.photos/seed/receipt3/300/450'  },
      ],
      impactStories: [],
    },
  ];
}


export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialCampaignsData = await getInitialCampaignsData();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <CampaignsProvider initialData={initialCampaignsData}>
          <SidebarProvider defaultOpen={true}>
            {children}
          </SidebarProvider>
        </CampaignsProvider>
        <Toaster />
      </body>
    </html>
  );
}
