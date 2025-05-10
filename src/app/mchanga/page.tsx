
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    MessageSquare, // Replaced Whatsapp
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
import { useCampaignsContext } from '@/contexts/CampaignsContext';
import type { Campaign as ContextCampaign, Donation as ContextDonation } from '@/lib/types';

// Local types for UI state if needed, but try to use context types where possible
interface User {
    id: string;
    name: string;
    phoneNumber: string;
    role: 'admin' | 'organizer' | 'donor';
}

// Mock data for User specific parts of the UI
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

// Animation Variants
const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeInOut' } },
    exit: { opacity: 0, y: -20, transition: { duration: 0.2 } },
};

// Helper function to format currency
const formatCurrency = (amount: number, currency: string = 'KES') => {
    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: currency,
    }).format(amount);
};

// --- Components ---

// Campaign Card Component (Adapted for ContextCampaign)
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
                        <Coins className="w-5 h-5 text-yellow-500" />
                        {campaign.name}
                    </CardTitle>
                    <CardDescription>{campaign.description}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="mb-4">
                        <div className="font-semibold">Progress: {formatCurrency(campaign.currentAmount, campaign.currency)} / {formatCurrency(campaign.goalAmount, campaign.currency)}</div>
                        <div className="w-full bg-gray-200 rounded-full h-2.5 dark:bg-gray-700">
                            <div
                                className="bg-green-500 h-2.5 rounded-full"
                                style={{ width: `${progress}%` }}
                            ></div>
                        </div>
                        {daysLeft !== null ? (
                             <p className="text-sm text-gray-500 mt-1">{daysLeft > 0 ? `${daysLeft} days left` : 'Ended'}</p>
                        ) : (
                            <p className="text-sm text-gray-500 mt-1">Ongoing</p>
                        )}
                    </div>
                    <Button onClick={() => onDonate(campaign.id)} className="w-full">
                        <Coins className="mr-2 h-4 w-4" /> Donate
                    </Button>
                </CardContent>
            </Card>
        </motion.div>
    );
};

// Contribution Form Component (Adapted for ContextCampaign)
const ContributionForm = ({ campaign, onContribute, onCancel }: { campaign: ContextCampaign, onContribute: (campaignId: string, amount: number, paymentMethod: string) => void, onCancel: () => void }) => {
    const [amount, setAmount] = useState<number>(0);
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
            await new Promise((resolve) => setTimeout(resolve, 1000)); // Simulate payment processing
            onContribute(campaign.id, amount, paymentMethod); // paymentMethod is collected but might not be used by context
            setAmount(0); 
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
            <Card className="mb-4">
                <CardHeader>
                    <CardTitle>Contribute to {campaign.name}</CardTitle>
                    <CardDescription>Enter the amount you&apos;d like to contribute.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="mb-4">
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
                        {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={onCancel} disabled={loading}>
                            Cancel
                        </Button>
                        <Button onClick={handleContribute} disabled={loading} className="flex items-center">
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Contribute
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
};

// Campaign Details Component (Adapted for ContextCampaign)
const CampaignDetails = ({ campaign }: { campaign: ContextCampaign }) => {
    const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
    const daysLeft = campaign.endDate 
        ? Math.ceil((new Date(campaign.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;

    return (
        <Card className="mb-4">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Coins className="w-6 h-6 text-yellow-500" />
                    {campaign.name}
                </CardTitle>
                <CardDescription>{campaign.description}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="mb-6">
                    <div className="font-semibold">Organizer:</div>
                    <p>{campaign.creatorName}</p>
                </div>
                <div className="mb-6">
                    <div className="font-semibold">Goal Amount:</div>
                    <p>{formatCurrency(campaign.goalAmount, campaign.currency)}</p>
                </div>
                <div className="mb-6">
                    <div className="font-semibold">Start Date:</div>
                    <p>{new Date(campaign.startDate).toLocaleDateString()}</p>
                </div>
                {campaign.endDate && (
                    <div className="mb-6">
                        <div className="font-semibold">End Date:</div>
                        <p>{new Date(campaign.endDate).toLocaleDateString()}</p>
                    </div>
                )}

                <div className="mb-4">
                    <div className="font-semibold">Progress: {formatCurrency(campaign.currentAmount, campaign.currency)} / {formatCurrency(campaign.goalAmount, campaign.currency)}</div>
                    <div className="w-full bg-gray-200 rounded-full h-2.5 dark:bg-gray-700">
                        <div
                            className="bg-green-500 h-2.5 rounded-full"
                            style={{ width: `${progress}%` }}
                        ></div>
                    </div>
                     {daysLeft !== null ? (
                         <p className="text-sm text-gray-500 mt-1">{daysLeft > 0 ? `${daysLeft} days left` : 'Ended'}</p>
                    ) : (
                        <p className="text-sm text-gray-500 mt-1">Ongoing</p>
                    )}
                </div>
                <div className="mb-4">
                    <div className="font-semibold">Donations:</div>
                    {campaign.donations && campaign.donations.length > 0 ? (
                        <ul className="list-disc list-inside">
                            {campaign.donations.map((donation: ContextDonation) => (
                                <li key={donation.id}>
                                    {formatCurrency(donation.amount, donation.currency)} by {donation.donorName} - {new Date(donation.date).toLocaleString()}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p>No donations yet.</p>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}

// --- Main App Component ---
export default function FundraisingAppPage() {
    const { campaigns, addCampaign: contextAddCampaign, addDonation: contextAddDonation, getCampaignById } = useCampaignsContext();
    const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
    const [user, setUser] = useState<User>(mockUser); 
    const [loading, setLoading] = useState<boolean>(false);
    const [showCreateCampaign, setShowCreateCampaign] = useState(false);
    
    // Type for newCampaign form state
    interface NewCampaignFormState {
        name: string;
        description: string;
        goalAmount: number;
        endDate?: Date; // Make endDate optional to align with form logic
        // beneficiary: string; // Beneficiary is part of description in ContextCampaign
        currency: string;
        category: string;
    }
    const initialNewCampaignState: NewCampaignFormState = {
        name: '',
        description: '',
        goalAmount: 10000,
        endDate: undefined, 
        // beneficiary: '', // Removed as per ContextCampaign structure
        currency: 'KES',
        category: 'General'
    };
    const [newCampaign, setNewCampaign] = useState<NewCampaignFormState>(initialNewCampaignState);

    // --- Campaign Management ---
    const handleCreateCampaign = async () => {
        if (
            !newCampaign.name ||
            !newCampaign.description ||
            !newCampaign.goalAmount 
            // !newCampaign.beneficiary // Removed validation for beneficiary
        ) {
            alert('Please fill in all required campaign details (Title, Description, Goal).');
            return;
        }
        setLoading(true);
        
        // Aligning with Omit<ContextCampaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'>
        const campaignDataForContext: Omit<ContextCampaign, 'id' | 'currentAmount' | 'donations' | 'impactStories' | 'startDate'> = {
            name: newCampaign.name,
            description: newCampaign.description, // Beneficiary info can be part of description
            goalAmount: newCampaign.goalAmount,
            creatorName: user.name, 
            endDate: newCampaign.endDate ? newCampaign.endDate.toISOString() : undefined,
            currency: newCampaign.currency,
            category: newCampaign.category,
            // coverImage: will be handled by context if needed
        };
        
        try {
          // Simulate backend call
          await new Promise(resolve => setTimeout(resolve, 500));
          contextAddCampaign(campaignDataForContext); // Using contextAddCampaign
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
        
        setSelectedCampaignId(null); // Close form
    };

    const handleCancelContribute = () => {
        setSelectedCampaignId(null);
    };

    const selectedCampaign = selectedCampaignId ? getCampaignById(selectedCampaignId) : null;

    // Define categories for the select dropdown in the create campaign form
    const campaignCategories = [
        "Education", "Health", "Community", "Emergency", "Arts", "Sports", 
        "Wedding", "Funeral", "Graduation", "Get Together", "Birthday", "Family Reunion", "Other"
    ];


    return (
        <div className="container mx-auto p-4">
            <header className="mb-6 flex items-center justify-between">
                <h1 className="text-3xl font-bold flex items-center gap-3 text-primary">
                    <Banknote className='h-8 w-8' />
                    Kipochi Fundraiser
                </h1>
                 <MessageSquare className="h-8 w-8 text-gray-400 hover:text-accent transition-colors cursor-pointer" title="WhatsApp Integration (Conceptual)" />
            </header>

            <Tabs defaultValue="campaigns" className="w-full">
                <TabsList className="mb-4 grid w-full grid-cols-2 md:grid-cols-4">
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
                            Platform Settings
                        </TabsTrigger>
                    )}
                    <TabsTrigger value="reports" className="flex items-center gap-2">
                        <BarChart4 className='h-4 w-4' />
                        Reports
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="campaigns">
                    <div className="mb-6 flex justify-end">
                        <Button onClick={() => setShowCreateCampaign(!showCreateCampaign)} className="flex items-center">
                            <PlusCircle className='mr-2 h-4 w-4' />
                            {showCreateCampaign ? 'Cancel Creation' : 'Create Campaign'}
                        </Button>
                    </div>

                    <AnimatePresence>
                        {showCreateCampaign && (
                            <motion.div
                                initial={{ opacity: 0, y: -20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 20 }}
                                transition={{ duration: 0.3 }}
                            >
                                <Card className="mb-6 shadow-lg">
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
                                        {/* Beneficiary input removed to align with ContextCampaign structure */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <Input
                                                type="number"
                                                placeholder="Goal Amount"
                                                value={newCampaign.goalAmount || ''} // Ensure value is not undefined for input
                                                onChange={(e) => setNewCampaign({ ...newCampaign, goalAmount: Number(e.target.value)})}
                                            />
                                            <Select value={newCampaign.currency} onValueChange={(value) => setNewCampaign({ ...newCampaign, currency: value })}>
                                                <SelectTrigger><SelectValue placeholder="Currency" /></SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="KES">KES</SelectItem>
                                                    <SelectItem value="USD">USD</SelectItem>
                                                    <SelectItem value="UGX">UGX</SelectItem>
                                                    <SelectItem value="TZS">TZS</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <Input
                                                type="date"
                                                placeholder="End Date (Optional)"
                                                value={newCampaign.endDate ? newCampaign.endDate.toISOString().split('T')[0] : ''}
                                                onChange={(e) => setNewCampaign({ ...newCampaign, endDate: e.target.value ? new Date(e.target.value) : undefined })}
                                                min={new Date().toISOString().split('T')[0]}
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
                                        <div className="flex justify-end gap-2 pt-4">
                                            <Button variant="outline" onClick={() => setShowCreateCampaign(false)} disabled={loading}>
                                                Cancel
                                            </Button>
                                            <Button onClick={handleCreateCampaign} disabled={loading}>
                                                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                Create Campaign
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {selectedCampaign ? (
                        <AnimatePresence mode="wait">
                            <motion.div key={selectedCampaign.id} variants={cardVariants} initial="hidden" animate="visible" exit="exit">
                                <CampaignDetails campaign={selectedCampaign} />
                                <ContributionForm
                                    campaign={selectedCampaign}
                                    onContribute={handleContribute}
                                    onCancel={handleCancelContribute}
                                />
                            </motion.div>
                        </AnimatePresence>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            <AnimatePresence>
                                {campaigns.length > 0 ? campaigns.map((campaign) => (
                                    <CampaignCard key={campaign.id} campaign={campaign} onDonate={handleDonate} />
                                )) : <p className="col-span-full text-center text-muted-foreground">No active campaigns. Create one to get started!</p>}
                            </AnimatePresence>
                        </div>
                    )}
                </TabsContent>
                <TabsContent value="users">
                    <Card>
                        <CardHeader>
                            <CardTitle>User Management</CardTitle>
                            <CardDescription>List of users in the Kipochi platform.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {mockUsers.map((u) => (
                                <div key={u.id} className="mb-4 p-4 border rounded-lg shadow-sm hover:shadow-md transition-shadow">
                                    <div className="font-semibold text-primary">{u.name}</div>
                                    <div className="text-sm text-muted-foreground">Phone: {u.phoneNumber}</div>
                                    <div className="text-sm text-muted-foreground">Role: <span className="capitalize font-medium">{u.role}</span></div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="settings">
                    <Card>
                        <CardHeader>
                            <CardTitle>Platform Settings</CardTitle>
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
                    <Card>
                        <CardHeader>
                            <CardTitle>Campaign Reports</CardTitle>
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
                            <Button disabled><BarChart4 className="mr-2 h-4 w-4" /> Generate Sample Report (Coming Soon)</Button>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
};
