// src/app/page.tsx
"use client";
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { CampaignCard } from '@/components/campaign/CampaignCard';
import Link from 'next/link';
import { PlusCircle, Loader2 } from 'lucide-react'; 
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import React, { useState, useMemo } from 'react';

// Placeholder for user role - in a real app, this would come from an auth context
// const userRole = 'organizer'; // or 'admin', 'donor'
// For now, the createCampaignAction itself will perform RBAC.

export default function HomePage() {
  const { campaigns, isLoading: isLoadingCampaigns } = useCampaignsContext(); 
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest');

  const categories = useMemo(() => {
    if (isLoadingCampaigns || !campaigns) return ['all'];
    const allCategories = new Set(campaigns.map(c => c.category).filter(Boolean) as string[]);
    return ['all', ...Array.from(allCategories)];
  }, [campaigns, isLoadingCampaigns]);

  const filteredAndSortedCampaigns = useMemo(() => {
    if (isLoadingCampaigns || !campaigns) return [];
    
    let filtered = campaigns.filter(campaign =>
      campaign.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      campaign.description.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (categoryFilter !== 'all') {
      filtered = filtered.filter(campaign => campaign.category === categoryFilter);
    }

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
    }
    return filtered;
  }, [campaigns, searchTerm, categoryFilter, sortOrder, isLoadingCampaigns]);

  return (
    <AppLayout>
      <PageHeader
        title="Active Campaigns"
        actions={
          // RBAC: The createCampaignAction itself is protected.
          // For a better UX, this button could be hidden if the user isn't authorized.
          // This requires a global user context which is not fully implemented here.
          <Link href="/campaigns/create" passHref>
            <Button>
              <PlusCircle className="mr-2 h-4 w-4" /> Create Campaign
            </Button>
          </Link>
        }
      />
      <main className="flex-1 p-4 md:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-card rounded-lg shadow">
          <Input
            type="search"
            placeholder="Search campaigns..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="md:col-span-1"
            disabled={isLoadingCampaigns}
          />
          <Select value={categoryFilter} onValueChange={setCategoryFilter} disabled={isLoadingCampaigns}>
            <SelectTrigger className="md:col-span-1">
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
          <Select value={sortOrder} onValueChange={setSortOrder} disabled={isLoadingCampaigns}>
            <SelectTrigger className="md:col-span-1">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest First</SelectItem>
              <SelectItem value="oldest">Oldest First</SelectItem>
              <SelectItem value="goal">Closest to Goal</SelectItem>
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
    </AppLayout>
  );
}
