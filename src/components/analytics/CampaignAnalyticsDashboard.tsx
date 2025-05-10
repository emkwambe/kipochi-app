
"use client";

import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart as RechartsPieChart, Cell as RechartsCell, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis, Legend as RechartsLegend } from 'recharts';
import type { Campaign as ContextCampaign, Donation as ContextDonation } from '@/lib/types';
import { format, parseISO } from 'date-fns';
import { DollarSign, Users, ListChecks, Percent, TrendingUp } from 'lucide-react';

interface CampaignAnalyticsDashboardProps {
  campaigns: ContextCampaign[];
}

const chartColors = [
  'hsl(var(--chart-1))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
  'hsl(var(--primary))',
  'hsl(var(--secondary))',
  'hsl(var(--accent))',
];

const formatCurrency = (amount: number, currency: string = 'KES') => {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};


export function CampaignAnalyticsDashboard({ campaigns }: CampaignAnalyticsDashboardProps) {
  const analyticsData = useMemo(() => {
    if (!campaigns || campaigns.length === 0) {
      return {
        totalRaised: 0,
        totalCampaigns: 0,
        totalDonationsCount: 0,
        uniqueDonors: 0,
        averageDonation: 0,
        donationsOverTime: [],
        donationsPerCampaign: [],
        donationsByCategory: [],
        donationsByPaymentMethod: [],
        campaignSuccessRate: 0,
      };
    }

    let totalRaised = 0;
    let totalDonationsCount = 0;
    const allDonors = new Set<string>();
    const allDonations: ContextDonation[] = [];

    campaigns.forEach(campaign => {
      totalRaised += campaign.currentAmount;
      totalDonationsCount += campaign.donations.length;
      campaign.donations.forEach(donation => {
        allDonors.add(donation.donorName);
        allDonations.push(donation);
      });
    });

    const donationsOverTime = allDonations
      .sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime())
      .reduce((acc, donation) => {
        const monthYear = format(parseISO(donation.date), 'yyyy-MM');
        const existingEntry = acc.find(entry => entry.month === monthYear);
        if (existingEntry) {
          existingEntry.total += donation.amount;
        } else {
          acc.push({ month: monthYear, total: donation.amount, name: format(parseISO(donation.date), 'MMM yy') });
        }
        return acc;
      }, [] as { month: string; total: number; name: string }[])
      .sort((a,b) => a.month.localeCompare(b.month));


    const donationsPerCampaign = campaigns.map(campaign => ({
      name: campaign.name,
      total: campaign.currentAmount,
    })).sort((a,b) => b.total - a.total).slice(0,10); // Top 10

    const donationsByCategory = campaigns.reduce((acc, campaign) => {
      const category = campaign.category || 'Uncategorized';
      const existing = acc.find(item => item.name === category);
      if (existing) {
        existing.value += campaign.currentAmount;
      } else {
        acc.push({ name: category, value: campaign.currentAmount });
      }
      return acc;
    }, [] as { name: string; value: number }[]).filter(c => c.value > 0);

    const donationsByPaymentMethod = allDonations.reduce((acc, donation) => {
        const method = donation.paymentMethod || 'Unknown';
        const existing = acc.find(item => item.name === method);
        if (existing) {
            existing.value += donation.amount;
        } else {
            acc.push({ name: method, value: donation.amount});
        }
        return acc;
    }, [] as { name: string; value: number }[]).filter(pm => pm.value > 0);

    const successfulCampaigns = campaigns.filter(c => c.currentAmount >= c.goalAmount).length;
    const campaignSuccessRate = campaigns.length > 0 ? (successfulCampaigns / campaigns.length) * 100 : 0;


    return {
      totalRaised,
      totalCampaigns: campaigns.length,
      totalDonationsCount,
      uniqueDonors: allDonors.size,
      averageDonation: totalDonationsCount > 0 ? totalRaised / totalDonationsCount : 0,
      donationsOverTime,
      donationsPerCampaign,
      donationsByCategory,
      donationsByPaymentMethod,
      campaignSuccessRate,
    };
  }, [campaigns]);

  const chartConfigBase = {
    total: { label: "Total Raised", color: "hsl(var(--chart-1))" },
  } satisfies ChartConfig;

  const categoryChartConfig = useMemo(() => {
    const config: ChartConfig = {};
    analyticsData.donationsByCategory.forEach((cat, index) => {
      config[cat.name] = { label: cat.name, color: chartColors[index % chartColors.length] };
    });
    return config;
  }, [analyticsData.donationsByCategory]);

  const paymentMethodChartConfig = useMemo(() => {
    const config: ChartConfig = {};
    analyticsData.donationsByPaymentMethod.forEach((pm, index) => {
        config[pm.name] = { label: pm.name, color: chartColors[index % chartColors.length] };
    });
    return config;
  }, [analyticsData.donationsByPaymentMethod]);


  if (campaigns.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Campaign Reports & Analytics</CardTitle>
          <CardDescription>Detailed insights into fundraising activities.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">No campaign data available to generate reports.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Overall Performance</CardTitle>
          <CardDescription>Key metrics for all fundraising campaigns.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 text-center">
            <Card className="p-4">
              <DollarSign className="h-8 w-8 mx-auto text-primary mb-2" />
              <p className="text-2xl font-bold">{formatCurrency(analyticsData.totalRaised)}</p>
              <p className="text-sm text-muted-foreground">Total Raised</p>
            </Card>
            <Card className="p-4">
              <ListChecks className="h-8 w-8 mx-auto text-primary mb-2" />
              <p className="text-2xl font-bold">{analyticsData.totalCampaigns}</p>
              <p className="text-sm text-muted-foreground">Total Campaigns</p>
            </Card>
            <Card className="p-4">
              <Users className="h-8 w-8 mx-auto text-primary mb-2" />
              <p className="text-2xl font-bold">{analyticsData.uniqueDonors}</p>
              <p className="text-sm text-muted-foreground">Unique Donors</p>
            </Card>
             <Card className="p-4">
              <TrendingUp className="h-8 w-8 mx-auto text-primary mb-2" />
              <p className="text-2xl font-bold">{formatCurrency(analyticsData.averageDonation)}</p>
              <p className="text-sm text-muted-foreground">Avg. Donation</p>
            </Card>
            <Card className="p-4">
              <Percent className="h-8 w-8 mx-auto text-primary mb-2" />
              <p className="text-2xl font-bold">{analyticsData.campaignSuccessRate.toFixed(1)}%</p>
              <p className="text-sm text-muted-foreground">Campaign Success</p>
            </Card>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Donations Over Time</CardTitle>
            <CardDescription>Monthly fundraising trends.</CardDescription>
          </CardHeader>
          <CardContent>
            {analyticsData.donationsOverTime.length > 0 ? (
              <ChartContainer config={chartConfigBase} className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analyticsData.donationsOverTime} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
                    <YAxis tickFormatter={(value) => formatCurrency(value as number)} tickLine={false} axisLine={false} tickMargin={8} />
                    <RechartsTooltip 
                        contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 'var(--radius)'}}
                        labelStyle={{color: 'hsl(var(--foreground))'}}
                        formatter={(value) => [formatCurrency(value as number), "Total Raised"]}
                    />
                    <Line type="monotone" dataKey="total" stroke="var(--color-total)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartContainer>
            ) : <p className="text-muted-foreground text-center py-10">Not enough data for trend analysis.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Campaigns by Amount Raised</CardTitle>
             <CardDescription>Performance of top fundraising campaigns.</CardDescription>
          </CardHeader>
          <CardContent>
             {analyticsData.donationsPerCampaign.length > 0 ? (
              <ChartContainer config={chartConfigBase} className="h-[300px] w-full">
                 <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsData.donationsPerCampaign} layout="vertical" margin={{ top: 5, right: 30, left: 50, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" tickFormatter={(value) => formatCurrency(value as number)} tickLine={false} axisLine={false} tickMargin={8} />
                        <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} tickMargin={8} width={100} />
                        <RechartsTooltip 
                            contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 'var(--radius)'}}
                            labelStyle={{color: 'hsl(var(--foreground))'}}
                            formatter={(value) => [formatCurrency(value as number), "Total Raised"]}
                        />
                        <Bar dataKey="total" fill="var(--color-total)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                 </ResponsiveContainer>
              </ChartContainer>
            ) : <p className="text-muted-foreground text-center py-10">No campaign data available.</p>}
          </CardContent>
        </Card>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Donations by Category</CardTitle>
            <CardDescription>Distribution of funds across campaign categories.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center">
            {analyticsData.donationsByCategory.length > 0 ? (
              <ChartContainer config={categoryChartConfig} className="h-[300px] w-full max-w-md">
                <ResponsiveContainer width="100%" height="100%">
                    <RechartsPieChart>
                        <RechartsTooltip 
                            contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 'var(--radius)'}}
                            labelStyle={{color: 'hsl(var(--foreground))'}}
                             formatter={(value, name) => [formatCurrency(value as number), name]}
                        />
                        <Pie data={analyticsData.donationsByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} labelLine={false}
                             label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        >
                            {analyticsData.donationsByCategory.map((entry, index) => (
                                <RechartsCell key={`cell-${index}`} fill={chartColors[index % chartColors.length]} />
                            ))}
                        </Pie>
                         <RechartsLegend content={<ChartLegendContent />} />
                    </RechartsPieChart>
                </ResponsiveContainer>
              </ChartContainer>
            ): <p className="text-muted-foreground text-center py-10">No category data available.</p>}
          </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>Donations by Payment Method</CardTitle>
                <CardDescription>Distribution of funds by payment method used.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-center">
                {analyticsData.donationsByPaymentMethod.length > 0 ? (
                <ChartContainer config={paymentMethodChartConfig} className="h-[300px] w-full max-w-md">
                    <ResponsiveContainer width="100%" height="100%">
                        <RechartsPieChart>
                            <RechartsTooltip 
                                contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 'var(--radius)'}}
                                labelStyle={{color: 'hsl(var(--foreground))'}}
                                formatter={(value, name) => [formatCurrency(value as number), name]}
                            />
                            <Pie data={analyticsData.donationsByPaymentMethod} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} labelLine={false}
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            >
                                {analyticsData.donationsByPaymentMethod.map((entry, index) => (
                                    <RechartsCell key={`cell-pm-${index}`} fill={chartColors[(index + 2) % chartColors.length]} /> // Offset colors
                                ))}
                            </Pie>
                            <RechartsLegend content={<ChartLegendContent />} />
                        </RechartsPieChart>
                    </ResponsiveContainer>
                </ChartContainer>
                ): <p className="text-muted-foreground text-center py-10">No payment method data available.</p>}
            </CardContent>
        </Card>
      </div>

    </div>
  );
}
