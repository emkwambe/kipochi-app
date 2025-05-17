
"use client";
import React, { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { CampaignForm } from '@/components/campaign/CampaignForm';
import { getCurrentUser } from '@/lib/auth';
import type { UserProfile } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Loader2, AlertTriangle } from 'lucide-react';

interface CreateCampaignPageProps {
  currentUser?: UserProfile | null; // Prop passed from AppLayout/RootLayout
}

export default function CreateCampaignPage({ currentUser: initialUser }: CreateCampaignPageProps) {
  const [currentUser, setCurrentUser] = useState<UserProfile | null | undefined>(initialUser);
  const [isLoadingUser, setIsLoadingUser] = useState(initialUser === undefined);
  const router = useRouter();

  useEffect(() => {
    if (initialUser === undefined) { // Only fetch if not passed as prop
      async function fetchUser() {
        setIsLoadingUser(true);
        try {
          const user = await getCurrentUser();
          setCurrentUser(user);
        } catch (error) {
          console.error("Error fetching current user for Create Campaign page:", error);
          setCurrentUser(null);
        } finally {
          setIsLoadingUser(false);
        }
      }
      fetchUser();
    } else {
        setCurrentUser(initialUser);
        setIsLoadingUser(false);
    }
  }, [initialUser]);

  if (isLoadingUser || currentUser === undefined) {
    return (
      <AppLayout currentUser={currentUser}> {/* Pass consistent currentUser */}
        <PageHeader title="Create New Campaign" />
        <main className="flex-1 p-6 flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-3 text-muted-foreground">Loading user information...</p>
        </main>
      </AppLayout>
    );
  }

  if (!currentUser || (currentUser.role !== 'organizer' && currentUser.role !== 'admin' && currentUser.role !== 'corporate')) {
    return (
      <AppLayout currentUser={currentUser}>
        <PageHeader title="Access Denied" />
        <main className="flex-1 p-6 flex flex-col items-center justify-center">
          <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
          <p className="text-xl text-muted-foreground">You do not have permission to create campaigns.</p>
          <Button onClick={() => router.push('/')} className="mt-4">
            Go to Homepage
          </Button>
        </main>
      </AppLayout>
    );
  }

  return (
    <AppLayout currentUser={currentUser}>
      <PageHeader title="Create New Campaign" />
      <main className="flex-1 p-4 md:p-6 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          <CampaignForm />
        </div>
      </main>
    </AppLayout>
  );
}
