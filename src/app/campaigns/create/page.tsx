"use client";
import React, { useEffect, useState } from 'react';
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

export default function CreateCampaignPage({ currentUser }: CreateCampaignPageProps) {
  const router = useRouter();

  if (currentUser === undefined) {
    return (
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
      <>
        <PageHeader title="Access Denied" />
        <main className="flex-1 p-6 flex flex-col items-center justify-center min-h-[calc(100vh-10rem)]">
          <AlertTriangle className="h-16 w-16 text-destructive mb-6" />
          <p className="text-xl text-foreground text-center mb-8">
            You do not have permission to create campaigns.
          </p>
          <Button onClick={() => router.push('/')}>
            Go to Homepage
          </Button>
        </main>
      </>
    );
  }

  return (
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
