// src/app/campaigns/[id]/page.tsx
"use client";

import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DonationForm } from '@/components/campaign/DonationForm';
import { AlertTriangle, CalendarDays, DollarSign, Gift, ImagePlus, Info, Loader2, MessageSquare, User, Users, Shapes } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import React, { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { generateStorySummaryAction, notifyWhatsAppGroupAboutStoryAction } from '@/lib/actions';
import type { Campaign as CampaignType, ImpactStory } from '@/lib/types';
import { Badge } from '@/components/ui/badge';

interface ImpactStoryFormProps {
  campaignId: string;
  campaignName: string;
  isGroupCampaign?: boolean;
  whatsAppGroupId?: string;
  onStoryAdded: (newStory: ImpactStory) => void;
}

const ImpactStoryForm = ({ campaignId, campaignName, isGroupCampaign, whatsAppGroupId, onStoryAdded }: ImpactStoryFormProps) => {
  const [title, setTitle] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { addImpactStory } = useCampaignsContext();

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setMediaFile(event.target.files[0]);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title || !mediaFile) {
      toast({ title: "Missing fields", description: "Please provide a title and select a media file.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);

    try {
      const reader = new FileReader();
      reader.readAsDataURL(mediaFile);
      reader.onloadend = async () => {
        const mediaDataUri = reader.result as string;
        
        // Call the server action to generate summary and "save" the story
        const summaryResult = await generateStorySummaryAction({
          campaignId,
          title,
          mediaDataUri,
        });

        // Prepare story data for context update based on server action response
        const storyDataForContext: Omit<ImpactStory, 'id' | 'date'> = {
          campaignId,
          title: summaryResult.title, // Use title from input or potentially from server if it can change
          summary: summaryResult.summary,
          mediaDataUri: summaryResult.mediaDataUri, // Use mediaDataUri from server action if it could be processed/changed
        };
        
        // Add to client-side context
        const addedStory = addImpactStory(campaignId, storyDataForContext);


        if (addedStory) {
             toast({ title: "Impact Story Added", description: `"${addedStory.title}" has been posted.`, variant: "default" });
             
             if (isGroupCampaign && whatsAppGroupId) {
                notifyWhatsAppGroupAboutStoryAction({
                    groupId: whatsAppGroupId,
                    campaignName: campaignName,
                    storyTitle: addedStory.title,
                    storySummary: addedStory.summary,
                }).then(response => {
                    if (response.success) {
                        toast({ title: "WhatsApp Notification", description: "Group notified about the new story.", variant: "default" });
                    } else {
                        toast({ title: "WhatsApp Notification Failed", description: response.error || "Could not notify group.", variant: "destructive" });
                    }
                }).catch(err => {
                    console.error("Error calling notify action:", err);
                    toast({ title: "WhatsApp Notification Error", description: "An unexpected error occurred.", variant: "destructive"})
                });
             }
             
             onStoryAdded(addedStory); 
             setTitle('');
             setMediaFile(null);
             const fileInput = document.getElementById('impact-media-file') as HTMLInputElement;
             if(fileInput) fileInput.value = "";
        } else {
             toast({ title: "Error", description: "Failed to add impact story to context.", variant: "destructive" });
        }
      };
      reader.onerror = (error) => {
        console.error("Error reading file:", error);
        toast({ title: "File Read Error", description: "Could not process the media file.", variant: "destructive" });
        setIsSubmitting(false); 
      };

    } catch (error) {
      console.error("Error creating impact story:", error);
      toast({ title: "Error", description: "Failed to create impact story. Please try again.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add Impact Story</CardTitle>
        <CardDescription>Share an update about the campaign&apos;s progress.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            placeholder="Story Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isSubmitting}
          />
          <Input
            id="impact-media-file"
            type="file"
            accept="image/*,video/*"
            onChange={handleFileChange}
            disabled={isSubmitting}
          />
          {mediaFile && <p className="text-sm text-muted-foreground">Selected: {mediaFile.name}</p>}
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
            Post Story
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};


export default function CampaignDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { getCampaignById, campaigns: allCampaigns, isLoading: isLoadingCampaigns } = useCampaignsContext();
  
  const [campaign, setCampaign] = useState<CampaignType | undefined>(undefined);

  useEffect(() => {
    if (!isLoadingCampaigns) { // Only try to find campaign if data is loaded
        const foundCampaign = getCampaignById(params.id as string);
        setCampaign(foundCampaign);
    }
  }, [params.id, getCampaignById, allCampaigns, isLoadingCampaigns]);

  const handleDonationSuccess = () => {
    // Data will be updated via context from the makeDonationAction,
    // and useEffect above will re-fetch the campaign if allCampaigns changes.
  };

  const handleStoryAdded = (newStory: ImpactStory) => {
     // Similar to donations, context updates trigger re-evaluation.
  };
  
  if (isLoadingCampaigns) { // Use context's isLoading state
     return (
      <AppLayout>
        <PageHeader title="Loading Campaign..." />
        <main className="flex-1 p-4 md:p-6 flex flex-col items-center justify-center">
          <Loader2 className="h-16 w-16 text-primary animate-spin mb-4" />
          <p className="text-xl text-muted-foreground">Loading campaign details...</p>
        </main>
      </AppLayout>
    );
  }

  if (!campaign && !isLoadingCampaigns) { // If not loading and campaign still not found
    return (
      <AppLayout>
        <PageHeader title="Campaign Not Found" />
        <main className="flex-1 p-4 md:p-6 flex flex-col items-center justify-center">
          <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
          <p className="text-xl text-muted-foreground">The campaign you are looking for does not exist.</p>
          <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
        </main>
      </AppLayout>
    );
  }
  
  if(!campaign) { // Fallback if campaign is still undefined after loading logic
    return (
       <AppLayout>
        <PageHeader title="Error" />
        <main className="flex-1 p-4 md:p-6 flex flex-col items-center justify-center">
           <p className="text-xl text-muted-foreground">Could not load campaign details.</p>
           <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
        </main>
      </AppLayout>
    )
  }


  const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
  const timeAgo = campaign.startDate ? formatDistanceToNow(new Date(campaign.startDate), { addSuffix: true }) : 'N/A';
  const endDateFormatted = campaign.endDate ? new Date(campaign.endDate).toLocaleDateString() : 'Ongoing';

  return (
    <AppLayout>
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
                    {campaign.isGroupOnly && (
                        <Badge variant="secondary" className="flex items-center gap-1.5">
                            <MessageSquare className="h-4 w-4" /> WhatsApp Group Campaign
                        </Badge>
                    )}
                </div>
                <CardDescription className="text-base pt-2">{campaign.description}</CardDescription>
                 {campaign.isGroupOnly && campaign.whatsAppGroupId && (
                    <p className="text-sm text-muted-foreground pt-1">
                        Linked WhatsApp Group ID: <span className="font-medium">{campaign.whatsAppGroupId}</span>
                    </p>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-lg font-semibold text-primary">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.currentAmount)} raised
                    </span>
                    <span className="text-sm text-muted-foreground">
                      Goal: {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.goalAmount)}
                    </span>
                  </div>
                  <Progress value={progress} className="h-4 [&>div]:bg-secondary" />
                  <p className="text-right text-sm text-secondary-foreground mt-1">{Math.round(progress)}% funded</p>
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
                        <p className="text-muted-foreground">Donations</p>
                        <p className="font-medium">{campaign.donations.length} received</p>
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

            <Card>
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
                    {campaign.donations.slice(0, 5).map(donation => ( 
                      <li key={donation.id} className="flex justify-between items-center p-3 bg-muted/30 rounded-md">
                        <div>
                          <p className="font-medium">{donation.donorName}</p>
                          <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(donation.date), { addSuffix: true })}</p>
                        </div>
                        <span className="font-semibold text-primary">
                          {new Intl.NumberFormat('en-US', { style: 'currency', currency: donation.currency || campaign.currency || 'KES' }).format(donation.amount)}
                        </span>
                      </li>
                    ))}
                     {campaign.donations.length > 5 && (
                      <p className="text-center text-sm text-muted-foreground mt-3">And {campaign.donations.length - 5} more donations.</p>
                    )}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No donations yet. Be the first to contribute!</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </AppLayout>
  );
}
