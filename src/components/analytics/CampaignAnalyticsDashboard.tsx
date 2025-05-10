
"use client";

import React, { useMemo, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart as RechartsPieChart, Cell as RechartsCell, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis, Legend as RechartsLegend } from 'recharts';
import type { Campaign as ContextCampaign, Donation as ContextDonation } from '@/lib/types';
import { format, parseISO, isValid, startOfDay, endOfDay } from 'date-fns';
import { DollarSign, Users, ListChecks, Percent, TrendingUp, Download, Filter, AlertTriangle } from 'lucide-react';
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

    if (dateRange.from || dateRange.to) {
      const fromDateValid = dateRange.from && isValid(new Date(dateRange.from));
      const toDateValid = dateRange.to && isValid(new Date(dateRange.to));

      const filterFromDate = fromDateValid ? startOfDay(new Date(dateRange.from!)) : new Date(0); 
      const filterToDate = toDateValid ? endOfDay(new Date(dateRange.to!)) : new Date(8640000000000000); 

      tempCampaigns = tempCampaigns.filter(c => {
        const campaignStartDate = parseISO(c.startDate);
        const campaignEndDate = c.endDate && isValid(parseISO(c.endDate)) ? parseISO(c.endDate) : new Date(8640000000000000);
        return campaignStartDate <= filterToDate && campaignEndDate >= filterFromDate;
      });
    }

    if (selectedCategory !== 'all') {
      tempCampaigns = tempCampaigns.filter(c => c.category === selectedCategory);
    }
    return tempCampaigns;
  }, [initialCampaigns, dateRange, selectedCategory]);


  const analyticsData = useMemo(() => {
    if (!filteredCampaigns || filteredCampaigns.length === 0) {
      return {
        totalNetRaised: 0,
        totalGrossRaised: 0,
        totalFees: 0,
        totalCampaigns: 0,
        totalDonationsCount: 0,
        successfulDonationsCount: 0,
        uniqueDonors: 0,
        averageNetDonation: 0,
        donationsOverTime: [], // Will store net amounts
        donationsPerCampaign: [], // Based on campaign.currentAmount (net)
        donationsByCategory: [], // Based on campaign.currentAmount (net)
        donationsByPaymentMethod: [], // Based on gross donation amount
        campaignSuccessRate: 0,
      };
    }

    let totalNetRaised = 0;
    let totalGrossRaised = 0;
    let totalFees = 0;
    let totalDonationsCount = 0;
    let successfulDonationsCount = 0;

    const allDonors = new Set<string>();
    const allSuccessfulDonations: ContextDonation[] = [];

    filteredCampaigns.forEach(campaign => {
      // campaign.currentAmount should already be net
      totalNetRaised += campaign.currentAmount; 
      
      campaign.donations.forEach(donation => {
        totalDonationsCount++;
        if (donation.status === 'succeeded') {
          successfulDonationsCount++;
          allDonors.add(donation.donorName); 
          allSuccessfulDonations.push(donation);
          totalGrossRaised += donation.amount;
          totalFees += donation.fees || 0;
        }
      });
    });

    const donationsOverTime = allSuccessfulDonations
      .sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime())
      .reduce((acc, donation) => {
        const monthYear = format(parseISO(donation.date), 'yyyy-MM');
        const existingEntry = acc.find(entry => entry.month === monthYear);
        // Use netAmount for trend analysis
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
      total: campaign.currentAmount, // This is net
    })).sort((a,b) => b.total - a.total).slice(0,10); 

    const donationsByCategory = filteredCampaigns.reduce((acc, campaign) => {
      const category = campaign.category || 'Uncategorized';
      const existing = acc.find(item => item.name === category);
      if (existing) {
        existing.value += campaign.currentAmount; // campaign.currentAmount is net
      } else {
        acc.push({ name: category, value: campaign.currentAmount });
      }
      return acc;
    }, [] as { name: string; value: number }[]).filter(c => c.value > 0);

    const donationsByPaymentMethod = allSuccessfulDonations.reduce((acc, donation) => {
        const method = donation.paymentMethod || 'Unknown';
        const existing = acc.find(item => item.name === method);
        if (existing) {
            existing.value += donation.amount; // Gross amount by payment method
        } else {
            acc.push({ name: method, value: donation.amount});
        }
        return acc;
    }, [] as { name: string; value: number }[]).filter(pm => pm.value > 0);

    const successfulCampaigns = filteredCampaigns.filter(c => c.currentAmount >= c.goalAmount).length;
    const campaignSuccessRate = filteredCampaigns.length > 0 ? (successfulCampaigns / filteredCampaigns.length) * 100 : 0;


    return {
      totalNetRaised,
      totalGrossRaised,
      totalFees,
      totalCampaigns: filteredCampaigns.length,
      totalDonationsCount,
      successfulDonationsCount,
      uniqueDonors: allDonors.size,
      averageNetDonation: successfulDonationsCount > 0 ? totalNetRaised / successfulDonationsCount : 0,
      donationsOverTime,
      donationsPerCampaign,
      donationsByCategory,
      donationsByPaymentMethod,
      campaignSuccessRate,
    };
  }, [filteredCampaigns]);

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
    if (!analyticsData || filteredCampaigns.length === 0) {
      toast({ title: "No data to export", description: "Please adjust filters or ensure campaigns exist.", variant: "destructive" });
      return;
    }

    const campaignRows: string[] = [];
    filteredCampaigns.forEach(campaign => {
        campaign.donations.forEach(donation => {
            const row = [
                `"${campaign.name.replace(/"/g, '""')}"`,
                campaign.category || "N/A",
                isValid(parseISO(donation.date)) ? format(parseISO(donation.date), 'yyyy-MM-dd HH:mm:ss') : "Invalid Date",
                `"${(donation.donorName || "N/A").replace(/"/g, '""')}"`,
                donation.amount,
                donation.fees || 0,
                donation.netAmount || (donation.amount - (donation.fees || 0)),
                donation.currency || campaign.currency || "KES",
                donation.paymentMethod || "N/A",
                donation.status || "succeeded",
                donation.transactionId || "N/A",
                donation.paymentGatewayReference || "N/A",
                donation.recurringDetails ? donation.recurringDetails.frequency : "N/A",
                donation.recurringDetails && donation.recurringDetails.nextDonationDate && isValid(parseISO(donation.recurringDetails.nextDonationDate)) ? format(parseISO(donation.recurringDetails.nextDonationDate), 'yyyy-MM-dd') : "N/A",
            ].join(',');
            campaignRows.push(row);
        });
    });
    
    const headers = [
      "Campaign Name", "Campaign Category", "Donation Date", "Donor Name",
      "Gross Amount", "Fees", "Net Amount", "Currency", "Payment Method", "Status", 
      "Transaction ID", "Gateway Ref", "Recurring Freq", "Next Recurring Date"
    ];

    const csvContent = [headers.join(','), ...campaignRows].join('\n');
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
  }, [analyticsData, filteredCampaigns, toast]);

  const handleDownloadPDF = useCallback(() => {
    // PDF generation remains simulated
    if (!analyticsData || filteredCampaigns.length === 0) {
      toast({ title: "No data for PDF", description: "Please adjust filters or ensure campaigns exist.", variant: "destructive" });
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
        uniqueDonors: analyticsData.uniqueDonors,
        averageNetDonation: analyticsData.averageNetDonation,
        campaignSuccessRate: analyticsData.campaignSuccessRate,
      },
      campaigns: filteredCampaigns.map(c => ({ 
        name: c.name, 
        category: c.category,
        netRaised: c.currentAmount, 
        goal: c.goalAmount,
        startDate: c.startDate,
        endDate: c.endDate,
        successfulDonationsCount: c.donations.filter(d => d.status === 'succeeded').length,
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
              <AlertTriangle className="mx-auto h-12 w-12 text-muted-foreground mb-2" />
              <p className="text-muted-foreground">No campaigns or donations match the current filters.</p>
            </CardContent>
         </Card>
      )}

      {filteredCampaigns.length > 0 && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Overall Performance (Filtered)</CardTitle>
              <CardDescription>Key metrics for the selected campaigns and their donations.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-4 text-center">
                <Card className="p-4">
                  <DollarSign className="h-8 w-8 mx-auto text-primary mb-2" />
                  <p className="text-2xl font-bold">{formatCurrency(analyticsData.totalNetRaised)}</p>
                  <p className="text-sm text-muted-foreground">Total Net Raised</p>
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
                  <p className="text-2xl font-bold">{formatCurrency(analyticsData.averageNetDonation)}</p>
                  <p className="text-sm text-muted-foreground">Avg. Net Donation</p>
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
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Donations Over Time (Net)</CardTitle>
                <CardDescription>Monthly net fundraising trends for filtered campaigns.</CardDescription>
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
                            formatter={(value) => [formatCurrency(value as number), "Total Net Raised"]}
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
                <CardTitle>Top Campaigns by Net Amount Raised</CardTitle>
                <CardDescription>Performance of top filtered fundraising campaigns (net amounts).</CardDescription>
              </CardHeader>
              <CardContent>
                {analyticsData.donationsPerCampaign.length > 0 ? (
                  <ChartContainer config={chartConfigBase} className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analyticsData.donationsPerCampaign} layout="vertical" margin={{ top: 5, right: 30, left: 50, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" tickFormatter={(value) => formatCurrency(value as number)} tickLine={false} axisLine={false} tickMargin={8} />
                            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} tickMargin={8} width={100} 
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
                <CardTitle>Net Donations by Category</CardTitle>
                <CardDescription>Distribution of net funds across campaign categories for filtered data.</CardDescription>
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
                    <CardTitle>Gross Donations by Payment Method</CardTitle>
                    <CardDescription>Distribution of gross funds by payment method used for filtered data.</CardDescription>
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
                    ): <p className="text-muted-foreground text-center py-10">No payment method data with current filters.</p>}
                </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

