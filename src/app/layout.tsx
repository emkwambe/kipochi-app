import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { CampaignsProvider } from '@/contexts/CampaignsContext';
import { getCurrentUser } from '@/lib/auth';
import { AppLayout } from '@/components/layout/AppLayout';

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

// Data fetching is now client-side in CampaignsProvider to avoid server-side DB issues during build.
// User data is fetched once here and passed to the client-side AppLayout.
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const currentUser = await getCurrentUser();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <CampaignsProvider>
           <AppLayout currentUser={currentUser}>
              {children}
            </AppLayout>
        </CampaignsProvider>
        <Toaster />
      </body>
    </html>
  );
}
