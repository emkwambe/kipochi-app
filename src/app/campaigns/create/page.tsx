
"use client";
import React, { useEffect, useState } from 'react';
// Removed AppLayout import
import { PageHeader } from '@/components/layout/PageHeader';
import { CampaignForm } from '@/components/campaign/CampaignForm';
import { getCurrentUser } from '@/lib/auth';
import type { UserProfile } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Loader2, AlertTriangle } from 'lucide-react';

interface CreateCampaignPageProps {
  currentUser?: UserProfile | null; 
}

export default function CreateCampaignPage({ currentUser: initialUser }: CreateCampaignPageProps) {
  const [currentUser, setCurrentUser] = useState<UserProfile | null | undefined>(initialUser);
  const [isLoadingUser, setIsLoadingUser] = useState(initialUser === undefined);
  const router = useRouter();

  useEffect(() => {
    if (initialUser === undefined) { 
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
      // AppLayout removed
      <>
        <PageHeader title="Create New Campaign" />
        <main className="flex-1 p-6 flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-3 text-muted-foreground">Loading user information...</p>
        </main>
      </>
    );
  }

  if (!currentUser || (currentUser.role !== 'organizer' && currentUser.role !== 'admin' && currentUser.role !== 'corporate')) {
    return (
      // AppLayout removed
      <>
        <PageHeader title="Access Denied" />
        <main className="flex-1 p-6 flex flex-col items-center justify-center min-h-[calc(100vh-10rem)]"> {/* Added min-h for better centering if content is short */}
          <AlertTriangle className="h-16 w-16 text-destructive mb-6" /> {/* Increased icon size and margin */}
          <p className="text-xl text-foreground text-center mb-8"> {/* Changed to text-foreground and added text-center, mb */}
            You do not have permission to create campaigns.
          </p>
          <Button onClick={() => router.push('/')} className="mt-4"> {/* Ensured default (primary) button style is used */}
            Go to Homepage
          </Button>
        </main>
      </>
    );
  }

  return (
    // AppLayout removed
    <>
      <PageHeader title="Create New Campaign" />
      <main className="flex-1 p-4 md:p-6 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          <CampaignForm />
        </div>
      </main>
    </>
  );
}

