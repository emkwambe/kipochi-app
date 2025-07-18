
"use client";

import React, { useMemo, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart as RechartsPieChart, Cell as RechartsCell, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis, Legend as RechartsLegend } from 'recharts';
import type { Campaign as ContextCampaign, Donation as ContextDonation } from '@/lib/types';
import { format, parseISO, isValid, startOfDay, endOfDay, formatDistanceToNow, isWithinInterval } from 'date-fns';
import { DollarSign, Users, ListChecks, Percent, TrendingUp, Download, Filter, AlertTriangle, MinusCircle, CheckCircle2, RefreshCw, FileText, BookOpen, BarChartHorizontalBig } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';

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
    maximumFractionDigits: 2, // Show cents for more precision
  }).format(amount);
};

const getDonationStatusIcon = (status?: ContextDonation['status']) => {
    switch (status) {
      case 'succeeded':
        return <CheckCircle2 className="h-4 w-4 text-green-500" title="Succeeded" />;
      case 'pending':
        return <BarChartHorizontalBig className="h-4 w-4 text-yellow-500 animate-pulse" title="Pending" />;
      case 'failed':
        return <MinusCircle className="h-4 w-4 text-red-500" title="Failed" />;
      case 'refunded':
        return <RefreshCw className="h-4 w-4 text-blue-500" title="Refunded" />;
      case 'disputed':
        return <AlertTriangle className="h-4 w-4 text-orange-500" title="Disputed" />;
      default:
        return <FileText className="h-4 w-4 text-gray-400" title="Unknown" />;
    }
};


export function CampaignAnalyticsDashboard({ campaigns: initialCampaigns }: CampaignAnalyticsDashboardProps) {
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState<{ from?: string; to?: string }>({ from: undefined, to: undefined });
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('all');

  const allCategories = useMemo(() => {
    if (!initialCampaigns || initialCampaigns.length === 0) return ['all'];
    const categoriesSet = new Set(initialCampaigns.map(c => c.category).filter(Boolean) as string[]);
    return ['all', ...Array.from(categoriesSet).sort()];
  }, [initialCampaigns]);

  const allCampaignNames = useMemo(() => {
    if (!initialCampaigns || initialCampaigns.length === 0) return [{id: 'all', name: 'All Campaigns'}];
     const campaignOptions = initialCampaigns.map(c => ({id: c.id, name: c.name}));
    return [{id: 'all', name: 'All Campaigns'}, ...campaignOptions.sort((a,b) => a.name.localeCompare(b.name))];
  }, [initialCampaigns]);


  const filteredCampaignsAndDonations = useMemo(() => {
    let tempCampaigns = [...initialCampaigns];
    let tempDonations: (ContextDonation & { campaignName: string, campaignId: string })[] = [];

    if (selectedCampaignId !== 'all') {
        tempCampaigns = tempCampaigns.filter(c => c.id === selectedCampaignId);
    }
    
    if (dateRange.from || dateRange.to) {
      const fromDateValid = dateRange.from && isValid(new Date(dateRange.from));
      const toDateValid = dateRange.to && isValid(new Date(dateRange.to));

      const filterFromDate = fromDateValid ? startOfDay(new Date(dateRange.from!)) : new Date(0); 
      const filterToDate = toDateValid ? endOfDay(new Date(dateRange.to!)) : new Date(8640000000000000); 

      // Filter campaigns based on their start/end dates overlapping the range
      tempCampaigns = tempCampaigns.filter(c => {
        const campaignStartDate = parseISO(c.startDate);
        const campaignEndDate = c.endDate && isValid(parseISO(c.endDate)) ? parseISO(c.endDate) : new Date(8640000000000000);
        // Campaign is relevant if its period overlaps with the filter period
        return campaignStartDate <= filterToDate && campaignEndDate >= filterFromDate;
      });
      
      // Filter donations based on their date falling within the range
       tempCampaigns.forEach(campaign => {
        campaign.donations.forEach(donation => {
            const donationDate = parseISO(donation.date);
            if (isWithinInterval(donationDate, { start: filterFromDate, end: filterToDate })) {
                tempDonations.push({ ...donation, campaignName: campaign.name, campaignId: campaign.id });
            }
        });
      });

    } else {
        // If no date filter, include all donations from the (potentially campaign-filtered) campaigns
        tempCampaigns.forEach(campaign => {
            campaign.donations.forEach(donation => {
                tempDonations.push({ ...donation, campaignName: campaign.name, campaignId: campaign.id });
            });
        });
    }


    if (selectedCategory !== 'all') {
      tempCampaigns = tempCampaigns.filter(c => c.category === selectedCategory);
      // Further filter donations to only include those from category-filtered campaigns
      const categoryCampaignIds = new Set(tempCampaigns.map(c => c.id));
      tempDonations = tempDonations.filter(d => categoryCampaignIds.has(d.campaignId));
    }
    
    tempDonations.sort((a,b) => parseISO(b.date).getTime() - parseISO(a.date).getTime()); // Sort donations by date descending

    return { campaigns: tempCampaigns, donations: tempDonations };
  }, [initialCampaigns, dateRange, selectedCategory, selectedCampaignId]);


  const analyticsData = useMemo(() => {
    const { campaigns: filteredCampaigns, donations: filteredDonations } = filteredCampaignsAndDonations;
    
    if (filteredCampaigns.length === 0 && filteredDonations.length === 0) {
      return {
        totalNetRaised: 0,
        totalGrossRaised: 0,
        totalFees: 0,
        totalCampaigns: 0,
        totalDonationsCount: 0,
        successfulDonationsCount: 0,
        failedDonationsCount: 0,
        refundedDonationsCount: 0,
        uniqueDonors: 0,
        averageNetDonation: 0,
        averageGrossDonation: 0,
        donationsOverTime: [],
        donationsPerCampaign: [],
        donationsByCategory: [],
        donationsByPaymentMethod: [],
        campaignSuccessRate: 0,
        allFilteredDonations: [],
      };
    }

    let totalNetRaised = 0;
    let totalGrossRaised = 0;
    let totalFees = 0;
    let successfulDonationsCount = 0;
    let failedDonationsCount = 0;
    let refundedDonationsCount = 0;

    const allDonors = new Set<string>();
    
    filteredDonations.forEach(donation => {
      if (donation.status === 'succeeded') {
        successfulDonationsCount++;
        allDonors.add(donation.donorName); 
        totalGrossRaised += donation.amount;
        totalFees += donation.fees || 0;
        totalNetRaised += donation.netAmount ?? (donation.amount - (donation.fees || 0));
      } else if (donation.status === 'failed') {
        failedDonationsCount++;
      } else if (donation.status === 'refunded') {
        refundedDonationsCount++;
        // Note: refunded amounts are often negative or handled separately in totals.
        // For this summary, we're counting them but not adjusting totals yet.
      }
    });

    const donationsOverTime = filteredDonations
      .filter(d => d.status === 'succeeded')
      .sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime())
      .reduce((acc, donation) => {
        const monthYear = format(parseISO(donation.date), 'yyyy-MM');
        const existingEntry = acc.find(entry => entry.month === monthYear);
        const donationValue = donation.netAmount ?? (donation.amount - (donation.fees || 0));
        if (existingEntry) {
          existingEntry.total += donationValue;
        } else {
          acc.push({ month: monthYear, total: donationValue, name: format(parseISO(donation.date), 'MMM yy') });
        }
        return acc;
      }, [] as { month: string; total: number; name: string }[])
      .sort((a,b) => a.month.localeCompare(b.month));


    const donationsPerCampaign = filteredCampaigns.map(campaign => ({
      name: campaign.name,
      // Calculate net raised for this campaign based *only* on filtered donations
      total: filteredDonations
        .filter(d => d.campaignId === campaign.id && d.status === 'succeeded')
        .reduce((sum, d) => sum + (d.netAmount ?? (d.amount - (d.fees || 0))), 0),
    })).filter(c => c.total > 0).sort((a,b) => b.total - a.total).slice(0,10); 

    const donationsByCategory = filteredCampaigns.reduce((acc, campaign) => {
      const category = campaign.category || 'Uncategorized';
      const existing = acc.find(item => item.name === category);
      // Calculate net raised for this campaign based *only* on filtered donations
      const campaignNetRaised = filteredDonations
        .filter(d => d.campaignId === campaign.id && d.status === 'succeeded')
        .reduce((sum, d) => sum + (d.netAmount ?? (d.amount - (d.fees || 0))), 0);

      if (campaignNetRaised > 0) {
        if (existing) {
            existing.value += campaignNetRaised; 
        } else {
            acc.push({ name: category, value: campaignNetRaised });
        }
      }
      return acc;
    }, [] as { name: string; value: number }[]).filter(c => c.value > 0);

    const donationsByPaymentMethod = filteredDonations
        .filter(d => d.status === 'succeeded')
        .reduce((acc, donation) => {
        const method = donation.paymentMethod || 'Unknown';
        const existing = acc.find(item => item.name === method);
        if (existing) {
            existing.value += donation.amount; // Gross amount by payment method
        } else {
            acc.push({ name: method, value: donation.amount});
        }
        return acc;
    }, [] as { name: string; value: number }[]).filter(pm => pm.value > 0);

    const successfulCampaigns = filteredCampaigns.filter(c => {
        const campaignNetFromFilteredDonations = filteredDonations
            .filter(d => d.campaignId === c.id && d.status === 'succeeded')
            .reduce((sum, d) => sum + (d.netAmount ?? (d.amount - (d.fees || 0))), 0);
        return campaignNetFromFilteredDonations >= c.goalAmount;
    }).length;
    const campaignSuccessRate = filteredCampaigns.length > 0 ? (successfulCampaigns / filteredCampaigns.length) * 100 : 0;


    return {
      totalNetRaised,
      totalGrossRaised,
      totalFees,
      totalCampaigns: filteredCampaigns.length,
      totalDonationsCount: filteredDonations.length,
      successfulDonationsCount,
      failedDonationsCount,
      refundedDonationsCount,
      uniqueDonors: allDonors.size,
      averageNetDonation: successfulDonationsCount > 0 ? totalNetRaised / successfulDonationsCount : 0,
      averageGrossDonation: successfulDonationsCount > 0 ? totalGrossRaised / successfulDonationsCount : 0,
      donationsOverTime,
      donationsPerCampaign,
      donationsByCategory,
      donationsByPaymentMethod,
      campaignSuccessRate,
      allFilteredDonations: filteredDonations,
    };
  }, [filteredCampaignsAndDonations]);

  const chartConfigBase = {
    total: { label: "Total Raised (Net)", color: "hsl(var(--chart-1))" },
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
    if (!analyticsData || analyticsData.allFilteredDonations.length === 0) {
      toast({ title: "No data to export", description: "Please adjust filters or ensure donations exist for the period.", variant: "destructive" });
      return;
    }

    const donationRows: string[] = [];
    analyticsData.allFilteredDonations.forEach(donation => {
        const row = [
            `"${(donation.campaignName || "N/A").replace(/"/g, '""')}"`,
            isValid(parseISO(donation.date)) ? format(parseISO(donation.date), 'yyyy-MM-dd HH:mm:ss') : "Invalid Date",
            `"${(donation.donorName || "N/A").replace(/"/g, '""')}"`,
            donation.amount,
            donation.fees || 0,
            donation.netAmount || (donation.amount - (donation.fees || 0)),
            donation.currency || "KES",
            donation.paymentMethod || "N/A",
            donation.status || "N/A",
            donation.reconciliationStatus || "unreconciled",
            donation.transactionId || "N/A",
            donation.paymentGatewayReference || "N/A",
            donation.recurringDetails ? donation.recurringDetails.frequency : "N/A",
            donation.recurringDetails && donation.recurringDetails.nextDonationDate && isValid(parseISO(donation.recurringDetails.nextDonationDate)) ? format(parseISO(donation.recurringDetails.nextDonationDate), 'yyyy-MM-dd') : "N/A",
        ].join(',');
        donationRows.push(row);
    });
    
    const headers = [
      "Campaign Name", "Donation Date", "Donor Name",
      "Gross Amount", "Fees", "Net Amount", "Currency", "Payment Method", "Status", "Reconciliation Status",
      "Transaction ID", "Gateway Ref", "Recurring Freq", "Next Recurring Date"
    ];

    const csvContent = [headers.join(','), ...donationRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute("download", `kipochi_donations_report_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else {
      toast({ title: "Download failed", description: "Your browser does not support this feature.", variant: "destructive" });
    }
  }, [analyticsData, toast]);

  const handleDownloadPDF = useCallback(() => {
    if (!analyticsData || analyticsData.allFilteredDonations.length === 0) {
      toast({ title: "No data for PDF", description: "Please adjust filters or ensure donations exist.", variant: "destructive" });
      return;
    }
    console.log("[PDF_REPORT_DATA] Data for PDF generation:", {
      summary: {
        totalNetRaised: analyticsData.totalNetRaised,
        totalGrossRaised: analyticsData.totalGrossRaised,
        totalFees: analyticsData.totalFees,
        totalCampaigns: analyticsData.totalCampaigns,
        totalDonationsCount: analyticsData.totalDonationsCount,
        successfulDonationsCount: analyticsData.successfulDonationsCount,
        failedDonationsCount: analyticsData.failedDonationsCount,
        refundedDonationsCount: analyticsData.refundedDonationsCount,
        uniqueDonors: analyticsData.uniqueDonors,
        averageNetDonation: analyticsData.averageNetDonation,
        averageGrossDonation: analyticsData.averageGrossDonation,
        campaignSuccessRate: analyticsData.campaignSuccessRate,
      },
      campaignsCount: filteredCampaignsAndDonations.campaigns.length,
      donations: analyticsData.allFilteredDonations.map(d => ({
        campaign: d.campaignName,
        date: d.date,
        donor: d.donorName,
        gross: d.amount,
        fees: d.fees,
        net: d.netAmount,
        currency: d.currency,
        method: d.paymentMethod,
        status: d.status,
        reconStatus: d.reconciliationStatus,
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
  }, [analyticsData, filteredCampaignsAndDonations.campaigns.length, toast]);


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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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
             <div>
              <Label htmlFor="campaign-filter">Campaign</Label>
              <Select value={selectedCampaignId} onValueChange={setSelectedCampaignId}>
                <SelectTrigger id="campaign-filter">
                  <SelectValue placeholder="Select campaign" />
                </SelectTrigger>
                <SelectContent>
                  {allCampaignNames.map(camp => (
                    <SelectItem key={camp.id} value={camp.id}>{camp.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
             <Button onClick={() => {
                setDateRange({ from: undefined, to: undefined });
                setSelectedCategory('all');
                setSelectedCampaignId('all');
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
      
      {filteredCampaignsAndDonations.campaigns.length === 0 && filteredCampaignsAndDonations.donations.length === 0 && (
         <Card>
            <CardContent className="py-10 text-center">
              <AlertTriangle className="mx-auto h-12 w-12 text-muted-foreground mb-2" />
              <p className="text-muted-foreground">No campaigns or donations match the current filters.</p>
            </CardContent>
         </Card>
      )}

      {(filteredCampaignsAndDonations.campaigns.length > 0 || filteredCampaignsAndDonations.donations.length > 0) && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Overall Performance (Filtered)</CardTitle>
              <CardDescription>Key metrics based on the selected filters. Net Raised is based on successful donations within the filtered criteria.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 text-center">
                <Card className="p-4">
                  <DollarSign className="h-8 w-8 mx-auto text-primary mb-2" />
                  <p className="text-2xl font-bold">{formatCurrency(analyticsData.totalNetRaised)}</p>
                  <p className="text-sm text-muted-foreground">Total Net Raised</p>
                </Card>
                 <Card className="p-4">
                  <DollarSign className="h-8 w-8 mx-auto text-secondary mb-2" />
                  <p className="text-2xl font-bold">{formatCurrency(analyticsData.totalGrossRaised)}</p>
                  <p className="text-sm text-muted-foreground">Total Gross Raised</p>
                </Card>
                <Card className="p-4">
                  <ListChecks className="h-8 w-8 mx-auto text-primary mb-2" />
                  <p className="text-2xl font-bold">{analyticsData.totalCampaigns}</p>
                  <p className="text-sm text-muted-foreground">Filtered Campaigns</p>
                </Card>
                 <Card className="p-4">
                  <Users className="h-8 w-8 mx-auto text-primary mb-2" />
                  <p className="text-2xl font-bold">{analyticsData.successfulDonationsCount}</p>
                  <p className="text-sm text-muted-foreground">Successful Donations</p>
                </Card>
                <Card className="p-4">
                  <Users className="h-8 w-8 mx-auto text-primary mb-2" />
                  <p className="text-2xl font-bold">{analyticsData.uniqueDonors}</p>
                  <p className="text-sm text-muted-foreground">Unique Donors</p>
                </Card>
                <Card className="p-4">
                  <TrendingUp className="h-8 w-8 mx-auto text-primary mb-2" />
                  <p className="text-2xl font-bold">{formatCurrency(analyticsData.averageGrossDonation)}</p>
                  <p className="text-sm text-muted-foreground">Avg. Gross Donation</p>
                </Card>
                <Card className="p-4">
                  <Percent className="h-8 w-8 mx-auto text-primary mb-2" />
                  <p className="text-2xl font-bold">{analyticsData.campaignSuccessRate.toFixed(1)}%</p>
                  <p className="text-sm text-muted-foreground">Campaign Success Rate</p>
                </Card>
                 <Card className="p-4">
                  <DollarSign className="h-8 w-8 mx-auto text-destructive mb-2" />
                  <p className="text-2xl font-bold">{formatCurrency(analyticsData.totalFees)}</p>
                  <p className="text-sm text-muted-foreground">Total Fees (Est.)</p>
                </Card>
                 <Card className="p-4">
                  <MinusCircle className="h-8 w-8 mx-auto text-red-500 mb-2" />
                  <p className="text-2xl font-bold">{analyticsData.failedDonationsCount}</p>
                  <p className="text-sm text-muted-foreground">Failed Donations</p>
                </Card>
                 <Card className="p-4">
                  <RefreshCw className="h-8 w-8 mx-auto text-blue-500 mb-2" />
                  <p className="text-2xl font-bold">{analyticsData.refundedDonationsCount}</p>
                  <p className="text-sm text-muted-foreground">Refunded Donations</p>
                </Card>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Donations Over Time (Net)</CardTitle>
                <CardDescription>Monthly net fundraising trends for filtered successful donations.</CardDescription>
              </CardHeader>
              <CardContent>
                {analyticsData.donationsOverTime.length > 0 ? (
                  <ChartContainer config={chartConfigBase} className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analyticsData.donationsOverTime} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
                        <YAxis tickFormatter={(value) => formatCurrency(value as number)} tickLine={false} axisLine={false} tickMargin={8} />
                        <RechartsTooltip 
                            contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 'var(--radius)'}}
                            labelStyle={{color: 'hsl(var(--foreground))'}}
                            formatter={(value) => [formatCurrency(value as number), "Total Net Raised"]}
                        />
                        <Line type="monotone" dataKey="total" stroke="var(--color-total)" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                ) : <p className="text-muted-foreground text-center py-10">Not enough successful donation data for trend analysis with current filters.</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Campaigns by Net Amount Raised (Filtered)</CardTitle>
                <CardDescription>Net amounts for top campaigns based on filtered successful donations.</CardDescription>
              </CardHeader>
              <CardContent>
                {analyticsData.donationsPerCampaign.length > 0 ? (
                  <ChartContainer config={chartConfigBase} className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analyticsData.donationsPerCampaign} layout="vertical" margin={{ top: 5, right: 30, left: 5, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" tickFormatter={(value) => formatCurrency(value as number)} tickLine={false} axisLine={false} tickMargin={8} />
                            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} tickMargin={8} width={120} 
                                   tickFormatter={(value) => value.length > 15 ? `${value.substring(0,15)}...` : value} 
                            />
                            <RechartsTooltip 
                                contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: 'var(--radius)'}}
                                labelStyle={{color: 'hsl(var(--foreground))'}}
                                formatter={(value) => [formatCurrency(value as number), "Total Net Raised"]}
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
                <CardTitle>Net Donations by Category (Filtered)</CardTitle>
                <CardDescription>Distribution of net funds from successful donations across campaign categories.</CardDescription>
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
                ): <p className="text-muted-foreground text-center py-10">No category data from successful donations with current filters.</p>}
              </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Gross Donations by Payment Method (Filtered)</CardTitle>
                    <CardDescription>Distribution of gross funds from successful donations by payment method.</CardDescription>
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
                                        <RechartsCell key={`cell-pm-${index}`} fill={chartColors[(index + 2) % chartColors.length]} /> 
                                    ))}
                                </Pie>
                                <RechartsLegend content={<ChartLegendContent />} />
                            </RechartsPieChart>
                        </ResponsiveContainer>
                    </ChartContainer>
                    ): <p className="text-muted-foreground text-center py-10">No payment method data from successful donations with current filters.</p>}
                </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-primary"/> Detailed Donations Log (Filtered)</CardTitle>
                <CardDescription>A log of all donations matching the current filter criteria. This table displays a maximum of 100 recent donations for performance.</CardDescription>
            </CardHeader>
            <CardContent>
                {analyticsData.allFilteredDonations.length > 0 ? (
                    <ScrollArea className="h-[400px] w-full">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Campaign</TableHead>
                                    <TableHead>Donor</TableHead>
                                    <TableHead className="text-right">Gross Amt.</TableHead>
                                    <TableHead className="text-right">Fees</TableHead>
                                    <TableHead className="text-right">Net Amt.</TableHead>
                                    <TableHead>Method</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Recon Status</TableHead>
                                    <TableHead>Tx ID</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {analyticsData.allFilteredDonations.slice(0, 100).map(donation => (
                                    <TableRow key={donation.id}>
                                        <TableCell>{formatDistanceToNow(parseISO(donation.date), { addSuffix: true })}</TableCell>
                                        <TableCell className="max-w-[150px] truncate" title={donation.campaignName}>{donation.campaignName}</TableCell>
                                        <TableCell className="max-w-[150px] truncate" title={donation.donorName}>{donation.donorName}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(donation.amount, donation.currency)}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(donation.fees || 0, donation.currency)}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(donation.netAmount ?? (donation.amount - (donation.fees || 0)), donation.currency)}</TableCell>
                                        <TableCell>{donation.paymentMethod}</TableCell>
                                        <TableCell><Badge variant={donation.status === 'succeeded' ? 'default' : donation.status === 'failed' ? 'destructive' : 'secondary'} className="capitalize flex items-center gap-1">{getDonationStatusIcon(donation.status)} {donation.status}</Badge></TableCell>
                                        <TableCell><Badge variant="outline" className="capitalize">{donation.reconciliationStatus || 'unreconciled'}</Badge></TableCell>
                                        <TableCell className="max-w-[100px] truncate" title={donation.transactionId}>{donation.transactionId}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                         {analyticsData.allFilteredDonations.length > 100 && <p className="text-sm text-muted-foreground text-center mt-4">Displaying first 100 donations. Export CSV for full data.</p>}
                    </ScrollArea>
                ) : (
                    <p className="text-muted-foreground text-center py-10">No donations match the current filters.</p>
                )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
