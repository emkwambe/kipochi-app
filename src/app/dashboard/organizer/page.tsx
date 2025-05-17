
// src/app/dashboard/organizer/page.tsx
"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { AppLayout } from '@/components/layout/AppLayout'; // AppLayout might be passed currentUser
import { PageHeader } from '@/components/layout/PageHeader';
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import type { Campaign as CampaignType, UserProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Eye, Edit3, BarChart2, Loader2, AlertTriangle, FileText as AddStoryIcon } from 'lucide-react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { getCurrentUser } from '@/lib/auth';
import { useRouter } from 'next/navigation';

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

interface OrganizerDashboardPageProps {
  currentUser?: UserProfile | null; // Prop passed from AppLayout/RootLayout
}

export default function OrganizerDashboardPage({ currentUser: initialUser }: OrganizerDashboardPageProps) {
  const { campaigns, isLoading: isLoadingCampaigns } = useCampaignsContext();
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
          console.error("Error fetching current user:", error);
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

  const organizerCampaigns = useMemo(() => {
    if (isLoadingCampaigns || isLoadingUser || !currentUser) return [];
    // Admins can see all campaigns on this dashboard for now, or filter by specific organizer if needed later.
    // Organizers see only their own.
    if (currentUser.role === 'admin') return campaigns;
    return campaigns.filter(campaign => campaign.creatorId === currentUser.id);
  }, [campaigns, isLoadingCampaigns, currentUser, isLoadingUser]);

  if (isLoadingCampaigns || isLoadingUser || currentUser === undefined) {
    return (
      <AppLayout currentUser={currentUser}> {/* Pass currentUser for consistent sidebar */}
        <PageHeader title="My Campaigns Dashboard" />
        <main className="flex-1 p-6 flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-3 text-muted-foreground">Loading your campaigns...</p>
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
          <p className="text-xl text-muted-foreground">You do not have permission to view this page.</p>
          <Button onClick={() => router.push('/')} className="mt-4">
            Go to Homepage
          </Button>
        </main>
      </AppLayout>
    );
  }

  return (
    <AppLayout currentUser={currentUser}>
      <PageHeader title={`${currentUser.role === 'admin' ? 'All Campaigns' : 'My Campaigns'} (${organizerCampaigns.length})`} />
      <main className="flex-1 p-4 md:p-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Your Fundraising Campaigns</CardTitle>
            <CardDescription>
              Overview of all campaigns {currentUser.role === 'admin' ? 'in the system' : 'you have created'}. Manage impact stories and view performance.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {organizerCampaigns.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-lg text-muted-foreground mb-2">
                  {currentUser.role === 'admin' ? 'There are no campaigns in the system yet.' : "You haven't created any campaigns yet."}
                </p>
                {(currentUser.role === 'organizer' || currentUser.role === 'corporate' || currentUser.role === 'admin') && (
                  <Button asChild>
                    <Link href="/campaigns/create">Create {currentUser.role === 'admin' ? 'a Campaign' : 'Your First Campaign'}</Link>
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Campaign Name</TableHead>
                       {currentUser.role === 'admin' && <TableHead>Organizer</TableHead>}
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
                          {currentUser.role === 'admin' && <TableCell>{campaign.creatorName}</TableCell>}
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
      </main>
    </AppLayout>
  );
}
