
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    MessageSquare, 
    Coins,
    Users,
    Loader2,
    PlusCircle,
    ListChecks,
    Settings,
    BarChart4,
    Banknote
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import type { Campaign as ContextCampaign, Donation as ContextDonation } from '@/lib/types';
import { Progress } from '@/components/ui/progress';


interface User {
    id: string;
    name: string;
    phoneNumber: string;
    role: 'admin' | 'organizer' | 'donor';
}


const mockUser: User = {
    id: 'user1',
    name: 'John Doe',
    phoneNumber: '+254712345678',
    role: 'admin',
};

const mockUsers: User[] = [
    { id: 'user1', name: 'John Doe', phoneNumber: '+254712345678', role: 'admin' },
    { id: 'user2', name: 'Alice Smith', phoneNumber: '+254722111222', role: 'organizer' },
    { id: 'user3', name: 'Bob Johnson', phoneNumber: '+254733444555', role: 'donor' },
    { id: 'user4', name: 'Sarah Williams', phoneNumber: '+254799888777', role: 'donor' },
];

const paymentMethods = [
    { value: 'M-Pesa', label: 'M-Pesa' },
    { value: 'Airtel Money', label: 'Airtel Money' },
    { value: 'WorldRemit', label: 'WorldRemit' },
    { value: 'NALA', label: 'NALA' },
    { value: 'Sendwave', label: 'Sendwave' },
];


const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeInOut' } },
    exit: { opacity: 0, y: -20, transition: { duration: 0.2 } },
};


const formatCurrency = (amount: number, currency: string = 'KES') => {
    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: currency,
    }).format(amount);
};


const CampaignCard = ({ campaign, onDonate }: { campaign: ContextCampaign; onDonate: (campaignId: string) => void }) => {
    const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
    
    const daysLeft = campaign.endDate 
        ? Math.ceil((new Date(campaign.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;

    return (
        <motion.div variants={cardVariants} initial="hidden" animate="visible" exit="exit">
            <Card className="mb-4 hover:shadow-lg transition-shadow">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Coins className="w-5 h-5 text-primary" />
                        {campaign.name}
                    </CardTitle>
                    <CardDescription className="line-clamp-3">{campaign.description}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="mb-4">
                        <div className="font-semibold text-sm">Raised: {formatCurrency(campaign.currentAmount, campaign.currency)} / {formatCurrency(campaign.goalAmount, campaign.currency)}</div>
                        <Progress value={progress} className="h-2.5 [&>div]:bg-secondary" />
                        {daysLeft !== null ? (
                             <p className="text-xs text-muted-foreground mt-1">{daysLeft > 0 ? `${daysLeft} days left` : 'Ended'}</p>
                        ) : (
                            <p className="text-xs text-muted-foreground mt-1">Ongoing</p>
                        )}
                    </div>
                    <Button onClick={() => onDonate(campaign.id)} className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">
                        <Coins className="mr-2 h-4 w-4" /> Donate
                    </Button>
                </CardContent>
            </Card>
        </motion.div>
    );
};


const ContributionForm = ({ campaign, onContribute, onCancel }: { campaign: ContextCampaign, onContribute: (campaignId: string, amount: number, paymentMethod: string) => void, onCancel: () => void }) => {
    const [amount, setAmount] = useState<number>(100); 
    const [paymentMethod, setPaymentMethod] = useState<string>('M-Pesa');
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    const handleContribute = async () => {
        if (amount <= 0) {
            setError('Please enter a valid amount.');
            return;
        }
        setLoading(true);
        setError(null);
        try {
            await new Promise((resolve) => setTimeout(resolve, 1000)); 
            onContribute(campaign.id, amount, paymentMethod); 
            setAmount(100); 
        } catch (err: any) {
            setError(err.message || 'Failed to process payment. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.3 }}
        >
            <Card className="mb-4 shadow-xl">
                <CardHeader>
                    <CardTitle className="text-primary">Contribute to {campaign.name}</CardTitle>
                    <CardDescription>Enter the amount you&apos;d like to contribute.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="mb-4 space-y-3">
                        <Input
                            type="number"
                            placeholder="Amount"
                            value={amount}
                            onChange={(e) => setAmount(Number(e.target.value))}
                            className="mb-2"
                            disabled={loading}
                        />
                        <Select onValueChange={setPaymentMethod} value={paymentMethod} disabled={loading}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Payment Method" />
                            </SelectTrigger>
                            <SelectContent>
                                {paymentMethods.map((method) => (
                                    <SelectItem key={method.value} value={method.value}>
                                        {method.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {error && <p className="text-destructive text-sm mt-2">{error}</p>}
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={onCancel} disabled={loading}>
                            Cancel
                        </Button>
                        <Button onClick={handleContribute} disabled={loading} className="flex items-center bg-accent hover:bg-accent/90 text-accent-foreground">
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Contribute
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
};


const CampaignDetails = ({ campaign }: { campaign: ContextCampaign }) => {
    const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
    const daysLeft = campaign.endDate 
        ? Math.ceil((new Date(campaign.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;

    return (
        <Card className="mb-4 shadow-lg">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-primary">
                    <Coins className="w-6 h-6 text-secondary" />
                    {campaign.name}
                </CardTitle>
                <CardDescription>{campaign.description}</CardDescription>
                 {campaign.isGroupOnly && (
                    <div className="mt-2 text-sm text-muted-foreground">
                        <span className="font-semibold">This is a WhatsApp Group Campaign.</span>
                        {campaign.whatsAppGroupId && ` (Group ID: ${campaign.whatsAppGroupId})`}
                    </div>
                )}
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                        <div className="font-semibold text-muted-foreground">Organizer:</div>
                        <p className="text-foreground">{campaign.creatorName}</p>
                    </div>
                    <div>
                        <div className="font-semibold text-muted-foreground">Category:</div>
                        <p className="text-foreground">{campaign.category || "N/A"}</p>
                    </div>
                    <div>
                        <div className="font-semibold text-muted-foreground">Goal Amount:</div>
                        <p className="text-foreground">{formatCurrency(campaign.goalAmount, campaign.currency)}</p>
                    </div>
                     <div>
                        <div className="font-semibold text-muted-foreground">Start Date:</div>
                        <p className="text-foreground">{new Date(campaign.startDate).toLocaleDateString()}</p>
                    </div>
                    {campaign.endDate && (
                        <div>
                            <div className="font-semibold text-muted-foreground">End Date:</div>
                            <p className="text-foreground">{new Date(campaign.endDate).toLocaleDateString()}</p>
                        </div>
                    )}
                </div>
                

                <div className="mb-4">
                    <div className="font-semibold text-sm">Progress: {formatCurrency(campaign.currentAmount, campaign.currency)} / {formatCurrency(campaign.goalAmount, campaign.currency)}</div>
                     <Progress value={progress} className="h-3 [&>div]:bg-secondary" />
                     {daysLeft !== null ? (
                         <p className="text-xs text-muted-foreground mt-1">{daysLeft > 0 ? `${daysLeft} days left` : 'Ended'}</p>
                    ) : (
                        <p className="text-xs text-muted-foreground mt-1">Ongoing</p>
                    )}
                </div>
                <div>
                    <div className="font-semibold text-muted-foreground">Recent Donations ({campaign.donations.length}):</div>
                    {campaign.donations && campaign.donations.length > 0 ? (
                        <ul className="list-disc list-inside text-sm text-foreground max-h-40 overflow-y-auto">
                            {campaign.donations.slice(0, 5).map((donation: ContextDonation) => ( 
                                <li key={donation.id}>
                                    {formatCurrency(donation.amount, donation.currency)} by {donation.donorName} - {new Date(donation.date).toLocaleDateString()}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-muted-foreground text-sm">No donations yet.</p>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}


export default function FundraisingAppPage() {
    const { campaigns, addCampaign: contextAddCampaign, addDonation: contextAddDonation, getCampaignById } = useCampaignsContext();
    const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
    const [user, setUser] = useState<User>(mockUser); 
    const [loading, setLoading] = useState<boolean>(false);
    const [showCreateCampaign, setShowCreateCampaign] = useState(false);
    
    interface NewCampaignFormState {
        name: string;
        description: string;
        goalAmount: number;
        endDate?: Date; 
        currency: string;
        category: string;
        isGroupOnly: boolean;
        whatsAppGroupId?: string;
    }
    const initialNewCampaignState: NewCampaignFormState = {
        name: '',
        description: '',
        goalAmount: 10000,
        endDate: undefined, 
        currency: 'KES',
        category: 'General',
        isGroupOnly: false,
        whatsAppGroupId: ''
    };
    const [newCampaign, setNewCampaign] = useState<NewCampaignFormState>(initialNewCampaignState);

    const campaignCategories = [
        "Education", "Health", "Community", "Emergency", "Arts", "Sports", 
        "Wedding", "Funeral", "Graduation", "Get Together", "Birthday", "Family Reunion", "Other"
    ];
    const currencies = ["KES", "USD", "UGX", "TZS", "RWF", "EUR", "GBP"];


    const handleCreateCampaign = async () => {
        if (
            !newCampaign.name ||
            !newCampaign.description ||
            newCampaign.goalAmount <= 0 ||
            !newCampaign.category ||
            !newCampaign.currency
        ) {
            alert('Please fill in all required campaign details (Title, Description, Goal, Category, Currency).');
            return;
        }
        setLoading(true);
        
        const campaignDataForContext: Omit<ContextCampaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'> = {
            name: newCampaign.name,
            description: newCampaign.description,
            goalAmount: newCampaign.goalAmount,
            creatorName: user.name, 
            endDate: newCampaign.endDate ? newCampaign.endDate.toISOString() : undefined,
            currency: newCampaign.currency,
            category: newCampaign.category,
            isGroupOnly: newCampaign.isGroupOnly,
            whatsAppGroupId: newCampaign.isGroupOnly ? newCampaign.whatsAppGroupId : undefined,
        };
        
        try {
          await new Promise(resolve => setTimeout(resolve, 500));
          contextAddCampaign(campaignDataForContext);
          setNewCampaign(initialNewCampaignState);
          setShowCreateCampaign(false);
        } catch (error) {
          console.error("Failed to create campaign:", error);
          alert("Failed to create campaign. Please try again.");
        } finally {
          setLoading(false);
        }
    };

    const handleDonate = (campaignId: string) => {
        setSelectedCampaignId(campaignId);
    };

    const handleContribute = (campaignId: string, amount: number, paymentMethod: string) => {
        console.log(`Attempting to contribute ${amount} via ${paymentMethod} to campaign ${campaignId}`);
        
        const placeholderReceipt = `https://picsum.photos/seed/receipt${Date.now()}/300/450`;
        
        const targetCampaign = campaigns.find(c=>c.id === campaignId);
        if (!targetCampaign) {
            console.error("Campaign not found for donation");
            alert("Error: Campaign not found.");
            return;
        }

        contextAddDonation(campaignId, { 
            donorName: user.name, 
            amount, 
            currency: targetCampaign.currency || 'KES' 
        }, placeholderReceipt);
        
        setSelectedCampaignId(null); 
    };

    const handleCancelContribute = () => {
        setSelectedCampaignId(null);
    };
    
    const handleViewDetails = (campaignId: string) => {
      setSelectedCampaignId(campaignId);
    }

    const selectedCampaignObject = selectedCampaignId ? getCampaignById(selectedCampaignId) : null;


    return (
        <div className="container mx-auto p-4 md:p-6">
            <header className="mb-6 flex items-center justify-between">
                <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-3 text-primary">
                    <Banknote className='h-7 w-7 md:h-8 md:w-8' />
                    Kipochi Fundraiser
                </h1>
                 <MessageSquare className="h-7 w-7 md:h-8 md:w-8 text-muted-foreground hover:text-accent transition-colors cursor-pointer" title="WhatsApp Integration (Conceptual)" />
            </header>

            <Tabs defaultValue="campaigns" className="w-full">
                <TabsList className="mb-4 grid w-full grid-cols-2 sm:grid-cols-4">
                    <TabsTrigger value="campaigns" className="flex items-center gap-2">
                        <ListChecks className='h-4 w-4' />
                        Campaigns
                    </TabsTrigger>
                    {user.role === 'admin' && (
                        <TabsTrigger value="users" className="flex items-center gap-2">
                            <Users className='h-4 w-4' />
                            Users
                        </TabsTrigger>
                    )}
                     {user.role === 'admin' && (
                        <TabsTrigger value="settings" className="flex items-center gap-2">
                            <Settings className='h-4 w-4' />
                            Settings
                        </TabsTrigger>
                    )}
                    <TabsTrigger value="reports" className="flex items-center gap-2">
                        <BarChart4 className='h-4 w-4' />
                        Reports
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="campaigns">
                    <div className="mb-6 flex justify-end">
                        <Button onClick={() => { setShowCreateCampaign(!showCreateCampaign); setSelectedCampaignId(null); }} className="flex items-center bg-primary hover:bg-primary/90 text-primary-foreground">
                            <PlusCircle className='mr-2 h-4 w-4' />
                            {showCreateCampaign ? 'Cancel' : 'New Campaign'}
                        </Button>
                    </div>

                    <AnimatePresence mode="wait">
                        {showCreateCampaign && !selectedCampaignObject && (
                            <motion.div
                                key="create-form"
                                initial={{ opacity: 0, y: -20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 20 }}
                                transition={{ duration: 0.3 }}
                            >
                                <Card className="mb-6 shadow-xl">
                                    <CardHeader>
                                        <CardTitle className="text-primary">Create New Campaign</CardTitle>
                                        <CardDescription>Fill in the details below to start a new fundraising campaign.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <Input
                                            placeholder="Campaign Title (e.g., Kibera Kids School Fund)"
                                            value={newCampaign.name}
                                            onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })}
                                        />
                                        <Textarea
                                            placeholder="Campaign Description (Tell the story, why it's important, include beneficiary details)"
                                            value={newCampaign.description}
                                            onChange={(e) => setNewCampaign({ ...newCampaign, description: e.target.value })}
                                            rows={4}
                                        />
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <Input
                                                type="number"
                                                placeholder="Goal Amount"
                                                value={newCampaign.goalAmount || ''} 
                                                onChange={(e) => setNewCampaign({ ...newCampaign, goalAmount: Number(e.target.value)})}
                                            />
                                            <Select value={newCampaign.currency} onValueChange={(value) => setNewCampaign({ ...newCampaign, currency: value })}>
                                                <SelectTrigger><SelectValue placeholder="Currency" /></SelectTrigger>
                                                <SelectContent>
                                                    {currencies.map(curr => (
                                                        <SelectItem key={curr} value={curr}>{curr}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <Input
                                                type="date"
                                                placeholder="End Date (Optional)"
                                                value={newCampaign.endDate ? newCampaign.endDate.toISOString().split('T')[0] : ''}
                                                onChange={(e) => setNewCampaign({ ...newCampaign, endDate: e.target.value ? new Date(e.target.value) : undefined })}
                                                min={new Date(Date.now() + 86400000).toISOString().split('T')[0]} // Tomorrow
                                            />
                                            <Select value={newCampaign.category} onValueChange={(value) => setNewCampaign({ ...newCampaign, category: value })}>
                                                <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
                                                <SelectContent>
                                                    {campaignCategories.map(cat => (
                                                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="flex items-center space-x-2 pt-2">
                                            <Checkbox 
                                                id="isGroupOnly" 
                                                checked={newCampaign.isGroupOnly}
                                                onCheckedChange={(checked) => setNewCampaign({...newCampaign, isGroupOnly: !!checked})}
                                            />
                                            <Label htmlFor="isGroupOnly" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                                This is a WhatsApp Group-Only Campaign
                                            </Label>
                                        </div>

                                        {newCampaign.isGroupOnly && (
                                            <Input
                                                placeholder="WhatsApp Group ID (Optional)"
                                                value={newCampaign.whatsAppGroupId || ''}
                                                onChange={(e) => setNewCampaign({ ...newCampaign, whatsAppGroupId: e.target.value })}
                                                className="mt-2"
                                            />
                                        )}


                                        <div className="flex justify-end gap-2 pt-4">
                                            <Button variant="outline" onClick={() => setShowCreateCampaign(false)} disabled={loading}>
                                                Cancel
                                            </Button>
                                            <Button onClick={handleCreateCampaign} disabled={loading} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                                                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                Create Campaign
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            </motion.div>
                        )}

                        {selectedCampaignObject && (
                             <motion.div 
                                key={selectedCampaignObject.id} 
                                variants={cardVariants} 
                                initial="hidden" 
                                animate="visible" 
                                exit="exit"
                            >
                                <Button variant="outline" onClick={() => setSelectedCampaignId(null)} className="mb-4">
                                    &larr; Back to Campaigns
                                </Button>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                  <CampaignDetails campaign={selectedCampaignObject} />
                                  <ContributionForm
                                      campaign={selectedCampaignObject}
                                      onContribute={handleContribute}
                                      onCancel={handleCancelContribute} 
                                  />
                                </div>
                            </motion.div>
                        )}

                        {!showCreateCampaign && !selectedCampaignObject && (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {campaigns.length > 0 ? campaigns.map((campaign) => (
                                    <CampaignCard key={campaign.id} campaign={campaign} onDonate={handleViewDetails} />
                                )) : <p className="col-span-full text-center text-muted-foreground py-8">No active campaigns. Create one to get started!</p>}
                            </div>
                        )}
                    </AnimatePresence>
                </TabsContent>
                <TabsContent value="users">
                    <Card className="shadow-lg">
                        <CardHeader>
                            <CardTitle className="text-primary">User Management</CardTitle>
                            <CardDescription>List of users in the Kipochi platform.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {mockUsers.map((u) => (
                                <div key={u.id} className="mb-4 p-4 border rounded-lg shadow-sm hover:shadow-md transition-shadow bg-card">
                                    <div className="font-semibold text-foreground">{u.name}</div>
                                    <div className="text-sm text-muted-foreground">Phone: {u.phoneNumber}</div>
                                    <div className="text-sm text-muted-foreground">Role: <span className="capitalize font-medium text-accent">{u.role}</span></div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="settings">
                    <Card className="shadow-lg">
                        <CardHeader>
                            <CardTitle className="text-primary">Platform Settings</CardTitle>
                            <CardDescription>Configure application settings (Admin only).</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                           <p className="text-muted-foreground">This section is a placeholder for various platform settings such as:</p>
                            <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                                <li>Default currency and supported currencies</li>
                                <li>Payment gateway integrations (M-Pesa, Airtel Money, etc.)</li>
                                <li>Notification templates (Email, SMS, WhatsApp)</li>
                                <li>Automated receipt generation settings</li>
                                <li>Fee structures and commission rates</li>
                                <li>Security settings (e.g., 2FA requirements)</li>
                            </ul>
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="reports">
                    <Card className="shadow-lg">
                        <CardHeader>
                            <CardTitle className="text-primary">Campaign Reports</CardTitle>
                            <CardDescription>Generate and view reports on fundraising activities.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <p className="text-muted-foreground">This section will allow users to generate various reports, such as:</p>
                             <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                                <li>Overall fundraising performance</li>
                                <li>Donations per campaign</li>
                                <li>Donor lists and contribution history</li>
                                <li>Payout summaries</li>
                                <li>Campaign engagement metrics</li>
                            </ul>
                            <Button disabled className="bg-accent text-accent-foreground hover:bg-accent/90">
                                <BarChart4 className="mr-2 h-4 w-4" /> Generate Sample Report (Coming Soon)
                            </Button>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
};
