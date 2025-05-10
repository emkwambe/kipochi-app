// src/components/campaign/CampaignCard.tsx
"use client";
import type { Campaign, CampaignStatus } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { TrendingUp, CalendarDays, Users, Palette, Clock, CheckCircle, XCircle, PlayCircle, PauseCircle, Edit3 } from 'lucide-react';
import { formatDistanceToNow, parseISO, format } from 'date-fns'; // Added parseISO and format
import React, { useState, useEffect } from 'react'; // Added useState and useEffect
import { Badge } from '@/components/ui/badge';

interface CampaignCardProps {
  campaign: Campaign;
}

const getStatusBadgeVariant = (status?: CampaignStatus) => {
  switch (status) {
    case 'active': return 'default'; // bg-primary
    case 'upcoming': return 'secondary'; // bg-secondary
    case 'ended': return 'outline'; // text-foreground with border
    case 'paused': return 'destructive'; // bg-destructive
    case 'draft': return 'outline';
    default: return 'secondary';
  }
};

const getStatusIcon = (status?: CampaignStatus) => {
    switch (status) {
        case 'active': return <PlayCircle className="mr-1 h-3 w-3" />;
        case 'upcoming': return <Clock className="mr-1 h-3 w-3" />;
        case 'ended': return <CheckCircle className="mr-1 h-3 w-3" />;
        case 'paused': return <PauseCircle className="mr-1 h-3 w-3" />;
        case 'draft': return <Edit3 className="mr-1 h-3 w-3" />;
        default: return null;
    }
};


const CampaignCardComponent = ({ campaign }: CampaignCardProps) => {
  const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
  
  // Defer potentially problematic date formatting to client-side
  const [timeAgo, setTimeAgo] = useState('');
  const [formattedEndDate, setFormattedEndDate] = useState('');

  useEffect(() => {
    if (campaign.startDate) {
      try {
        setTimeAgo(formatDistanceToNow(parseISO(campaign.startDate), { addSuffix: true }));
      } catch (e) {
        // Fallback if parseISO fails or date is invalid for formatDistanceToNow
        setTimeAgo(new Date(campaign.startDate).toLocaleDateString()); 
      }
    }
    if (campaign.endDate) {
      try {
        // Using format 'P' for a localized date string, e.g., "03/15/2025"
        // This is generally safer than toLocaleDateString() alone for hydration if date-fns handles it consistently.
        // However, to be absolutely safe from timezone/locale rendering differences for toLocaleDateString-like behavior,
        // we ensure it's set in useEffect.
        setFormattedEndDate(new Date(campaign.endDate).toLocaleDateString());
      } catch (e) {
        setFormattedEndDate('Invalid Date');
      }
    }
  }, [campaign.startDate, campaign.endDate]);

  return (
    <Card className="flex flex-col overflow-hidden shadow-lg hover:shadow-xl transition-shadow duration-300 rounded-xl">
      {campaign.coverImage && (
        <div className="relative h-48 w-full">
          <Image
            src={campaign.coverImage}
            alt={campaign.name}
            layout="fill"
            objectFit="cover"
            data-ai-hint="campaign image"
          />
           {campaign.status && (
            <Badge 
                variant={getStatusBadgeVariant(campaign.status)} 
                className="absolute top-2 right-2 capitalize flex items-center"
            >
                {getStatusIcon(campaign.status)}
                {campaign.status}
            </Badge>
          )}
        </div>
      )}
      <CardHeader className="p-4 md:p-6">
        <div className="flex justify-between items-start">
            <CardTitle className="text-xl md:text-2xl font-bold text-primary">{campaign.name}</CardTitle>
            {!campaign.coverImage && campaign.status && ( // Show status here if no cover image
                 <Badge variant={getStatusBadgeVariant(campaign.status)} className="capitalize flex items-center text-xs">
                    {getStatusIcon(campaign.status)}
                    {campaign.status}
                </Badge>
            )}
        </div>
        <CardDescription className="text-sm text-muted-foreground mt-1 line-clamp-3">{campaign.description}</CardDescription>
      </CardHeader>
      <CardContent className="p-4 md:p-6 flex-grow">
        <div className="mb-4">
          <div className="flex justify-between items-center mb-1">
            <span className="text-sm font-medium text-foreground">
              {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.currentAmount)} raised
            </span>
            <span className="text-sm text-muted-foreground">
              of {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.goalAmount)}
            </span>
          </div>
          <Progress value={progress} className="h-3 [&>div]:bg-secondary" />
          <p className="text-right text-xs text-secondary-foreground mt-1">{Math.round(progress)}% funded</p>
        </div>
        
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-primary" />
            <span>By: {campaign.creatorName}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-primary" />
            <span>Started: {timeAgo || 'Loading...'}</span>
          </div>
          {campaign.category && (
            <div className="flex items-center gap-1.5">
              <Palette className="h-4 w-4 text-primary" />
              <span>Category: {campaign.category}</span>
            </div>
          )}
           <div className="flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-primary" />
            <span>{campaign.donations.filter(d => d.status === 'succeeded').length} successful donations</span>
          </div>
           {campaign.endDate && (
             <div className="flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-primary" />
                <span>Ends: {formattedEndDate || 'Loading...'}</span>
            </div>
           )}
        </div>

      </CardContent>
      <CardFooter className="p-4 md:p-6 bg-muted/30">
        <Link href={`/campaigns/${campaign.id}`} passHref className="w-full">
          <Button variant="default" className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
            View & Donate
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}

export const CampaignCard = React.memo(CampaignCardComponent);
