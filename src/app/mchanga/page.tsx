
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
import { useToast } from '@/hooks/use-toast';


interface User {
    id: string;
    name: string;
    phoneNumber: string;
    role: 'admin' | 'organizer' | 'donor';
}


const mockUser: User = { // This user can be replaced with actual auth user
    id: 'user-mchanga-admin',
    name: 'Mchanga Admin',
    phoneNumber: '+254700000000',
    role: 'admin',
};

const mockUsers: User[] = [ // Keep for the Users tab demonstration
    mockUser,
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
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const { toast } = useToast();

    const handleContribute = async () => {
        if (amount <= 0) {
            setError('Please enter a valid amount.');
            return;
        }
        setIsSubmitting(true);
        setError(null);
        try {
            // Simulate server action call for donation (already present in addDonation context method)
            // The actual AI receipt generation and adding to context is handled by addDonation via makeDonationAction
            onContribute(campaign.id, amount, paymentMethod); 
            
            toast({
                title: "Processing Donation...",
                description: "Your donation is being processed.",
            });
            // Wait for context to potentially update from server action
            await new Promise((resolve) => setTimeout(resolve, 1500)); 
            
            setAmount(100); 
            toast({
                title: "Donation Successful!",
                description: `Thank you for donating ${formatCurrency(amount, campaign.currency || 'KES')} via ${paymentMethod}.`,
                variant: 'default'
            });

        } catch (err: any) {
            console.error("Contribution error:", err);
            setError(err.message || 'Failed to process payment. Please try again.');
            toast({
                title: "Donation Failed",
                description: err.message || 'Failed to process payment. Please try again.',
                variant: "destructive"
            });
        } finally {
            setIsSubmitting(false);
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
                            disabled={isSubmitting}
                        />
                        <Select onValueChange={setPaymentMethod} value={paymentMethod} disabled={isSubmitting}>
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
                        <Button variant="outline" onClick={onCancel} disabled={isSubmitting}>
                            Cancel
                        </Button>
                        <Button onClick={handleContribute} disabled={isSubmitting} className="flex items-center bg-accent hover:bg-accent/90 text-accent-foreground">
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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
                             {campaign.donations.length > 5 && (
                                <li className="text-muted-foreground">...and {campaign.donations.length - 5} more.</li>
                            )}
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
    const { 
        campaigns: contextCampaigns, 
        addCampaign: contextAddCampaign, 
        addDonation: contextAddDonation, 
        getCampaignById,
        isLoading: isLoadingCampaigns 
    } = useCampaignsContext();
    const { toast } = useToast();

    const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
    const [user, setUser] = useState<User>(mockUser); 
    const [isCreatingCampaign, setIsCreatingCampaign] = useState<boolean>(false);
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
        coverImage?: string;
    }
    const initialNewCampaignState: NewCampaignFormState = {
        name: '',
        description: '',
        goalAmount: 10000,
        endDate: undefined, 
        currency: 'KES',
        category: 'General',
        isGroupOnly: false,
        whatsAppGroupId: '',
        coverImage: '',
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
            toast({title: "Missing Fields", description:'Please fill in all required campaign details (Title, Description, Goal, Category, Currency).', variant: "destructive"});
            return;
        }
        setIsCreatingCampaign(true);
        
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
            coverImage: newCampaign.coverImage || `https://picsum.photos/seed/${newCampaign.name.replace(/\s+/g, '-')}/600/400`,
        };
        
        try {
          // contextAddCampaign now expects the Server Action to handle the actual creation
          // and returns the created campaign. We then add this to the local context state.
          // For this page, we assume createCampaignAction is part of what contextAddCampaign does implicitly
          // via CampaignForm's onSubmit logic (which is not directly used here).
          // So, we call contextAddCampaign which updates the global state.
          // The `createCampaignAction` itself is in `lib/actions.ts`
          
          // The `CampaignForm` component already handles calling `createCampaignAction` and then `addCampaignToContext`.
          // This Mchanga page's create form should ideally reuse that logic or `CampaignForm` component.
          // For now, directly call contextAddCampaign which will add it to local state.
          // A more robust approach would be to have a createCampaign function here that calls the server action,
          // then on success, calls contextAddCampaign with the result from the server action.

          // Simulate server action latency like in CampaignForm
          await new Promise(resolve => setTimeout(resolve, 500)); 
          const createdCampaign = contextAddCampaign(campaignDataForContext); // This adds to context state

          toast({title: "Campaign Created", description: `"${createdCampaign.name}" is now live!`, variant: "default"});
          setNewCampaign(initialNewCampaignState);
          setShowCreateCampaign(false);
        } catch (error: any) {
          console.error("Failed to create campaign:", error);
          toast({title: "Creation Failed", description: error.message || "Could not create campaign. Please try again.", variant: "destructive"});
        } finally {
          setIsCreatingCampaign(false);
        }
    };

    const handleDonate = (campaignId: string) => {
        setSelectedCampaignId(campaignId);
        setShowCreateCampaign(false); // Ensure create form is hidden
    };

    const handleContribute = (campaignId: string, amount: number, paymentMethod: string) => {
        // contextAddDonation will call makeDonationAction which generates AI receipt
        const targetCampaign = contextCampaigns.find(c=>c.id === campaignId);
        if (!targetCampaign) {
            toast({title: "Error", description: "Campaign not found for donation.", variant: "destructive"});
            return;
        }

        // The receipt image is generated by makeDonationAction, called within contextAddDonation
        // We pass a placeholder here, but it's not actually used if makeDonationAction works correctly
        const placeholderReceipt = `https://picsum.photos/seed/receipt${Date.now()}/300/450`;

        contextAddDonation(campaignId, { 
            donorName: user.name, 
            amount, 
            currency: targetCampaign.currency || 'KES' 
        }, placeholderReceipt); // The third param (receiptImage) in contextAddDonation is for fallback if AI fails
        
        setSelectedCampaignId(null); 
    };

    const handleCancelContribute = () => {
        setSelectedCampaignId(null);
    };
    
    const selectedCampaignObject = selectedCampaignId ? getCampaignById(selectedCampaignId) : null;


    if (isLoadingCampaigns) {
        return (
            <div className="container mx-auto p-4 md:p-6 flex flex-col items-center justify-center min-h-screen">
                <Loader2 className="h-16 w-16 text-primary animate-spin mb-4" />
                <p className="text-xl text-muted-foreground">Loading Kipochi Fundraiser...</p>
            </div>
        );
    }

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
                    {user.role === 'admin' && ( // Only show if admin
                        <>
                        <TabsTrigger value="users" className="flex items-center gap-2">
                            <Users className='h-4 w-4' />
                            Users
                        </TabsTrigger>
                        <TabsTrigger value="settings" className="flex items-center gap-2">
                            <Settings className='h-4 w-4' />
                            Settings
                        </TabsTrigger>
                        </>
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
                            {showCreateCampaign ? 'Cancel Creation' : 'New Campaign'}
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
                                            disabled={isCreatingCampaign}
                                        />
                                        <Textarea
                                            placeholder="Campaign Description (Tell the story, why it's important, include beneficiary details)"
                                            value={newCampaign.description}
                                            onChange={(e) => setNewCampaign({ ...newCampaign, description: e.target.value })}
                                            rows={4}
                                            disabled={isCreatingCampaign}
                                        />
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <Input
                                                type="number"
                                                placeholder="Goal Amount"
                                                value={newCampaign.goalAmount || ''} 
                                                onChange={(e) => setNewCampaign({ ...newCampaign, goalAmount: Number(e.target.value)))}
                                                disabled={isCreatingCampaign}
                                            />
                                            <Select value={newCampaign.currency} onValueChange={(value) => setNewCampaign({ ...newCampaign, currency: value })} disabled={isCreatingCampaign}>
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
                                                disabled={isCreatingCampaign}
                                            />
                                            <Select value={newCampaign.category} onValueChange={(value) => setNewCampaign({ ...newCampaign, category: value })} disabled={isCreatingCampaign}>
                                                <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
                                                <SelectContent>
                                                    {campaignCategories.map(cat => (
                                                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <Input
                                            placeholder="Cover Image URL (Optional)"
                                            value={newCampaign.coverImage || ''}
                                            onChange={(e) => setNewCampaign({ ...newCampaign, coverImage: e.target.value })}
                                            disabled={isCreatingCampaign}
                                        />

                                        <div className="flex items-center space-x-2 pt-2">
                                            <Checkbox 
                                                id="isGroupOnlyMchanga" 
                                                checked={newCampaign.isGroupOnly}
                                                onCheckedChange={(checked) => setNewCampaign({...newCampaign, isGroupOnly: !!checked})}
                                                disabled={isCreatingCampaign}
                                            />
                                            <Label htmlFor="isGroupOnlyMchanga" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                                This is a WhatsApp Group-Only Campaign
                                            </Label>
                                        </div>

                                        {newCampaign.isGroupOnly && (
                                            <Input
                                                placeholder="WhatsApp Group ID (Optional)"
                                                value={newCampaign.whatsAppGroupId || ''}
                                                onChange={(e) => setNewCampaign({ ...newCampaign, whatsAppGroupId: e.target.value })}
                                                className="mt-2"
                                                disabled={isCreatingCampaign}
                                            />
                                        )}


                                        <div className="flex justify-end gap-2 pt-4">
                                            <Button variant="outline" onClick={() => setShowCreateCampaign(false)} disabled={isCreatingCampaign}>
                                                Cancel
                                            </Button>
                                            <Button onClick={handleCreateCampaign} disabled={isCreatingCampaign} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                                                {isCreatingCampaign && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                Create Campaign
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            </motion.div>
                        )}

                        {selectedCampaignObject && !showCreateCampaign && (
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
                                {contextCampaigns.length > 0 ? contextCampaigns.map((campaign) => (
                                    <CampaignCard key={campaign.id} campaign={campaign} onDonate={handleDonate} />
                                )) : <p className="col-span-full text-center text-muted-foreground py-8">No active campaigns. Create one to get started!</p>}
                            </div>
                        )}
                    </AnimatePresence>
                </TabsContent>
                 {user.role === 'admin' && (
                    <>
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
                    </>
                 )}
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
