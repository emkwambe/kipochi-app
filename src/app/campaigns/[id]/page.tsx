
// src/app/campaigns/[id]/page.tsx
"use client";

// Removed AppLayout import
import { PageHeader } from '@/components/layout/PageHeader';
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DonationForm } from '@/components/campaign/DonationForm';
import { AlertTriangle as AlertTriangleIconLucide, CalendarDays, DollarSign, Gift, Info, Link as LinkIcon, Loader2, MessageSquare, ShieldCheck, User, Users, Shapes, RefreshCw, MinusCircle, CheckCircle2, FileText, PlayCircle, Clock, PauseCircle, Edit3, Handshake } from 'lucide-react'; // Added Handshake
import { formatDistanceToNow, format } from 'date-fns';
import React, { useState, useEffect, useCallback, useMemo } from 'react'; // Added useMemo
import { ImpactStoryForm } from '@/components/campaign/ImpactStoryForm';
import type { Campaign as CampaignType, ImpactStory, Donation, ReconciliationStatus, CampaignStatus, UserProfile, Pledge } from '@/lib/types'; // Added Pledge
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FormDescription as UiFormDescription } from '@/components/ui/form';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';


const getReconciliationIcon = (status?: ReconciliationStatus) => {
    switch (status) {
        case 'reconciled': return <CheckCircle2 className="h-3 w-3 text-green-500" />;
        case 'discrepancy': return <AlertTriangleIconLucide className="h-3 w-3 text-orange-500" />;
        case 'manual_review_needed': return <FileText className="h-3 w-3 text-blue-500" />;
        case 'pending_gateway': return <Loader2 className="h-3 w-3 text-yellow-500 animate-spin" />;
        case 'pending_internal': return <Loader2 className="h-3 w-3 text-purple-500 animate-spin" />;
        case 'unreconciled':
        default:
             return <MinusCircle className="h-3 w-3 text-gray-400" />;
    }
};

const getCampaignStatusBadgeVariant = (status?: CampaignStatus) => {
  switch (status) {
    case 'active': return 'default';
    case 'upcoming': return 'secondary';
    case 'ended': return 'outline';
    case 'paused': return 'destructive';
    case 'draft': return 'outline';
    default: return 'secondary';
  }
};

const getCampaignStatusIcon = (status?: CampaignStatus) => {
    switch (status) {
        case 'active': return <PlayCircle className="mr-1 h-3.5 w-3.5" />;
        case 'upcoming': return <Clock className="mr-1 h-3.5 w-3.5" />;
        case 'ended': return <CheckCircle2 className="mr-1 h-3.5 w-3.5" />;
        case 'paused': return <PauseCircle className="mr-1 h-3.5 w-3.5" />;
        case 'draft': return <Edit3 className="mr-1 h-3.5 w-3.5" />;
        default: return null;
    }
};

const getPledgeStatusIcon = (status?: Pledge['status']) => {
    switch (status) {
      case 'pending':
        return <Clock className="h-3 w-3 text-yellow-500" />;
      case 'fulfilled':
        return <CheckCircle2 className="h-3 w-3 text-green-500" />;
      case 'cancelled':
        return <MinusCircle className="h-3 w-3 text-red-500" />;
      default:
        return null;
    }
};

interface CampaignDetailPageProps { // Added for currentUser
  currentUser?: UserProfile | null;
}

export default function CampaignDetailPage({ currentUser }: CampaignDetailPageProps) {
  const params = useParams();
  const router = useRouter();
  const { getCampaignById, campaigns: allCampaigns, isLoading: isLoadingCampaigns } = useCampaignsContext();
  
  const [campaign, setCampaign] = useState<CampaignType | undefined>(undefined);

  useEffect(() => {
    if (!isLoadingCampaigns) { 
        const foundCampaign = getCampaignById(params.id as string);
        setCampaign(foundCampaign);
    }
  }, [params.id, getCampaignById, allCampaigns, isLoadingCampaigns]);

  const handleDonationSuccess = useCallback(() => {
    // Context updates trigger re-evaluation if allCampaigns changes
  }, []);

  const handleStoryAdded = useCallback((newStory: ImpactStory) => {
     // Context updates trigger re-evaluation if allCampaigns changes
  }, []);

  const totalPledgedAmount = useMemo(() => {
    if (!campaign || !campaign.pledges) return 0;
    return campaign.pledges.filter(p => p.status === 'pending').reduce((sum, pledge) => sum + pledge.amount, 0);
  }, [campaign]);
  
  if (isLoadingCampaigns) { 
     return (
      // AppLayout removed
      <>
        <PageHeader title="Loading Campaign..." />
        <main className="flex-1 p-4 md:p-6 flex flex-col items-center justify-center">
          <Loader2 className="h-16 w-16 text-primary animate-spin mb-4" />
          <p className="text-xl text-muted-foreground">Loading campaign details...</p>
        </main>
      </>
    );
  }

  if (!campaign && !isLoadingCampaigns) { 
    return (
      // AppLayout removed
      <>
        <PageHeader title="Campaign Not Found" />
        <main className="flex-1 p-4 md:p-6 flex flex-col items-center justify-center">
          <AlertTriangleIconLucide className="h-16 w-16 text-destructive mb-4" />
          <p className="text-xl text-muted-foreground">The campaign you are looking for does not exist.</p>
          <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
        </main>
      </>
    );
  }
  
  if(!campaign) { 
    return (
       // AppLayout removed
       <>
        <PageHeader title="Error" />
        <main className="flex-1 p-4 md:p-6 flex flex-col items-center justify-center">
           <p className="text-xl text-muted-foreground">Could not load campaign details.</p>
           <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
        </main>
      </>
    )
  }


  const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
  const timeAgo = campaign.startDate ? formatDistanceToNow(new Date(campaign.startDate), { addSuffix: true }) : 'N/A';
  const endDateFormatted = campaign.endDate ? new Date(campaign.endDate).toLocaleDateString() : 'Ongoing';

  const getDonationStatusIcon = (status?: Donation['status']) => {
    switch (status) {
      case 'succeeded':
        return <CheckCircle2 className="h-3 w-3 text-green-500" />;
      case 'pending':
        return <Loader2 className="h-3 w-3 text-yellow-500 animate-spin" />;
      case 'failed':
        return <MinusCircle className="h-3 w-3 text-red-500" />;
      case 'refunded':
        return <RefreshCw className="h-3 w-3 text-blue-500" />; 
      case 'disputed':
        return <AlertTriangleIconLucide className="h-3 w-3 text-orange-500" />;
      default:
        return null;
    }
  };


  return (
    // AppLayout removed
    <>
      <PageHeader title={campaign.name} />
      <main className="flex-1 p-4 md:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card className="overflow-hidden">
              {campaign.coverImage && (
                <div className="relative h-64 w-full md:h-96">
                  <Image
                    src={campaign.coverImage}
                    alt={campaign.name}
                    layout="fill"
                    objectFit="cover"
                    data-ai-hint="campaign event"
                  />
                </div>
              )}
              <CardHeader>
                <div className="flex justify-between items-start">
                    <CardTitle className="text-3xl">{campaign.name}</CardTitle>
                    <div className="flex flex-col items-end gap-2">
                       {campaign.status && (
                        <Badge variant={getCampaignStatusBadgeVariant(campaign.status)} className="capitalize text-sm flex items-center">
                            {getCampaignStatusIcon(campaign.status)}
                            {campaign.status}
                        </Badge>
                       )}
                      {campaign.isGroupOnly && (
                          <Badge variant="secondary" className="flex items-center gap-1.5">
                              <MessageSquare className="h-4 w-4" /> WhatsApp Group Campaign
                          </Badge>
                      )}
                      {campaign.allowsRecurringDonations && (
                        <Badge variant="outline" className="flex items-center gap-1.5 border-primary text-primary">
                          <RefreshCw className="h-4 w-4" /> Recurring Donations Enabled
                        </Badge>
                      )}
                    </div>
                </div>
                <CardDescription className="text-base pt-2">{campaign.description}</CardDescription>
                 {campaign.isGroupOnly && (
                   <div className="mt-3 space-y-2">
                    {campaign.whatsAppGroupId && (
                      <p className="text-sm text-muted-foreground">
                          Linked WhatsApp Group ID: <span className="font-medium">{campaign.whatsAppGroupId}</span>
                      </p>
                    )}
                    {campaign.whatsAppGroupInviteLink && (
                      <>
                       <Button variant="outline" size="sm" asChild>
                         <Link href={campaign.whatsAppGroupInviteLink} target="_blank" rel="noopener noreferrer">
                            <LinkIcon className="mr-2 h-4 w-4" />
                            Join WhatsApp Group
                         </Link>
                       </Button>
                       <UiFormDescription className="text-xs">
                          Join the group for live updates, discussions, and direct interaction with the campaign community.
                       </UiFormDescription>
                      </>
                    )}
                    <Alert variant="default" className="mt-2">
                        <ShieldCheck className="h-4 w-4" />
                        <AlertTitle>Group Admin Controls</AlertTitle>
                        <AlertDescription>
                          Group administration (adding/removing members, changing settings) is managed directly within WhatsApp by the group admins.
                        </AlertDescription>
                    </Alert>
                   </div>
                 )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-lg font-semibold text-primary">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.currentAmount)} net raised
                    </span>
                    <span className="text-sm text-muted-foreground">
                      Goal: {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.goalAmount)}
                    </span>
                  </div>
                  <Progress value={progress} className="h-4 [&>div]:bg-secondary" />
                  <div className="flex justify-between items-center mt-1">
                    <p className="text-left text-sm text-secondary-foreground">{Math.round(progress)}% funded</p>
                    {totalPledgedAmount > 0 && (
                      <p className="text-right text-sm text-blue-600 font-medium">
                        (+ {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(totalPledgedAmount)} pledged)
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 text-sm">
                  <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-md">
                    <User className="h-5 w-5 text-primary" />
                    <div>
                        <p className="text-muted-foreground">Organizer</p>
                        <p className="font-medium">{campaign.creatorName}</p>
                    </div>
                  </div>
                   <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-md">
                    <Shapes className="h-5 w-5 text-primary" /> 
                     <div>
                        <p className="text-muted-foreground">Category</p>
                        <p className="font-medium">{campaign.category || 'N/A'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-md">
                    <CalendarDays className="h-5 w-5 text-primary" />
                    <div>
                        <p className="text-muted-foreground">Started</p>
                        <p className="font-medium">{timeAgo}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-md">
                    <CalendarDays className="h-5 w-5 text-primary" />
                     <div>
                        <p className="text-muted-foreground">Ends</p>
                        <p className="font-medium">{endDateFormatted}</p>
                    </div>
                  </div>
                   <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-md">
                    <Users className="h-5 w-5 text-primary" />
                    <div>
                        <p className="text-muted-foreground">Successful Donations</p>
                        <p className="font-medium">{campaign.donations.filter(d => d.status === 'succeeded').length}</p>
                    </div>
                  </div>
                   <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-md">
                    <DollarSign className="h-5 w-5 text-primary" />
                     <div>
                        <p className="text-muted-foreground">Currency</p>
                        <p className="font-medium">{campaign.currency || 'KES'}</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card id="impact-story-form"> {/* Added id here */}
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Info className="h-6 w-6 text-primary"/> Impact Stories</CardTitle>
                <CardDescription>Updates on how your contributions are making a difference.</CardDescription>
              </CardHeader>
              <CardContent>
                {campaign.impactStories.length > 0 ? (
                  <div className="space-y-4">
                    {campaign.impactStories.map(story => (
                      <Card key={story.id} className="bg-card/50 p-4">
                        <CardTitle className="text-lg">{story.title}</CardTitle>
                        {story.summary && <CardDescription className="mt-1">{story.summary}</CardDescription>}
                        {story.mediaDataUri && (
                           story.mediaDataUri.startsWith('data:image') ?
                            <Image src={story.mediaDataUri} alt={story.title} width={300} height={200} className="mt-2 rounded-md object-cover" data-ai-hint="impact story" /> :
                           story.mediaDataUri.startsWith('data:video') ?
                            <video src={story.mediaDataUri} controls width="300" className="mt-2 rounded-md" data-ai-hint="impact story video"></video> :
                            story.mediaDataUri.startsWith('https://picsum.photos') ? 
                            <Image src={story.mediaDataUri} alt={story.title} width={300} height={200} className="mt-2 rounded-md object-cover" data-ai-hint="impact story placeholder" /> :
                            <p className="text-xs text-muted-foreground mt-2">Media preview unavailable for this type.</p>
                        )}
                         {story.mediaUrl && !story.mediaDataUri && ( 
                            <Image src={story.mediaUrl} alt={story.title} width={300} height={200} className="mt-2 rounded-md object-cover" data-ai-hint="impact story" />
                         )}
                        <p className="text-xs text-muted-foreground mt-2">Posted: {formatDistanceToNow(new Date(story.date), { addSuffix: true })}</p>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">No impact stories posted yet for this campaign.</p>
                )}
              </CardContent>
            </Card>
            <ImpactStoryForm 
              campaignId={campaign.id} 
              campaignName={campaign.name}
              isGroupCampaign={campaign.isGroupOnly}
              whatsAppGroupId={campaign.whatsAppGroupId}
              onStoryAdded={handleStoryAdded} 
            />
          </div>

          <div className="lg:col-span-1 space-y-6">
            <DonationForm campaign={campaign} onDonationSuccess={handleDonationSuccess} />
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Gift className="h-6 w-6 text-primary"/>Recent Donations</CardTitle>
              </CardHeader>
              <CardContent>
                {campaign.donations.length > 0 ? (
                  <ul className="space-y-3">
                    <TooltipProvider>
                    {campaign.donations.slice(0, 5).map(donation => ( 
                      <li key={donation.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-3 bg-muted/30 rounded-md">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <span>{getDonationStatusIcon(donation.status)}</span>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Status: {donation.status || 'N/A'}</p>
                                </TooltipContent>
                            </Tooltip>
                             <Tooltip>
                                <TooltipTrigger asChild>
                                     <span>{getReconciliationIcon(donation.reconciliationStatus)}</span>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <p>Recon: {donation.reconciliationStatus || 'Unreconciled'}
                                    {donation.gatewayTimestamp && ` (GW: ${format(new Date(donation.gatewayTimestamp), 'PPp')})`}
                                    </p>
                                </TooltipContent>
                            </Tooltip>
                            <p className="font-medium">{donation.donorName}</p>
                          </div>
                          <p className="text-xs text-muted-foreground ml-5">{formatDistanceToNow(new Date(donation.date), { addSuffix: true })}</p>
                          {donation.fees !== undefined && donation.fees > 0 && (
                            <p className="text-xs text-muted-foreground/80 ml-5">
                              (Fees: {new Intl.NumberFormat('en-US', { style: 'currency', currency: donation.currency || campaign.currency || 'KES' }).format(donation.fees)})
                            </p>
                          )}
                          {donation.recurringDetails && donation.recurringDetails.status === 'active' && (
                            <Badge variant="outline" className="mt-1 text-xs flex items-center gap-1 border-primary/50 text-primary/80 ml-5">
                              <RefreshCw className="h-3 w-3" />
                              {donation.recurringDetails.frequency === 'weekly' ? 'Weekly' : 'Monthly'}
                              {donation.recurringDetails.nextDonationDate && ` (Next: ${format(new Date(donation.recurringDetails.nextDonationDate), 'MMM d')})`}
                            </Badge>
                          )}
                        </div>
                        <span className="font-semibold text-primary mt-1 sm:mt-0">
                          {new Intl.NumberFormat('en-US', { style: 'currency', currency: donation.currency || campaign.currency || 'KES' }).format(donation.amount)}
                        </span>
                      </li>
                    ))}
                    </TooltipProvider>
                     {campaign.donations.length > 5 && (
                      <p className="text-center text-sm text-muted-foreground mt-3">And {campaign.donations.length - 5} more donations.</p>
                    )}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No donations yet. Be the first to contribute!</p>
                )}
              </CardContent>
            </Card>
            {campaign.pledges && campaign.pledges.length > 0 && (
               <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Handshake className="h-6 w-6 text-primary"/> Recent Pledges</CardTitle>
                </CardHeader>
                <CardContent>
                    <ul className="space-y-3">
                        <TooltipProvider>
                        {campaign.pledges.filter(p => p.status === 'pending').slice(0, 5).map(pledge => (
                            <li key={pledge.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-3 bg-muted/30 rounded-md">
                                <div>
                                    <div className="flex items-center gap-1.5">
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <span>{getPledgeStatusIcon(pledge.status)}</span>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                <p>Status: {pledge.status}</p>
                                            </TooltipContent>
                                        </Tooltip>
                                        <p className="font-medium">{pledge.userName}</p>
                                    </div>
                                    <p className="text-xs text-muted-foreground ml-5">Pledged: {formatDistanceToNow(new Date(pledge.pledgeDate), { addSuffix: true })}</p>
                                    {pledge.expectedFulfilmentDate && (
                                        <p className="text-xs text-muted-foreground ml-5">Expected by: {format(new Date(pledge.expectedFulfilmentDate), 'MMM d, yyyy')}</p>
                                    )}
                                </div>
                                <span className="font-semibold text-blue-600 mt-1 sm:mt-0">
                                    {new Intl.NumberFormat('en-US', { style: 'currency', currency: pledge.currency || campaign.currency || 'KES' }).format(pledge.amount)}
                                </span>
                            </li>
                        ))}
                        </TooltipProvider>
                        {campaign.pledges.filter(p => p.status === 'pending').length > 5 && (
                            <p className="text-center text-sm text-muted-foreground mt-3">And {campaign.pledges.filter(p => p.status === 'pending').length - 5} more pending pledges.</p>
                        )}
                         {campaign.pledges.filter(p => p.status === 'pending').length === 0 && (
                            <p className="text-muted-foreground">No pending pledges for this campaign.</p>
                        )}
                    </ul>
                </CardContent>
               </Card>
            )}
          </div>
        </div>
      </main>
    </>
  );
}

