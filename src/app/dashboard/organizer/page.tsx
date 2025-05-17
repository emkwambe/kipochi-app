
// src/app/dashboard/organizer/page.tsx
"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import type { Campaign as CampaignType, UserProfile } from '@/lib/types'; // Assuming UserProfile is available
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Eye, Edit3, BarChart2, Loader2, AlertTriangle, FileText as AddStoryIcon } from 'lucide-react'; // Added FileText as AddStoryIcon
import { formatDistanceToNow, parseISO } from 'date-fns';
import { getCurrentUser } from '@/lib/auth'; // Assuming this function can be called client-side or adapted


// Mock current user for development until full auth context is pervasive
// In a real app, this would come from an AuthContext or session
const MOCK_ORGANIZER_ID = "user-mchanga-admin"; // Corresponds to an ID in your mock users or Campaign creatorId

const formatCurrency = (amount: number, currency: string = 'KES') => {
    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 0,
    }).format(amount);
};

const getCampaignStatusBadgeVariant = (status?: CampaignType['status']) => {
  switch (status) {
    case 'active': return 'default';
    case 'upcoming': return 'secondary';
    case 'ended': return 'outline';
    case 'paused': return 'destructive';
    case 'draft': return 'outline';
    default: return 'secondary';
  }
};


export default function OrganizerDashboardPage() {
  const { campaigns, isLoading: isLoadingCampaigns } = useCampaignsContext();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);

  useEffect(() => {
    async function fetchUser() {
      setIsLoadingUser(true);
      try {
        // In a real app, getCurrentUser might be async and involve an API call if session is server-managed
        // For this client component, if getCurrentUser is from 'use server' context,
        // it might need to be called differently or user passed via props/context.
        // For now, assuming it can resolve or we use a mock.
        const user = await getCurrentUser(); // Adapt if this can't be called directly
        setCurrentUser(user || { id: MOCK_ORGANIZER_ID, name: "Mock Organizer", email: "org@example.com", role: "organizer" } as UserProfile);
      } catch (error) {
        console.error("Error fetching current user:", error);
        // Fallback to mock if auth fails in this context
        setCurrentUser({ id: MOCK_ORGANIZER_ID, name: "Mock Organizer", email: "org@example.com", role: "organizer" } as UserProfile);
      } finally {
        setIsLoadingUser(false);
      }
    }
    fetchUser();
  }, []);

  const organizerCampaigns = useMemo(() => {
    if (isLoadingCampaigns || isLoadingUser || !currentUser) return [];
    return campaigns.filter(campaign => campaign.creatorId === currentUser.id);
  }, [campaigns, isLoadingCampaigns, currentUser, isLoadingUser]);

  if (isLoadingCampaigns || isLoadingUser) {
    return (
      <AppLayout>
        <PageHeader title="My Campaigns Dashboard" />
        <main className="flex-1 p-6 flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-3 text-muted-foreground">Loading your campaigns...</p>
        </main>
      </AppLayout>
    );
  }

  if (!currentUser || currentUser.role !== 'organizer' && currentUser.role !== 'admin') {
     return (
      <AppLayout>
        <PageHeader title="Access Denied" />
        <main className="flex-1 p-6 flex flex-col items-center justify-center">
          <AlertTriangle className="h-12 w-12 text-destructive mb-4" />
          <p className="text-xl text-muted-foreground">You do not have permission to view this page.</p>
          <Button asChild className="mt-4">
            <Link href="/">Go to Homepage</Link>
          </Button>
        </main>
      </AppLayout>
    );
  }


  return (
    <AppLayout>
      <PageHeader title={`My Campaigns Dashboard (${organizerCampaigns.length})`} />
      <main className="flex-1 p-4 md:p-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Your Fundraising Campaigns</CardTitle>
            <CardDescription>
              Overview of all campaigns you have created. Manage impact stories and view performance.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {organizerCampaigns.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-lg text-muted-foreground mb-2">You haven't created any campaigns yet.</p>
                <Button asChild>
                  <Link href="/campaigns/create">Create Your First Campaign</Link>
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Campaign Name</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Net Raised</TableHead>
                      <TableHead className="text-right">Goal</TableHead>
                      <TableHead className="text-center">Progress</TableHead>
                      <TableHead className="text-center">Donations</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {organizerCampaigns.map((campaign) => {
                      const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
                      const successfulDonations = campaign.donations.filter(d => d.status === 'succeeded').length;
                      return (
                        <TableRow key={campaign.id}>
                          <TableCell className="font-medium max-w-xs truncate" title={campaign.name}>{campaign.name}</TableCell>
                          <TableCell>
                            <Badge variant={getCampaignStatusBadgeVariant(campaign.status)} className="capitalize">
                              {campaign.status || 'N/A'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">{formatCurrency(campaign.currentAmount, campaign.currency)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(campaign.goalAmount, campaign.currency)}</TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-2">
                                <Progress value={progress} className="h-2 w-20 [&>div]:bg-secondary" /> 
                                <span className="text-xs text-muted-foreground">{Math.round(progress)}%</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">{successfulDonations}</TableCell>
                          <TableCell>{formatDistanceToNow(parseISO(campaign.createdAt || campaign.startDate), { addSuffix: true })}</TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                                <Button variant="ghost" size="icon" asChild title="View Public Page">
                                    <Link href={`/campaigns/${campaign.id}`}><Eye className="h-4 w-4" /></Link>
                                </Button>
                                <Button variant="ghost" size="icon" asChild title="Add Impact Story">
                                    <Link href={`/campaigns/${campaign.id}#impact-story-form`}><AddStoryIcon className="h-4 w-4" /></Link>
                                </Button>
                                {/* Placeholder for future actions */}
                                <Button variant="ghost" size="icon" title="Edit Campaign (Coming Soon)" disabled> 
                                    <Edit3 className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" title="View Analytics (Coming Soon)" disabled>
                                    <BarChart2 className="h-4 w-4" />
                                </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Future sections: e.g., Quick Add Impact Story, Overall Stats */}
      </main>
    </AppLayout>
  );
}

