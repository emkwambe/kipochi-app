// src/app/page.tsx
"use client";
// Removed AppLayout import as pages should not wrap themselves in AppLayout
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { CampaignCard } from '@/components/campaign/CampaignCard';
import Link from 'next/link';
import { PlusCircle, Loader2 } from 'lucide-react'; 
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import React, { useState, useMemo } from 'react';
import type { CampaignStatus, UserProfile } from '@/lib/types'; // Ensure UserProfile is imported

interface HomePageProps {
  currentUser?: UserProfile | null;
}

export default function HomePage({ currentUser }: HomePageProps) {
  const { campaigns, isLoading: isLoadingCampaigns } = useCampaignsContext(); 
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | 'all'>('all');
  const [sortOrder, setSortOrder] = useState('newest');

  const categories = useMemo(() => {
    if (isLoadingCampaigns || !campaigns) return ['all'];
    const allCategories = new Set(campaigns.map(c => c.category).filter(Boolean) as string[]);
    return ['all', ...Array.from(allCategories).sort()];
  }, [campaigns, isLoadingCampaigns]);

  const campaignStatuses: Array<CampaignStatus | 'all'> = ['all', 'active', 'upcoming', 'ended', 'draft', 'paused'];


  const filteredAndSortedCampaigns = useMemo(() => {
    if (isLoadingCampaigns || !campaigns) return [];
    
    let filtered = campaigns.filter(campaign =>
      (campaign.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      campaign.description.toLowerCase().includes(searchTerm.toLowerCase())) &&
      (categoryFilter === 'all' || campaign.category === categoryFilter) &&
      (statusFilter === 'all' || campaign.status === statusFilter)
    );

    if (sortOrder === 'newest') {
      filtered.sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
    } else if (sortOrder === 'oldest') {
      filtered.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
    } else if (sortOrder === 'goal') {
      filtered.sort((a, b) => {
        const progressA = a.goalAmount > 0 ? (a.currentAmount / a.goalAmount) : 0;
        const progressB = b.goalAmount > 0 ? (b.currentAmount / b.goalAmount) : 0;
        return progressB - progressA; // Sort by most funded
      });
    } else if (sortOrder === 'endDateSoonest') {
        filtered.sort((a,b) => {
            if (!a.endDate) return 1; // Campaigns without end date go last
            if (!b.endDate) return -1;
            return new Date(a.endDate).getTime() - new Date(b.endDate).getTime();
        });
    } else if (sortOrder === 'endDateLatest') {
         filtered.sort((a,b) => {
            if (!a.endDate) return 1;
            if (!b.endDate) return -1;
            return new Date(b.endDate).getTime() - new Date(a.endDate).getTime();
        });
    }
    return filtered;
  }, [campaigns, searchTerm, categoryFilter, statusFilter, sortOrder, isLoadingCampaigns]);

  const canCreateCampaign = currentUser && (currentUser.role === 'admin' || currentUser.role === 'organizer' || currentUser.role === 'corporate');

  return (
    <>
      <PageHeader
        title="Active Campaigns"
        actions={
          <Button asChild disabled={!canCreateCampaign}>
            <Link href="/campaigns/create">
              <PlusCircle className="mr-2 h-4 w-4" /> Create Campaign
            </Link>
          </Button>
        }
      />
      <main className="flex-1 p-4 md:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-card rounded-lg shadow">
          <Input
            type="search"
            placeholder="Search campaigns..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="lg:col-span-1"
            disabled={isLoadingCampaigns}
          />
          <Select value={categoryFilter} onValueChange={setCategoryFilter} disabled={isLoadingCampaigns}>
            <SelectTrigger className="lg:col-span-1">
              <SelectValue placeholder="Filter by category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map(category => (
                <SelectItem key={category} value={category}>
                  {category === 'all' ? 'All Categories' : category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
           <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as CampaignStatus | 'all')} disabled={isLoadingCampaigns}>
            <SelectTrigger className="lg:col-span-1">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              {campaignStatuses.map(status => (
                <SelectItem key={status} value={status} className="capitalize">
                  {status === 'all' ? 'All Statuses' : status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sortOrder} onValueChange={setSortOrder} disabled={isLoadingCampaigns}>
            <SelectTrigger className="lg:col-span-1">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest First</SelectItem>
              <SelectItem value="oldest">Oldest First</SelectItem>
              <SelectItem value="goal">Closest to Goal</SelectItem>
              <SelectItem value="endDateSoonest">End Date (Soonest)</SelectItem>
              <SelectItem value="endDateLatest">End Date (Latest)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoadingCampaigns ? (
          <div className="text-center py-10">
            <Loader2 className="mx-auto h-12 w-12 text-primary animate-spin mb-4" />
            <p className="text-xl text-muted-foreground">Loading campaigns...</p>
          </div>
        ) : filteredAndSortedCampaigns.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAndSortedCampaigns.map((campaign) => (
              <CampaignCard key={campaign.id} campaign={campaign} />
            ))}
          </div>
        ) : (
          <div className="text-center py-10">
            <p className="text-xl text-muted-foreground">No campaigns found.</p>
            <p className="text-sm text-muted-foreground mt-2">Try adjusting your search or filters, or start a new campaign!</p>
          </div>
        )}
      </main>
    </>
  );
}
