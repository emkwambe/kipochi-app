"use client";
import type { Campaign } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { TrendingUp, CalendarDays, Users, Palette } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import React from 'react';

interface CampaignCardProps {
  campaign: Campaign;
}

const CampaignCardComponent = ({ campaign }: CampaignCardProps) => {
  const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
  const timeAgo = formatDistanceToNow(new Date(campaign.startDate), { addSuffix: true });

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
        </div>
      )}
      <CardHeader className="p-4 md:p-6">
        <CardTitle className="text-xl md:text-2xl font-bold text-primary">{campaign.name}</CardTitle>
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
            <span>Started: {timeAgo}</span>
          </div>
          {campaign.category && (
            <div className="flex items-center gap-1.5">
              <Palette className="h-4 w-4 text-primary" />
              <span>Category: {campaign.category}</span>
            </div>
          )}
           <div className="flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-primary" />
            <span>{campaign.donations.length} donations</span>
          </div>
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
