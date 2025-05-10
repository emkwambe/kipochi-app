"use client";
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { CampaignForm } from '@/components/campaign/CampaignForm';

export default function CreateCampaignPage() {
  return (
    <AppLayout>
      <PageHeader title="Create New Campaign" />
      <main className="flex-1 p-4 md:p-6 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          <CampaignForm />
        </div>
      </main>
    </AppLayout>
  );
}
