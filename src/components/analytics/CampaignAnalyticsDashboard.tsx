
"use client";

import React, { useMemo, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart as RechartsPieChart, Cell as RechartsCell, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis, Legend as RechartsLegend } from 'recharts';
import type { Campaign as ContextCampaign, Donation as ContextDonation } from '@/lib/types';
import { format, parseISO, isValid, startOfDay, endOfDay } from 'date-fns';
import { DollarSign, Users, ListChecks, Percent, TrendingUp, Download, Filter } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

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


export function CampaignAnalyticsDashboard({ campaigns: initialCampaigns }: CampaignAnalyticsDashboardProps) {
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState<{ from?: string; to?: string }>({ from: undefined, to: undefined });
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const allCategories = useMemo(() => {
    if (!initialCampaigns || initialCampaigns.length === 0) return ['all'];
    const categoriesSet = new Set(initialCampaigns.map(c => c.category).filter(Boolean) as string[]);
    return ['all', ...Array.from(categoriesSet).sort()];
  }, [initialCampaigns]);

  const filteredCampaigns = useMemo(() => {
    let tempCampaigns = [...initialCampaigns];

    // Apply date range filter
    if (dateRange.from || dateRange.to) {
      const fromDateValid = dateRange.from && isValid(new Date(dateRange.from));
      const toDateValid = dateRange.to && isValid(new Date(dateRange.to));

      const filterFromDate = fromDateValid ? startOfDay(new Date(dateRange.from!)) : new Date(0); // Start of time if no fromDate
      const filterToDate = toDateValid ? endOfDay(new Date(dateRange.to!)) : new Date(8640000000000000); // End of time if no toDate

      tempCampaigns = tempCampaigns.filter(c => {
        const campaignStartDate = parseISO(c.startDate);
        // If endDate is undefined or invalid, consider it ongoing (effectively infinite end date for filtering purposes)
        const campaignEndDate = c.endDate && isValid(parseISO(c.endDate)) ? parseISO(c.endDate) : new Date(8640000000000000);
        
        // Check for overlap: Campaign starts before or at filterToDate AND Campaign ends after or at filterFromDate
        return campaignStartDate <= filterToDate && campaignEndDate >= filterFromDate;
      });
    }

    // Apply category filter
    if (selectedCategory !== 'all') {
      tempCampaigns = tempCampaigns.filter(c => c.category === selectedCategory);
    }
    return tempCampaigns;
  }, [initialCampaigns, dateRange, selectedCategory]);


  const analyticsData = useMemo(() => {
    if (!filteredCampaigns || filteredCampaigns.length === 0) {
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

    filteredCampaigns.forEach(campaign => {
      totalRaised += campaign.currentAmount;
      totalDonationsCount += campaign.donations.length;
      campaign.donations.forEach(donation => {
        allDonors.add(donation.donorName); // Assuming donorName is unique identifier for simplicity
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


    const donationsPerCampaign = filteredCampaigns.map(campaign => ({
      name: campaign.name,
      total: campaign.currentAmount,
    })).sort((a,b) => b.total - a.total).slice(0,10); // Top 10

    const donationsByCategory = filteredCampaigns.reduce((acc, campaign) => {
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

    const successfulCampaigns = filteredCampaigns.filter(c => c.currentAmount >= c.goalAmount).length;
    const campaignSuccessRate = filteredCampaigns.length > 0 ? (successfulCampaigns / filteredCampaigns.length) * 100 : 0;


    return {
      totalRaised,
      totalCampaigns: filteredCampaigns.length,
      totalDonationsCount,
      uniqueDonors: allDonors.size,
      averageDonation: totalDonationsCount > 0 ? totalRaised / totalDonationsCount : 0,
      donationsOverTime,
      donationsPerCampaign,
      donationsByCategory,
      donationsByPaymentMethod,
      campaignSuccessRate,
    };
  }, [filteredCampaigns]);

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

  const handleDownloadCSV = useCallback(() => {
    if (!analyticsData || filteredCampaigns.length === 0) {
      toast({ title: "No data to export", description: "Please adjust filters or ensure campaigns exist.", variant: "destructive" });
      return;
    }

    const headers = [
      "Campaign Name", "Category", "Start Date", "End Date", "Currency",
      "Goal Amount", "Current Amount", "% Funded", "Total Donations", "Organizer"
    ];

    const rows = filteredCampaigns.map(campaign => {
      const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
      return [
        `"${campaign.name.replace(/"/g, '""')}"`, // Escape double quotes for CSV
        campaign.category || "N/A",
        isValid(parseISO(campaign.startDate)) ? format(parseISO(campaign.startDate), 'yyyy-MM-dd') : "Invalid Date",
        campaign.endDate && isValid(parseISO(campaign.endDate)) ? format(parseISO(campaign.endDate), 'yyyy-MM-dd') : "Ongoing",
        campaign.currency || "KES",
        campaign.goalAmount,
        campaign.currentAmount,
        progress.toFixed(1),
        campaign.donations.length,
        `"${(campaign.creatorName || "N/A").replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute("download", `kipochi_campaign_report_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else {
      toast({ title: "Download failed", description: "Your browser does not support this feature.", variant: "destructive" });
    }
  }, [analyticsData, filteredCampaigns, toast]);

  const handleDownloadPDF = useCallback(() => {
    if (!analyticsData || filteredCampaigns.length === 0) {
      toast({ title: "No data for PDF", description: "Please adjust filters or ensure campaigns exist.", variant: "destructive" });
      return;
    }
    console.log("[PDF_REPORT_DATA] Data for PDF generation:", {
      summary: {
        totalRaised: analyticsData.totalRaised,
        totalCampaigns: analyticsData.totalCampaigns,
        totalDonationsCount: analyticsData.totalDonationsCount,
        uniqueDonors: analyticsData.uniqueDonors,
        averageDonation: analyticsData.averageDonation,
        campaignSuccessRate: analyticsData.campaignSuccessRate,
      },
      campaigns: filteredCampaigns.map(c => ({ 
        name: c.name, 
        category: c.category,
        raised: c.currentAmount, 
        goal: c.goalAmount,
        startDate: c.startDate,
        endDate: c.endDate,
        donationsCount: c.donations.length,
      })),
      donationsOverTime: analyticsData.donationsOverTime,
      donationsByCategory: analyticsData.donationsByCategory,
      donationsByPaymentMethod: analyticsData.donationsByPaymentMethod,
    });
    toast({
      title: "PDF Report Simulation",
      description: "PDF generation is typically a server-side process. Data for the report has been logged to the console.",
      duration: 5000,
    });
  }, [analyticsData, filteredCampaigns, toast]);


  if (initialCampaigns.length === 0) {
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
          <CardTitle className="flex items-center gap-2"><Filter className="h-5 w-5 text-primary" /> Filters & Export</CardTitle>
          <CardDescription>Refine the data displayed below and export reports.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="date-from">Date From</Label>
              <Input 
                type="date" 
                id="date-from"
                value={dateRange.from || ""}
                onChange={(e) => setDateRange(prev => ({ ...prev, from: e.target.value }))} 
              />
            </div>
            <div>
              <Label htmlFor="date-to">Date To</Label>
              <Input 
                type="date" 
                id="date-to"
                value={dateRange.to || ""}
                onChange={(e) => setDateRange(prev => ({ ...prev, to: e.target.value }))} 
                min={dateRange.from}
              />
            </div>
            <div>
              <Label htmlFor="category-filter">Category</Label>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger id="category-filter">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {allCategories.map(cat => (
                    <SelectItem key={cat} value={cat}>{cat === 'all' ? 'All Categories' : cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
             <Button onClick={() => {
                setDateRange({ from: undefined, to: undefined });
                setSelectedCategory('all');
             }} variant="outline">Reset Filters</Button>
            <div className="flex-grow"></div> {/* Spacer */}
            <Button onClick={handleDownloadCSV} variant="outline">
              <Download className="mr-2 h-4 w-4" /> Download CSV
            </Button>
            <Button onClick={handleDownloadPDF} variant="outline">
              <Download className="mr-2 h-4 w-4" /> Download PDF (Simulated)
            </Button>
          </div>
        </CardContent>
      </Card>
      
      {filteredCampaigns.length === 0 && (
         <Card>
            <CardContent className="py-10 text-center">
              <p className="text-muted-foreground">No campaigns match the current filters.</p>
            </CardContent>
         </Card>
      )}

      {filteredCampaigns.length > 0 && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Overall Performance (Filtered)</CardTitle>
              <CardDescription>Key metrics for the selected campaigns.</CardDescription>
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
                  <p className="text-sm text-muted-foreground">Filtered Campaigns</p>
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
                <CardDescription>Monthly fundraising trends for filtered campaigns.</CardDescription>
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
                ) : <p className="text-muted-foreground text-center py-10">Not enough data for trend analysis with current filters.</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Campaigns by Amount Raised</CardTitle>
                <CardDescription>Performance of top filtered fundraising campaigns.</CardDescription>
              </CardHeader>
              <CardContent>
                {analyticsData.donationsPerCampaign.length > 0 ? (
                  <ChartContainer config={chartConfigBase} className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analyticsData.donationsPerCampaign} layout="vertical" margin={{ top: 5, right: 30, left: 50, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" tickFormatter={(value) => formatCurrency(value as number)} tickLine={false} axisLine={false} tickMargin={8} />
                            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} tickMargin={8} width={100} 
                                   tickFormatter={(value) => value.length > 15 ? `${value.substring(0,15)}...` : value} // Truncate long names
                            />
                            <RechartsTooltip 
                                contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 'var(--radius)'}}
                                labelStyle={{color: 'hsl(var(--foreground))'}}
                                formatter={(value) => [formatCurrency(value as number), "Total Raised"]}
                            />
                            <Bar dataKey="total" fill="var(--color-total)" radius={[0, 4, 4, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                ) : <p className="text-muted-foreground text-center py-10">No campaign data to display with current filters.</p>}
              </CardContent>
            </Card>
          </div>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Donations by Category</CardTitle>
                <CardDescription>Distribution of funds across campaign categories for filtered data.</CardDescription>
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
                ): <p className="text-muted-foreground text-center py-10">No category data with current filters.</p>}
              </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Donations by Payment Method</CardTitle>
                    <CardDescription>Distribution of funds by payment method used for filtered data.</CardDescription>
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
                    ): <p className="text-muted-foreground text-center py-10">No payment method data with current filters.</p>}
                </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

