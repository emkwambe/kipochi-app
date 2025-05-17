// src/components/campaign/CampaignCard.tsx
"use client";
import type { Campaign, CampaignStatus } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { TrendingUp, CalendarDays, Users, Palette, Clock, CheckCircle, PauseCircle, Edit3, PlayCircle } from 'lucide-react';
import { formatDistanceToNow, parseISO, format } from 'date-fns';
import React, { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';

interface CampaignCardProps {
  campaign: Campaign;
}

const getStatusBadgeVariant = (status?: CampaignStatus): "default" | "secondary" | "destructive" | "outline" => {
  switch (status) {
    case 'active': return 'default';
    case 'upcoming': return 'secondary';
    case 'ended': return 'outline';
    case 'paused': return 'destructive';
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
  
  const [timeAgo, setTimeAgo] = useState('');
  const [formattedEndDate, setFormattedEndDate] = useState('');

  useEffect(() => {
    if (campaign.startDate) {
      try {
        setTimeAgo(formatDistanceToNow(parseISO(campaign.startDate), { addSuffix: true }));
      } catch (e) {
        setTimeAgo(new Date(campaign.startDate).toLocaleDateString()); 
      }
    } else {
      setTimeAgo('N/A');
    }

    if (campaign.endDate) {
      try {
        setFormattedEndDate(format(parseISO(campaign.endDate), 'MM/dd/yyyy'));
      } catch (e) {
        setFormattedEndDate('N/A');
      }
    } else {
      setFormattedEndDate('Ongoing');
    }
  }, [campaign.startDate, campaign.endDate]);

  const successfulDonationsCount = campaign.donations.filter(d => d.status === 'succeeded').length;

  return (
    <Card className="flex flex-col overflow-hidden shadow-md hover:shadow-lg transition-shadow duration-300 rounded-lg bg-card">
      {campaign.coverImage && (
        <div className="relative h-48 w-full">
          <Image
            src={campaign.coverImage}
            alt={campaign.name}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover"
            data-ai-hint="campaign event"
          />
           {campaign.status && (
            <Badge 
                variant={getStatusBadgeVariant(campaign.status)} 
                className="absolute top-2 right-2 capitalize text-xs px-2 py-0.5 flex items-center"
            >
                {getStatusIcon(campaign.status)}
                {campaign.status}
            </Badge>
          )}
        </div>
      )}
      <CardHeader className="p-4">
        <div className="flex justify-between items-start">
            <CardTitle className="text-lg font-semibold text-primary leading-tight">{campaign.name}</CardTitle>
            {!campaign.coverImage && campaign.status && (
                 <Badge variant={getStatusBadgeVariant(campaign.status)} className="capitalize flex items-center text-xs px-2 py-0.5">
                    {getStatusIcon(campaign.status)}
                    {campaign.status}
                </Badge>
            )}
        </div>
        <CardDescription className="text-xs text-muted-foreground mt-1 line-clamp-2">{campaign.description}</CardDescription>
      </CardHeader>
      <CardContent className="p-4 flex-grow space-y-3">
        <div>
          <div className="flex justify-between items-baseline mb-1">
            <span className="text-sm font-medium text-foreground">
              {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.currentAmount)}
              <span className="text-xs text-muted-foreground"> raised</span>
            </span>
            <span className="text-xs text-muted-foreground">
              Goal: {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || 'KES' }).format(campaign.goalAmount)}
            </span>
          </div>
          <Progress value={progress} className="h-2 bg-muted [&>div]:bg-secondary" />
          <p className="text-right text-xs text-secondary-foreground mt-0.5">{Math.round(progress)}% funded</p>
        </div>
        
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-primary" />
            <span>By: {campaign.creatorName}</span>
          </div>
          <div className="flex items-center gap-1">
            <CalendarDays className="h-3.5 w-3.5 text-primary" />
            <span>Started: {timeAgo}</span>
          </div>
          {campaign.category && (
            <div className="flex items-center gap-1">
              <Palette className="h-3.5 w-3.5 text-primary" />
              <span>{campaign.category}</span>
            </div>
          )}
           <div className="flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-primary" />
            <span>{successfulDonationsCount} donations</span>
          </div>
           {campaign.endDate && (
             <div className="flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                <span>Ends: {formattedEndDate}</span>
            </div>
           )}
        </div>

      </CardContent>
      <CardFooter className="p-4 bg-muted/20">
        <Link href={`/campaigns/${campaign.id}`} passHref className="w-full">
          <Button variant="default" size="sm" className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
            View & Donate
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}

export const CampaignCard = React.memo(CampaignCardComponent);
