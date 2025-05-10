"use client";

import React, { useState, useCallback } from 'react';
import Image from 'next/image';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ImagePlus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import { generateStorySummaryAction, notifyWhatsAppGroupAboutStoryAction } from '@/lib/actions';
import type { ImpactStory } from '@/lib/types';

interface ImpactStoryFormProps {
  campaignId: string;
  campaignName: string;
  isGroupCampaign?: boolean;
  whatsAppGroupId?: string;
  onStoryAdded: (newStory: ImpactStory) => void;
}

const ImpactStoryFormComponent = ({ campaignId, campaignName, isGroupCampaign, whatsAppGroupId, onStoryAdded }: ImpactStoryFormProps) => {
  const [title, setTitle] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { addImpactStory } = useCampaignsContext();

  const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setMediaFile(event.target.files[0]);
    }
  }, []);

  const handleSubmit = useCallback(async (event: React.FormEvent) => {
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
        
        toast({ title: "Generating Story Summary...", description: "AI is crafting a summary for your story.", variant: "default" });
        const summaryResult = await generateStorySummaryAction({
          campaignId,
          title,
          mediaDataUri,
        });

        const storyDataForContext: Omit<ImpactStory, 'id' | 'date'> = {
          campaignId,
          title: summaryResult.title, 
          summary: summaryResult.summary,
          mediaDataUri: summaryResult.mediaDataUri, 
        };
        
        const addedStory = addImpactStory(campaignId, storyDataForContext);

        if (addedStory) {
             toast({ title: "Impact Story Added!", description: `"${addedStory.title}" has been successfully posted to the campaign.`, variant: "default" });
             
             if (isGroupCampaign && whatsAppGroupId) {
                toast({
                    title: "Notifying WhatsApp Group...",
                    description: `Attempting to send an update about "${addedStory.title}" to group: ${whatsAppGroupId}.`,
                    variant: "default",
                });
                notifyWhatsAppGroupAboutStoryAction({
                    groupId: whatsAppGroupId,
                    campaignName: campaignName,
                    storyTitle: addedStory.title,
                    storySummary: addedStory.summary,
                    mediaDataUri: addedStory.mediaDataUri,
                }).then(response => {
                    if (response.success) {
                        toast({ title: "WhatsApp Group Notified", description: `An update about "${addedStory.title}" was sent to the group. (Msg ID: ${response.messageId})`, variant: "default" });
                    } else {
                        toast({ title: "WhatsApp Notification Failed", description: response.error || "Could not notify the group. Please check group ID and bot setup.", variant: "destructive" });
                    }
                }).catch(err => {
                    console.error("Error calling notifyWhatsAppGroupAboutStoryAction:", err);
                    toast({ title: "WhatsApp Notification Error", description: "An unexpected error occurred. The group may not have been notified.", variant: "destructive"})
                });
             }
             
             onStoryAdded(addedStory); 
             setTitle('');
             setMediaFile(null);
             const fileInput = document.getElementById('impact-media-file') as HTMLInputElement;
             if(fileInput) fileInput.value = "";
        } else {
             toast({ title: "Error Adding Story", description: "Failed to add impact story to the campaign page.", variant: "destructive" });
        }
        setIsSubmitting(false); // Ensure this is called after all async operations
      };
      reader.onerror = (error) => {
        console.error("Error reading file:", error);
        toast({ title: "File Read Error", description: "Could not process the media file. Please try again.", variant: "destructive" });
        setIsSubmitting(false); 
      };

    } catch (error: any) {
      console.error("Error creating impact story:", error);
      toast({ title: "Error Creating Story", description: error.message || "Failed to create impact story. Please try again.", variant: "destructive" });
      setIsSubmitting(false); // Ensure this is called on error too
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, mediaFile, campaignId, campaignName, isGroupCampaign, whatsAppGroupId, onStoryAdded, toast, addImpactStory]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add Impact Story</CardTitle>
        <CardDescription>Share an update about the campaign&apos;s progress. An AI-generated summary will be created for the media you upload.</CardDescription>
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
          <Button type="submit" disabled={isSubmitting || !mediaFile} className="w-full">
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
            {isSubmitting ? 'Posting Story...' : 'Post Story'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};

export const ImpactStoryForm = React.memo(ImpactStoryFormComponent);

