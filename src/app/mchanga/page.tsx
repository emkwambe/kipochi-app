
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
    Banknote,
    Link as LinkIcon, 
    ShieldCheck, 
    ShieldAlert, 
    CheckCircle2, 
    MinusCircle,
    RefreshCw,
    AlertTriangle as AlertTriangleIcon,
    FileText,
    Shuffle,
    PlayCircle,
    Clock,
    PauseCircle,
    Edit3,
    LogIn,
    LogOut,
    DollarSign,
    BellRing,
    Percent,
    TrendingUp as TrendingUpIcon,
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
import type { Campaign as ContextCampaign, Donation as ContextDonation, ReconciliationReport, ReconciliationStatus, CampaignStatus, UserProfile, Role as UserRole, FxSettings, FxRate } from '@/lib/types';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import Link from 'next/link';
import { CampaignAnalyticsDashboard } from '@/components/analytics/CampaignAnalyticsDashboard';
import { runReconciliationAction, createCampaignAction, loginUserAction, logoutUserAction, registerUserAction, updateUserRoleAction, getFxSettingsAction, updateFxSettingsAction, getAllUsersAction } from '@/lib/actions';
import { format, subMonths, startOfDay, endOfDay, isPast, isFuture, parseISO, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
// Removed AppLayout import
import { PageHeader } from '@/components/layout/PageHeader'; 
import { useRouter } from 'next/navigation'; 
import { getExchangeRates } from '@/services/fxService'; // Import getExchangeRates

const paymentGatewaysForRecon = ["M-Pesa", "Airtel Money", "Card", "PayPal", "WorldRemit", "NALA", "Sendwave"];

const paymentMethods = [
    { value: 'M-Pesa', label: 'M-Pesa' },
    { value: 'Airtel Money', label: 'Airtel Money' },
    { value: 'WorldRemit', label: 'WorldRemit' },
    { value: 'NALA', label: 'NALA' },
    { value: 'Sendwave', label: 'Sendwave' },
    { value: 'Card', label: 'Credit/Debit Card' },
    { value: 'PayPal', label: 'PayPal' },
];

const logAuditFrontend = (
    actorId: string | null,
    actorRole: UserRole,
    action: string,
    status: 'SUCCESS' | 'FAILURE' | 'VIEWED' | 'ATTEMPTED',
    entityType?: string,
    entityId?: string,
    details?: object
  ) => {
    const logEntry = {
      timestamp: new Date().toISOString(),
      actorId: actorId || 'anonymous_or_system_frontend',
      actorRole,
      action,
      status,
      entityType,
      entityId,
      details,
      clientComponent: 'MchangaPage',
    };
    console.info(`[AUDIT_TRAIL_FRONTEND] ${JSON.stringify(logEntry)}`);
};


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

const getReconciliationIcon = (status?: ReconciliationStatus) => {
    switch (status) {
        case 'reconciled': return <CheckCircle2 className="h-3 w-3 text-green-500" title="Reconciled" />;
        case 'discrepancy': return <AlertTriangleIcon className="h-3 w-3 text-orange-500" title="Discrepancy Found" />;
        case 'manual_review_needed': return <FileText className="h-3 w-3 text-blue-500" title="Manual Review Needed" />;
        case 'pending_gateway': return <Loader2 className="h-3 w-3 text-yellow-500 animate-spin" title="Pending Gateway Confirmation" />;
        case 'pending_internal': return <Loader2 className="h-3 w-3 text-purple-500 animate-spin" title="Pending Internal Update" />;
        case 'unreconciled':
        default:
             return <MinusCircle className="h-3 w-3 text-gray-400" title="Unreconciled" />;
    }
}

const getCampaignStatusBadgeVariant = (status?: CampaignStatus) => {
  switch (status) {
    case 'active': return 'default';
    case 'upcoming': return 'secondary';
    case 'ended': return 'outline';
    case 'paused': return 'destructive';
    case 'draft': return 'outline';
    default: return 'secondary';
  }
};

const getCampaignStatusIcon = (status?: CampaignStatus) => {
    switch (status) {
        case 'active': return <PlayCircle className="mr-1 h-3 w-3" />;
        case 'upcoming': return <Clock className="mr-1 h-3 w-3" />;
        case 'ended': return <CheckCircle2 className="mr-1 h-3 w-3" />;
        case 'paused': return <PauseCircle className="mr-1 h-3 w-3" />;
        case 'draft': return <Edit3 className="mr-1 h-3 w-3" />;
        default: return null;
    }
};


const MchangaCampaignCardComponent = ({ campaign, onDonate, currentUser }: { campaign: ContextCampaign; onDonate: (campaignId: string) => void, currentUser: UserProfile | null }) => {
    const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
    
    const daysLeft = campaign.endDate && campaign.status !== 'ended'
        ? Math.ceil((new Date(campaign.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;

    return (
        <motion.div variants={cardVariants} initial="hidden" animate="visible" exit="exit">
            <Card className="mb-4 hover:shadow-lg transition-shadow">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <CardTitle className="flex items-center gap-2">
                            <Coins className="w-5 h-5 text-primary" />
                            {campaign.name}
                        </CardTitle>
                        {campaign.status && (
                            <Badge variant={getCampaignStatusBadgeVariant(campaign.status)} className="capitalize text-xs flex items-center">
                                {getCampaignStatusIcon(campaign.status)}
                                {campaign.status}
                            </Badge>
                        )}
                    </div>
                    <CardDescription className="line-clamp-3">{campaign.description}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="mb-4">
                        <div className="font-semibold text-sm">Raised (Net): {formatCurrency(campaign.currentAmount, campaign.currency)} / {formatCurrency(campaign.goalAmount, campaign.currency)}</div>
                        <Progress value={progress} className="h-2.5 [&>div]:bg-secondary" />
                        {campaign.status === 'active' && daysLeft !== null && daysLeft > 0 && (
                             <p className="text-xs text-muted-foreground mt-1">{daysLeft} days left</p>
                        )}
                         {campaign.status === 'ended' && (
                            <p className="text-xs text-muted-foreground mt-1">Campaign Ended</p>
                         )}
                         {campaign.status === 'upcoming' && (
                            <p className="text-xs text-muted-foreground mt-1">Starts: {new Date(campaign.startDate).toLocaleDateString()}</p>
                         )}
                    </div>
                    <Button 
                        onClick={() => {
                            logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CLICK_DONATE_BUTTON_CAMPAIGN_CARD', 'ATTEMPTED', 'campaign', campaign.id);
                            onDonate(campaign.id);
                        }} 
                        className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                        disabled={campaign.status === 'ended' || campaign.status === 'upcoming' || campaign.status === 'paused' || campaign.status === 'draft'}
                    >
                        <Coins className="mr-2 h-4 w-4" /> 
                        {campaign.status === 'ended' ? 'Campaign Ended' : campaign.status === 'upcoming' ? 'Donate (Upcoming)' : 'Donate'}
                    </Button>
                </CardContent>
            </Card>
        </motion.div>
    );
};
const MchangaCampaignCard = React.memo(MchangaCampaignCardComponent);


const MchangaContributionFormComponent = ({ campaign, onContribute, onCancel, currentUser }: { campaign: ContextCampaign, onContribute: (campaignId: string, amount: number, paymentMethod: string) => void, onCancel: () => void, currentUser: UserProfile | null }) => {
    const [amount, setAmount] = useState<number>(100); 
    const [paymentMethodState, setPaymentMethodState] = useState<string>('M-Pesa');
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const { toast } = useToast();

    const handleContributeInternal = useCallback(async () => {
        logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'SUBMIT_CONTRIBUTION_FORM', 'ATTEMPTED', 'donation', campaign.id, { amount, paymentMethod: paymentMethodState });
        if (amount <= 0) {
            setError('Please enter a valid amount.');
            logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'SUBMIT_CONTRIBUTION_FORM', 'FAILURE', 'donation', campaign.id, { reason: 'Invalid amount' });
            return;
        }
        setIsSubmitting(true);
        setError(null);
        try {
            onContribute(campaign.id, amount, paymentMethodState); 
            
            toast({
                title: "Processing Donation...",
                description: "Your donation is being processed.",
            });
            await new Promise((resolve) => setTimeout(resolve, 1500)); 
            
            setAmount(100); 
            toast({
                title: "Donation Successful!",
                description: `Thank you for donating ${formatCurrency(amount, campaign.currency || 'KES')} via ${paymentMethodState}.`,
                variant: 'default'
            });
            logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'SUBMIT_CONTRIBUTION_FORM', 'SUCCESS', 'donation', campaign.id, { amount, paymentMethod: paymentMethodState });

        } catch (err: any) {
            console.error("Contribution error:", err);
            setError(err.message || 'Failed to process payment. Please try again.');
            toast({
                title: "Donation Failed",
                description: err.message || 'Failed to process payment. Please try again.',
                variant: "destructive"
            });
            logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'SUBMIT_CONTRIBUTION_FORM', 'FAILURE', 'donation', campaign.id, { reason: 'Processing error', error: err.message });
        } finally {
            setIsSubmitting(false);
        }
    }, [campaign.id, campaign.currency, amount, paymentMethodState, onContribute, toast, currentUser]);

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
                        <Select onValueChange={setPaymentMethodState} value={paymentMethodState} disabled={isSubmitting}>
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
                     <Alert variant="default" className="mb-4 text-xs">
                        <ShieldAlert className="h-4 w-4" />
                        <AlertTitle className="text-xs">Data Privacy</AlertTitle>
                        <AlertDescription>
                          Your personal information will be used to process this donation and for communication related to this campaign. We respect your privacy.
                        </AlertDescription>
                    </Alert>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={onCancel} disabled={isSubmitting}>
                            Cancel
                        </Button>
                        <Button onClick={handleContributeInternal} disabled={isSubmitting} className="flex items-center bg-accent hover:bg-accent/90 text-accent-foreground">
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Contribute
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
};
const MchangaContributionForm = React.memo(MchangaContributionFormComponent);

const getDonationStatusIcon = (status?: ContextDonation['status']) => {
    switch (status) {
      case 'succeeded':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'pending':
        return <Loader2 className="h-4 w-4 text-yellow-500 animate-spin" />;
      case 'failed':
        return <MinusCircle className="h-4 w-4 text-red-500" />;
      case 'refunded':
        return <RefreshCw className="h-4 w-4 text-blue-500" />;
      case 'disputed':
        return <AlertTriangleIcon className="h-4 w-4 text-orange-500" />;
      default:
        return null;
    }
  };

const MchangaCampaignDetailsComponent = ({ campaign, currentUser }: { campaign: ContextCampaign, currentUser: UserProfile | null }) => {
    const progress = campaign.goalAmount > 0 ? (campaign.currentAmount / campaign.goalAmount) * 100 : 0;
    const daysLeft = campaign.endDate && campaign.status !== 'ended'
        ? Math.ceil((new Date(campaign.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;
    
    useEffect(() => {
        logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'VIEW_CAMPAIGN_DETAILS', 'VIEWED', 'campaign', campaign.id);
    }, [campaign.id, currentUser]);


    return (
        <Card className="mb-4 shadow-lg">
            <CardHeader>
                <div className="flex justify-between items-start">
                    <CardTitle className="flex items-center gap-2 text-primary">
                        <Coins className="w-6 h-6 text-secondary" />
                        {campaign.name}
                    </CardTitle>
                    {campaign.status && (
                        <Badge variant={getCampaignStatusBadgeVariant(campaign.status)} className="capitalize text-sm flex items-center">
                            {getCampaignStatusIcon(campaign.status)}
                            {campaign.status}
                        </Badge>
                    )}
                </div>
                <CardDescription>{campaign.description}</CardDescription>
                 {campaign.isGroupOnly && (
                    <div className="mt-3 space-y-2">
                        {campaign.whatsAppGroupId && (
                            <p className="text-sm text-muted-foreground">
                                Linked WhatsApp Group ID: <span className="font-medium">{campaign.whatsAppGroupId}</span>
                            </p>
                        )}
                        {campaign.whatsAppGroupInviteLink && (
                           <Button variant="outline" size="sm" asChild>
                             <Link href={campaign.whatsAppGroupInviteLink} target="_blank" rel="noopener noreferrer">
                                <LinkIcon className="mr-2 h-4 w-4" />
                                Join WhatsApp Group
                             </Link>
                           </Button>
                        )}
                         <Alert variant="default" className="mt-2 text-xs">
                            <ShieldCheck className="h-4 w-4" />
                            <AlertTitle className="text-xs">Group Admin Note</AlertTitle>
                            <AlertDescription>
                              Group admin controls are managed within WhatsApp.
                            </AlertDescription>
                        </Alert>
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
                    <div className="font-semibold text-sm">Progress (Net): {formatCurrency(campaign.currentAmount, campaign.currency)} / {formatCurrency(campaign.goalAmount, campaign.currency)}</div>
                     <Progress value={progress} className="h-3 [&>div]:bg-secondary" />
                     {campaign.status === 'active' && daysLeft !== null && daysLeft > 0 && (
                         <p className="text-xs text-muted-foreground mt-1">{daysLeft} days left</p>
                    )}
                     {campaign.status === 'ended' && (
                        <p className="text-xs text-muted-foreground mt-1">Campaign Ended</p>
                     )}
                     {campaign.status === 'upcoming' && (
                        <p className="text-xs text-muted-foreground mt-1">Starts: {new Date(campaign.startDate).toLocaleDateString()}</p>
                     )}
                </div>
                <div>
                    <div className="font-semibold text-muted-foreground">Recent Donations ({campaign.donations.length}):</div>
                    {campaign.donations && campaign.donations.length > 0 ? (
                        <ul className="list-disc list-inside text-sm text-foreground max-h-40 overflow-y-auto">
                            {campaign.donations.slice(0, 10).map((donation: ContextDonation) => ( 
                                <li key={donation.id} className="flex items-center gap-1.5 py-0.5">
                                    {getDonationStatusIcon(donation.status)}
                                    {getReconciliationIcon(donation.reconciliationStatus)}
                                    <span className="ml-1">
                                        {formatCurrency(donation.amount, donation.currency)} by {donation.donorName} - {new Date(donation.date).toLocaleDateString()}
                                        {donation.fees ? ` (Fees: ${formatCurrency(donation.fees, donation.currency)})` : ''}
                                        {donation.netAmount ? ` (Net: ${formatCurrency(donation.netAmount, donation.currency)})` : ''}
                                        {donation.gatewayTimestamp && ` (GW: ${new Date(donation.gatewayTimestamp).toLocaleDateString()})`}
                                    </span>
                                </li>
                            ))}
                             {campaign.donations.length > 10 && (
                                <li className="text-muted-foreground">...and {campaign.donations.length - 10} more.</li>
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
const MchangaCampaignDetails = React.memo(MchangaCampaignDetailsComponent);

const accountTypes: UserProfile['accountType'][] = ['individual', 'corporate', 'nonprofit', 'church', 'mosque', 'orphanage'];

interface MchangaPageProps {
  currentUser?: UserProfile | null; 
}

export default function FundraisingAppPage({ currentUser: initialUser }: MchangaPageProps) {
    const { 
        campaigns: contextCampaigns, 
        addCampaign: contextAddCampaign, 
        addDonation: contextAddDonation, 
        getCampaignById,
        updateDonationReconciliationStatus,
        isLoading: isLoadingCampaigns 
    } = useCampaignsContext();
    const { toast } = useToast();
    const router = useRouter();

    const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
    
    const [currentUser, setCurrentUser] = useState<UserProfile | null | undefined>(initialUser); 
    const [authLoading, setAuthLoading] = useState<boolean>(initialUser === undefined); 
    const [loginEmail, setLoginEmail] = useState<string>('');
    const [loginPassword, setLoginPassword] = useState<string>('');
    const [registerName, setRegisterName] = useState<string>('');
    const [registerEmail, setRegisterEmail] = useState<string>('');
    const [registerAccountType, setRegisterAccountType] = useState<UserProfile['accountType']>('individual');
    const [registerPassword, setRegisterPassword] = useState<string>('');
    const [showAuthForms, setShowAuthForms] = useState<boolean>(!initialUser);

    const [isCreatingCampaign, setIsCreatingCampaign] = useState<boolean>(false);
    const [showCreateCampaign, setShowCreateCampaign] = useState(false);
    const [reconciliationLoading, setReconciliationLoading] = useState(false);
    const [lastReconReport, setLastReconReport] = useState<ReconciliationReport | null>(null);
    const [reconCampaignId, setReconCampaignId] = useState<string>("");
    const [reconGateway, setReconGateway] = useState<string>(paymentGatewaysForRecon[0]);
    const [reconStartDate, setReconStartDate] = useState<string>(format(subMonths(new Date(), 1), 'yyyy-MM-dd'));
    const [reconEndDate, setReconEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    
    const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
    const [userToEditRole, setUserToEditRole] = useState<UserProfile | null>(null);
    const [newRoleForUser, setNewRoleForUser] = useState<UserRole>('donor');

    const [defaultCurrency, setDefaultCurrency] = useState('KES');
    const [domesticFeeRate, setDomesticFeeRate] = useState(1.5);
    const [internationalFeeRate, setInternationalFeeRate] = useState(3.0);
    const [adminEmailForNotifications, setAdminEmailForNotifications] = useState('admin-alerts@kipochi.app');

    const [fxSettings, setFxSettings] = useState<FxSettings | null>(null);
    const [fxRates, setFxRates] = useState<FxRate[]>([]);
    const [isLoadingFxRates, setIsLoadingFxRates] = useState(false);
    const [fxLoading, setFxLoading] = useState<boolean>(false);
    const [updatedGlobalBuffer, setUpdatedGlobalBuffer] = useState<number>(0);


    interface NewCampaignFormState {
        name: string;
        description: string;
        goalAmount: number;
        startDate?: Date; 
        endDate?: Date; 
        currency: string;
        category: string;
        isGroupOnly: boolean;
        whatsAppGroupId?: string;
        whatsAppGroupInviteLink?: string; 
        coverImage?: string;
        allowsRecurringDonations: boolean;
        fxBufferPercentage?: number;
    }
    const initialNewCampaignState: NewCampaignFormState = {
        name: '',
        description: '',
        goalAmount: 10000,
        startDate: new Date(), 
        endDate: undefined, 
        currency: 'KES',
        category: 'General',
        isGroupOnly: false,
        whatsAppGroupId: '',
        whatsAppGroupInviteLink: '', 
        coverImage: '',
        allowsRecurringDonations: true,
        fxBufferPercentage: undefined,
    };
    const [newCampaign, setNewCampaign] = useState<NewCampaignFormState>(initialNewCampaignState);
    const watchNewCampaignStartDate = newCampaign.startDate;


    const campaignCategories = [
        "Education", "Health", "Community", "Emergency", "Arts", "Sports", 
        "Wedding", "Funeral", "Graduation", "Get Together", "Birthday", "Family Reunion", "Other"
    ];
    const currencies = ["KES", "USD", "UGX", "TZS", "RWF", "EUR", "GBP"];

    useEffect(() => {
        if (initialUser === undefined) { 
          async function fetchUserOnClient() {
            setAuthLoading(true);
            try {
              // Attempt to get user details, if no active session, getCurrentUser will return null
              const userResult = await loginUserAction({ email: '', password: ''}); // This action should ideally just get current session
              setCurrentUser(userResult.user || null); 
            } catch (error) {
              console.error("Error fetching current user for Mchanga page:", error);
              setCurrentUser(null);
            } finally {
              setAuthLoading(false);
            }
          }
          fetchUserOnClient();
        } else {
          setCurrentUser(initialUser);
          setAuthLoading(false);
          setShowAuthForms(!initialUser);
        }
    }, [initialUser]);


    useEffect(() => {
        logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'VIEW_MCHANGA_PAGE', 'VIEWED');
        if (currentUser) {
            setShowAuthForms(false); 
             if (currentUser.role === 'admin') {
                getAllUsersAction().then(setAllUsers).catch(err => {
                    toast({ title: "Error fetching users", description: err.message, variant: "destructive" });
                });
            }
        }
    }, [currentUser, toast]);

    const fetchAndSetFxRates = useCallback(async () => {
        if (currentUser?.role === 'admin') {
            setIsLoadingFxRates(true);
            try {
                const rates = await getExchangeRates();
                setFxRates(rates);
            } catch (error: any) {
                toast({ title: "Error Fetching FX Rates", description: error.message, variant: "destructive" });
            } finally {
                setIsLoadingFxRates(false);
            }
        }
    }, [currentUser, toast]);

    const fetchAndSetFxSettings = useCallback(async () => {
        if (currentUser?.role === 'admin') {
            setFxLoading(true);
            try {
                const settings = await getFxSettingsAction();
                setFxSettings(settings);
                setUpdatedGlobalBuffer(settings.globalBufferPercentage); // Assuming percentage 0-100
                setFxRates(settings.rates); // Also set rates from settings for initial load
            } catch (err: any) {
                toast({ title: "Error fetching FX settings", description: err.message, variant: "destructive" });
            } finally {
                setFxLoading(false);
            }
        }
    }, [currentUser, toast]);

    useEffect(() => {
      if (currentUser?.role === 'admin') {
        fetchAndSetFxSettings(); // Fetch both settings and initial rates
      }
    }, [currentUser, fetchAndSetFxSettings]);


    const handleLogin = async () => {
        setAuthLoading(true);
        logAuditFrontend(null, 'anonymous', 'LOGIN_ATTEMPT', 'ATTEMPTED', undefined, undefined, { email: loginEmail });
        const result = await loginUserAction({ email: loginEmail, password: loginPassword });
        if (result.success && result.user) {
            setCurrentUser(result.user);
            setShowAuthForms(false);
            toast({ title: "Login Successful", description: `Welcome back, ${result.user.name}!` });
            logAuditFrontend(result.user.id, result.user.role, 'LOGIN', 'SUCCESS');
        } else {
            toast({ title: "Login Failed", description: result.error || "Invalid credentials.", variant: "destructive" });
            logAuditFrontend(null, 'anonymous', 'LOGIN', 'FAILURE', undefined, undefined, { email: loginEmail, error: result.error });
        }
        setAuthLoading(false);
    };

    const handleRegister = async () => {
        setAuthLoading(true);
        logAuditFrontend(null, 'anonymous', 'REGISTER_ATTEMPT', 'ATTEMPTED', undefined, undefined, { name: registerName, email: registerEmail, accountType: registerAccountType });
        const result = await registerUserAction({ name: registerName, email: registerEmail, password: registerPassword, accountType: registerAccountType });
        if (result.success && result.user) {
            setCurrentUser(result.user);
            setShowAuthForms(false);
            toast({ title: "Registration Successful", description: `Welcome, ${result.user.name}! You are now logged in.` });
            logAuditFrontend(result.user.id, result.user.role, 'REGISTER', 'SUCCESS');
        } else {
            toast({ title: "Registration Failed", description: result.error || "Could not register user.", variant: "destructive" });
            logAuditFrontend(null, 'anonymous', 'REGISTER', 'FAILURE', undefined, undefined, { name: registerName, email: registerEmail, accountType: registerAccountType, error: result.error });
        }
        setAuthLoading(false);
    };

    const handleLogout = async () => {
        if (!currentUser) return;
        logAuditFrontend(currentUser.id, currentUser.role, 'LOGOUT_ATTEMPT', 'ATTEMPTED');
        await logoutUserAction();
        setCurrentUser(null);
        setShowAuthForms(true); // Show auth forms after logout
        setSelectedCampaignId(null); // Reset selected campaign
        setShowCreateCampaign(false); // Hide create campaign form
        setLastReconReport(null); // Clear recon report
        toast({ title: "Logged Out", description: "You have been successfully logged out." });
        logAuditFrontend(currentUser.id, currentUser.role, 'LOGOUT', 'SUCCESS');
    };


    const handleCreateCampaign = useCallback(async () => {
        if (!currentUser) {
            toast({title: "Not Logged In", description: "Please log in to create a campaign.", variant: "destructive"});
            return;
        }
        logAuditFrontend(currentUser.id, currentUser.role, 'ATTEMPT_CREATE_CAMPAIGN_FORM_SUBMIT', 'ATTEMPTED', 'campaign_form', undefined, { campaignName: newCampaign.name });
         if (
            !newCampaign.name ||
            !newCampaign.description ||
            newCampaign.goalAmount <= 0 ||
            !newCampaign.category ||
            !newCampaign.currency
        ) {
            toast({title: "Missing Fields", description:'Please fill in all required campaign details (Title, Description, Goal, Category, Currency).', variant: "destructive"});
            logAuditFrontend(currentUser.id, currentUser.role, 'CREATE_CAMPAIGN_FORM_SUBMIT', 'FAILURE', 'campaign_form', undefined, { reason: 'Missing fields' });
            return;
        }
        if (newCampaign.isGroupOnly && newCampaign.whatsAppGroupInviteLink && !/^https:\/\/chat\.whatsapp\.com\//.test(newCampaign.whatsAppGroupInviteLink)) {
            toast({title: "Invalid Link", description: "Please provide a valid WhatsApp group invite link (e.g., https://chat.whatsapp.com/...).", variant: "destructive"});
            logAuditFrontend(currentUser.id, currentUser.role, 'CREATE_CAMPAIGN_FORM_SUBMIT', 'FAILURE', 'campaign_form', undefined, { reason: 'Invalid WhatsApp link' });
            return;
        }
        if (newCampaign.startDate && newCampaign.endDate && newCampaign.endDate <= newCampaign.startDate) {
             toast({title: "Invalid Dates", description: "End date must be after the start date.", variant: "destructive"});
             logAuditFrontend(currentUser.id, currentUser.role, 'CREATE_CAMPAIGN_FORM_SUBMIT', 'FAILURE', 'campaign_form', undefined, { reason: 'Invalid dates' });
             return;
        }

        setIsCreatingCampaign(true);
        
        const campaignDataForAction = {
            name: newCampaign.name,
            description: newCampaign.description,
            goalAmount: newCampaign.goalAmount,
            currency: newCampaign.currency,
            category: newCampaign.category,
            startDate: newCampaign.startDate ? newCampaign.startDate.toISOString() : undefined,
            endDate: newCampaign.endDate ? newCampaign.endDate.toISOString() : undefined,
            coverImage: newCampaign.coverImage || `https://picsum.photos/seed/${newCampaign.name.replace(/\s+/g, '-')}/600/400`,
            isGroupOnly: newCampaign.isGroupOnly,
            whatsAppGroupId: newCampaign.isGroupOnly ? newCampaign.whatsAppGroupId : undefined,
            whatsAppGroupInviteLink: newCampaign.isGroupOnly ? newCampaign.whatsAppGroupInviteLink : undefined,
            allowsRecurringDonations: newCampaign.allowsRecurringDonations,
            fxBufferPercentage: newCampaign.fxBufferPercentage, // Pass as percentage
        };
        
        try {
          const createdCampaignResult = await createCampaignAction(campaignDataForAction);
          contextAddCampaign(createdCampaignResult); 

          logAuditFrontend(currentUser.id, currentUser.role, 'CREATE_CAMPAIGN_FORM_SUBMIT', 'SUCCESS', 'campaign', createdCampaignResult.id, { campaignName: createdCampaignResult.name });

          toast({title: "Campaign Created", description: `"${createdCampaignResult.name}" is now live! (Status: ${createdCampaignResult.status})`, variant: "default"});
          setNewCampaign(initialNewCampaignState);
          setShowCreateCampaign(false);
        } catch (error: any) {
          console.error("Failed to create campaign:", error);
          toast({title: "Creation Failed", description: error.message || "Could not create campaign. Please try again.", variant: "destructive"});
          logAuditFrontend(currentUser.id, currentUser.role, 'CREATE_CAMPAIGN_FORM_SUBMIT', 'FAILURE', 'campaign_form', undefined, { reason: 'Server/Context error', error: error.message });
        } finally {
          setIsCreatingCampaign(false);
        }
    }, [newCampaign, currentUser, contextAddCampaign, toast, initialNewCampaignState]);

    const handleDonate = useCallback((campaignId: string) => {
        logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'SELECT_CAMPAIGN_FOR_DONATION', 'VIEWED', 'campaign', campaignId);
        setSelectedCampaignId(campaignId);
        setShowCreateCampaign(false); 
    }, [currentUser]);

    const handleContribute = useCallback((campaignId: string, amount: number, paymentMethod: string) => {
        logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CONFIRM_DONATION', 'ATTEMPTED', 'donation', campaignId, { amount, paymentMethod });
        const targetCampaign = contextCampaigns.find(c=>c.id === campaignId);
        if (!targetCampaign) {
            toast({title: "Error", description: "Campaign not found for donation.", variant: "destructive"});
            logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CONFIRM_DONATION', 'FAILURE', 'donation', campaignId, { reason: 'Campaign not found' });
            return;
        }

        const simulatedFees = Math.round(amount * 0.025); 
        const simulatedNetAmount = amount - simulatedFees;

        const newDonation = contextAddDonation(campaignId, { 
            donorName: currentUser?.name || "Anonymous Donor",
            amount, 
            fees: simulatedFees,
            netAmount: simulatedNetAmount,
            status: 'succeeded', 
            reconciliationStatus: 'unreconciled', 
            currency: targetCampaign.currency || 'KES',
            transactionId: `SIM_TX_${Date.now()}`, 
            paymentMethod: paymentMethod, 
            date: new Date().toISOString(), 
            donorId: currentUser?.id,
        } as ContextDonation);  
        
        if (newDonation) {
            logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CONFIRM_DONATION', 'SUCCESS', 'donation', campaignId, { donationId: newDonation.id, amount, paymentMethod });
        } else {
            logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CONFIRM_DONATION', 'FAILURE', 'donation', campaignId, { reason: 'Context addDonation failed' });
        }
        setSelectedCampaignId(null); 
    }, [contextCampaigns, contextAddDonation, currentUser, toast]);
    

    const handleCancelContribute = useCallback(() => {
        logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CANCEL_CONTRIBUTION_FORM', 'ATTEMPTED', 'donation_form', selectedCampaignId || undefined);
        setSelectedCampaignId(null);
    }, [currentUser, selectedCampaignId]);
    
    const selectedCampaignObject = selectedCampaignId ? getCampaignById(selectedCampaignId) : null;

    const handleRunReconciliation = async () => {
        if (!currentUser || currentUser.role !== 'admin') {
            toast({ title: "Unauthorized", description: "Only admins can run reconciliation.", variant: "destructive" });
            return;
        }
        logAuditFrontend(currentUser.id, currentUser.role, 'RUN_RECONCILIATION_CLICK', 'ATTEMPTED', 'reconciliation', reconCampaignId, { gateway: reconGateway, startDate: reconStartDate, endDate: reconEndDate });
        if (!reconCampaignId || !reconGateway || !reconStartDate || !reconEndDate) {
            toast({ title: "Missing Info", description: "Please select a campaign, gateway, and date range for reconciliation.", variant: "destructive" });
            logAuditFrontend(currentUser.id, currentUser.role, 'RUN_RECONCILIATION_CLICK', 'FAILURE', 'reconciliation', reconCampaignId, { reason: 'Missing input' });
            return;
        }
        setReconciliationLoading(true);
        setLastReconReport(null);
        try {
            const result = await runReconciliationAction({
                campaignId: reconCampaignId,
                gatewayName: reconGateway,
                startDate: startOfDay(new Date(reconStartDate)).toISOString(),
                endDate: endOfDay(new Date(reconEndDate)).toISOString(),
                allCampaignsForSim: contextCampaigns 
            });
            setLastReconReport(result.report);

            result.updatedDonationStatuses.forEach(update => {
                updateDonationReconciliationStatus(reconCampaignId, update.donationId, update.newStatus, update.gatewayTimestamp);
            });

            toast({ title: "Reconciliation Complete", description: `Report generated for ${reconGateway}. Matched: ${result.report.matchedTransactions.length}, Discrepancies: ${result.report.discrepancies.length}.`, duration: 7000 });
            logAuditFrontend(currentUser.id, currentUser.role, 'RUN_RECONCILIATION_ACTION', 'SUCCESS', 'reconciliation', reconCampaignId, { gateway: reconGateway, reportSummary: result.report.summary });
        } catch (error: any) {
            console.error("Reconciliation Error:", error);
            toast({ title: "Reconciliation Failed", description: error.message || "An error occurred during reconciliation.", variant: "destructive" });
            logAuditFrontend(currentUser.id, currentUser.role, 'RUN_RECONCILIATION_ACTION', 'FAILURE', 'reconciliation', reconCampaignId, { reason: 'Action error', error: error.message });
        } finally {
            setReconciliationLoading(false);
        }
    };

    const handleUpdateUserRole = async () => {
        if (!currentUser || currentUser.role !== 'admin' || !userToEditRole) {
            toast({title: "Unauthorized or No User Selected", description: "Action requires admin privileges and a selected user.", variant: "destructive"});
            return;
        }
        setAuthLoading(true);
        logAuditFrontend(currentUser.id, currentUser.role, 'UPDATE_USER_ROLE_ATTEMPT', 'ATTEMPTED', 'user_role', userToEditRole.id, { newRole: newRoleForUser });
        const result = await updateUserRoleAction(userToEditRole.id, newRoleForUser);
        if (result.success && result.user) {
            toast({ title: "User Role Updated", description: `${result.user.name}'s role is now ${result.user.role}.`});
            setAllUsers(prevUsers => prevUsers.map(u => u.id === result.user!.id ? result.user! : u));
            setUserToEditRole(null);
             logAuditFrontend(currentUser.id, currentUser.role, 'UPDATE_USER_ROLE', 'SUCCESS', 'user_role', result.user.id, { newRole: result.user.role });
        } else {
            toast({ title: "Role Update Failed", description: result.error || "Could not update user role.", variant: "destructive" });
            logAuditFrontend(currentUser.id, currentUser.role, 'UPDATE_USER_ROLE', 'FAILURE', 'user_role', userToEditRole.id, { error: result.error });
        }
        setAuthLoading(false);
    };

    const handleUpdateFxSettings = async () => {
        if (!currentUser || currentUser.role !== 'admin' || !fxSettings) {
            toast({title: "Unauthorized or No FX Settings Loaded", description: "Action requires admin privileges and loaded FX settings.", variant: "destructive"});
            return;
        }
        setFxLoading(true);
        logAuditFrontend(currentUser.id, currentUser.role, 'UPDATE_FX_SETTINGS_ATTEMPT', 'ATTEMPTED', 'fx_settings', undefined, { globalBuffer: updatedGlobalBuffer });
        
        const inputData = {
            globalBufferPercentage: updatedGlobalBuffer, // Assuming this is a percentage like 5 for 5%
        };

        try {
            const updatedSettings = await updateFxSettingsAction(inputData);
            setFxSettings(updatedSettings); // This will update fxSettings which includes the rates
            setUpdatedGlobalBuffer(updatedSettings.globalBufferPercentage);
            setFxRates(updatedSettings.rates); // Update fxRates state as well if separate
            toast({ title: "FX Settings Updated", description: `Global buffer set to ${updatedSettings.globalBufferPercentage}%.` });
            logAuditFrontend(currentUser.id, currentUser.role, 'UPDATE_FX_SETTINGS', 'SUCCESS', 'fx_settings', undefined, { newGlobalBuffer: updatedSettings.globalBufferPercentage });
        } catch (error: any) {
            toast({ title: "FX Settings Update Failed", description: error.message || "Could not update FX settings.", variant: "destructive" });
            logAuditFrontend(currentUser.id, currentUser.role, 'UPDATE_FX_SETTINGS', 'FAILURE', 'fx_settings', undefined, { error: error.message });
        } finally {
            setFxLoading(false);
        }
    };


    if (isLoadingCampaigns && authLoading) { 
        return (
          // AppLayout removed
          <>
            <PageHeader title="Kipochi Fundraiser" />
            <main className="flex-1 p-4 md:p-6 flex flex-col items-center justify-center min-h-[calc(100vh-4rem)]">
                <Loader2 className="h-16 w-16 text-primary animate-spin mb-4" />
                <p className="text-xl text-muted-foreground">Loading Kipochi Fundraiser...</p>
            </main>
          </>
        );
    }

    if (showAuthForms && !currentUser) { 
        return (
          // AppLayout removed
          <>
            <PageHeader title="Kipochi Fundraiser - Login/Register" />
            <main className="container mx-auto p-4 md:p-6 flex flex-col items-center justify-center min-h-[calc(100vh-4rem)]">
                <Card className="w-full max-w-md mb-6">
                    <CardHeader>
                        <CardTitle className="text-xl">Login</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Input type="email" placeholder="Email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} />
                        <Input type="password" placeholder="Password" value={loginPassword} onChange={e => setLoginPassword(e.target.value)} />
                        <Button onClick={handleLogin} disabled={authLoading} className="w-full">
                            {authLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Login
                        </Button>
                    </CardContent>
                </Card>
                 <Card className="w-full max-w-md">
                    <CardHeader>
                        <CardTitle className="text-xl">Register</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Input placeholder="Full Name" value={registerName} onChange={e => setRegisterName(e.target.value)} />
                        <Input type="email" placeholder="Email" value={registerEmail} onChange={e => setRegisterEmail(e.target.value)} />
                        <Input type="password" placeholder="Password" value={registerPassword} onChange={e => setRegisterPassword(e.target.value)} />
                         <Select onValueChange={(value) => setRegisterAccountType(value as UserProfile['accountType'])} value={registerAccountType}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Account Type" />
                            </SelectTrigger>
                            <SelectContent>
                                {accountTypes.map(type => (
                                    <SelectItem key={type} value={type || 'individual'} className="capitalize">
                                        {type}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button onClick={handleRegister} disabled={authLoading} className="w-full">
                             {authLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Register
                        </Button>
                    </CardContent>
                </Card>
            </main>
          </>
        );
    }

    if (currentUser && currentUser.role !== 'admin') {
      return (
        // AppLayout removed
        <>
          <PageHeader title="Access Denied" />
          <main className="flex-1 p-6 flex flex-col items-center justify-center">
            <AlertTriangleIcon className="h-12 w-12 text-destructive mb-4" />
            <p className="text-xl text-muted-foreground">You do not have permission to view the M-Changa Admin area.</p>
            <Button onClick={() => router.push('/')} className="mt-4">Go to Homepage</Button>
          </main>
        </>
      );
    }
    

    return (
      // AppLayout removed
      <>
        <header className="mb-6 flex items-center justify-between p-4 md:p-0">
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-3 text-primary">
                <Banknote className='h-7 w-7 md:h-8 md:w-8' />
                Kipochi M-Changa Admin
            </h1>
             {currentUser && ( 
                <div className="flex items-center gap-2">
                     <span className="text-sm text-muted-foreground hidden sm:inline">
                        Welcome, <span className="font-medium text-foreground">{currentUser.name}</span> ({currentUser.role})
                    </span>
                    <Button onClick={handleLogout} variant="outline" size="sm">
                        <LogOut className="mr-1 h-4 w-4"/> Logout
                    </Button>
                </div>
            )}
        </header>

            <Tabs defaultValue="campaigns" className="w-full" 
                onValueChange={(tabValue) => {
                    logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'SWITCH_MCHANGA_TAB', 'VIEWED', 'tab', tabValue);
                    if (tabValue === 'fxManagement') {
                        fetchAndSetFxSettings(); // Fetch/refresh rates when FX tab is selected
                    }
                }}
            >
                <TabsList className="mb-4 grid w-full grid-cols-2 sm:grid-cols-6">
                    <TabsTrigger value="campaigns" className="flex items-center gap-2">
                        <ListChecks className='h-4 w-4' />
                        Campaigns
                    </TabsTrigger>
                    <TabsTrigger value="users" className="flex items-center gap-2">
                        <Users className='h-4 w-4' />
                        Users
                    </TabsTrigger>
                    <TabsTrigger value="settings" className="flex items-center gap-2">
                        <Settings className='h-4 w-4' />
                        Settings
                    </TabsTrigger>
                     <TabsTrigger value="reconciliation" className="flex items-center gap-2">
                        <Shuffle className='h-4 w-4' />
                        Reconciliation
                    </TabsTrigger>
                    <TabsTrigger value="fxManagement" className="flex items-center gap-2">
                        <TrendingUpIcon className='h-4 w-4' />
                        FX Management
                    </TabsTrigger>
                    <TabsTrigger value="reports" className="flex items-center gap-2">
                        <BarChart4 className='h-4 w-4' />
                        Reports
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="campaigns">
                    <div className="mb-6 flex justify-end">
                            <Button onClick={() => { 
                                logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'TOGGLE_CREATE_CAMPAIGN_FORM', 'ATTEMPTED', 'campaign_form', undefined, { newVisibility: !showCreateCampaign });
                                setShowCreateCampaign(!showCreateCampaign); 
                                setSelectedCampaignId(null); 
                            }} className="flex items-center bg-primary hover:bg-primary/90 text-primary-foreground">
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
                                                placeholder="Start Date"
                                                value={newCampaign.startDate ? format(newCampaign.startDate, 'yyyy-MM-dd') : ''}
                                                onChange={(e) => setNewCampaign({ ...newCampaign, startDate: e.target.value ? new Date(e.target.value) : undefined })}
                                                min={format(new Date(), 'yyyy-MM-dd')}
                                                disabled={isCreatingCampaign}
                                            />
                                            <Input
                                                type="date"
                                                placeholder="End Date (Optional)"
                                                value={newCampaign.endDate ? format(newCampaign.endDate, 'yyyy-MM-dd') : ''}
                                                onChange={(e) => setNewCampaign({ ...newCampaign, endDate: e.target.value ? new Date(e.target.value) : undefined })}
                                                min={watchNewCampaignStartDate ? format(new Date(new Date(watchNewCampaignStartDate).getTime() + 86400000), 'yyyy-MM-dd') : format(new Date(Date.now() + 86400000), 'yyyy-MM-dd')} 
                                                disabled={isCreatingCampaign}
                                            />
                                        </div>
                                        <Select value={newCampaign.category} onValueChange={(value) => setNewCampaign({ ...newCampaign, category: value })} disabled={isCreatingCampaign}>
                                            <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
                                            <SelectContent>
                                                {campaignCategories.map(cat => (
                                                    <SelectItem key={cat} value={cat}>{cat === 'all' ? 'All Categories' : cat}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <Input
                                            placeholder="Cover Image URL (Optional)"
                                            value={newCampaign.coverImage || ''}
                                            onChange={(e) => setNewCampaign({ ...newCampaign, coverImage: e.target.value })}
                                            disabled={isCreatingCampaign}
                                        />
                                         <FormField
                                            control={form.control} // Assuming 'form' is from useForm
                                            name="fxBufferPercentage" // Matches your zod schema
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Optional: FX Buffer Percentage</FormLabel>
                                                <FormControl>
                                                <div className="flex items-center gap-2">
                                                    <Percent className="h-5 w-5 text-muted-foreground" />
                                                    <Input 
                                                        type="number" 
                                                        placeholder="e.g., 5 (for 5%)" 
                                                        {...field}
                                                        value={newCampaign.fxBufferPercentage === undefined ? '' : newCampaign.fxBufferPercentage}
                                                        onChange={e => setNewCampaign({...newCampaign, fxBufferPercentage: e.target.value === '' ? undefined : parseFloat(e.target.value)})}
                                                        disabled={isCreatingCampaign}
                                                    />
                                                </div>
                                                </FormControl>
                                                <FormDescription>
                                                    Campaign-specific FX buffer (0-100%). Overrides global default.
                                                </FormDescription>
                                                <FormMessage />
                                            </FormItem>
                                            )}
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
                                            <>
                                                <Input
                                                    placeholder="WhatsApp Group ID (Optional)"
                                                    value={newCampaign.whatsAppGroupId || ''}
                                                    onChange={(e) => setNewCampaign({ ...newCampaign, whatsAppGroupId: e.target.value })}
                                                    className="mt-2"
                                                    disabled={isCreatingCampaign}
                                                />
                                                <div className="flex items-center gap-2 mt-2">
                                                   <LinkIcon className="h-5 w-5 text-muted-foreground" />
                                                   <Input
                                                        type="url"
                                                        placeholder="WhatsApp Group Invite Link (e.g. https://chat.whatsapp.com/...)"
                                                        value={newCampaign.whatsAppGroupInviteLink || ''}
                                                        onChange={(e) => setNewCampaign({ ...newCampaign, whatsAppGroupInviteLink: e.target.value })}
                                                        disabled={isCreatingCampaign}
                                                    />
                                                </div>
                                            </>
                                        )}
                                         <div className="flex items-center space-x-2 pt-2">
                                            <Checkbox 
                                                id="allowsRecurringDonationsMchanga" 
                                                checked={newCampaign.allowsRecurringDonations}
                                                onCheckedChange={(checked) => setNewCampaign({...newCampaign, allowsRecurringDonations: !!checked})}
                                                disabled={isCreatingCampaign}
                                            />
                                            <Label htmlFor="allowsRecurringDonationsMchanga" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                                Allow Recurring Donations
                                            </Label>
                                        </div>
                                         <Alert variant="default" className="mt-4 text-xs">
                                            <ShieldAlert className="h-4 w-4" />
                                            <AlertTitle className="text-xs">Data Privacy Notice</AlertTitle>
                                            <AlertDescription>
                                            By creating this campaign, you agree to our terms of service and privacy policy. Personal information collected will be used to manage this campaign and for communication purposes.
                                            </AlertDescription>
                                        </Alert>

                                        <div className="flex justify-end gap-2 pt-4">
                                            <Button variant="outline" onClick={() => {
                                                logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CANCEL_CREATE_CAMPAIGN_FORM', 'ATTEMPTED', 'campaign_form');
                                                setShowCreateCampaign(false);
                                            }} disabled={isCreatingCampaign}>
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
                                <Button variant="outline" onClick={() => {
                                     logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'CLICK_BACK_TO_CAMPAIGNS', 'ATTEMPTED', 'campaign', selectedCampaignObject.id);
                                     setSelectedCampaignId(null);
                                }} className="mb-4">
                                    &larr; Back to Campaigns
                                </Button>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                  <MchangaCampaignDetails campaign={selectedCampaignObject} currentUser={currentUser} />
                                  <MchangaContributionForm
                                      campaign={selectedCampaignObject}
                                      onContribute={handleContribute}
                                      onCancel={handleCancelContribute} 
                                      currentUser={currentUser}
                                  />
                                </div>
                            </motion.div>
                        )}

                        {!showCreateCampaign && !selectedCampaignObject && (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {contextCampaigns.length > 0 ? contextCampaigns.map((campaign) => (
                                    <MchangaCampaignCard key={campaign.id} campaign={campaign} onDonate={handleDonate} currentUser={currentUser}/>
                                )) : <p className="col-span-full text-center text-muted-foreground py-8">No active campaigns. Create one to get started!</p>}
                            </div>
                        )}
                    </AnimatePresence>
                </TabsContent>
                    <TabsContent value="users">
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle className="text-primary">User Management</CardTitle>
                                <CardDescription>List of users in the Kipochi platform. (Admin view)</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {allUsers.length > 0 ? allUsers.map((u) => (
                                    <div key={u.id} className="mb-4 p-4 border rounded-lg shadow-sm hover:shadow-md transition-shadow bg-card">
                                        <div className="font-semibold text-foreground">{u.name} (ID: {u.id})</div>
                                        <div className="text-sm text-muted-foreground">Email: {u.email}</div>
                                        <div className="text-sm text-muted-foreground">Phone: {u.phoneNumber || 'N/A'}</div>
                                        <div className="text-sm text-muted-foreground">Role: <span className="capitalize font-medium text-accent">{u.role}</span></div>
                                        <div className="text-sm text-muted-foreground">Account Type: <span className="capitalize font-medium text-accent">{u.accountType || 'N/A'}</span></div>
                                        <Button size="sm" variant="outline" className="mt-2" onClick={() => {
                                            setUserToEditRole(u);
                                            setNewRoleForUser(u.role);
                                        }}>Change Role</Button>
                                    </div>
                                )) : <p className="text-muted-foreground">No users found or an error occurred.</p>}
                                 {userToEditRole && (
                                    <Card className="mt-4 p-4">
                                        <CardTitle className="text-lg">Change Role for {userToEditRole.name}</CardTitle>
                                        <Select value={newRoleForUser} onValueChange={(value) => setNewRoleForUser(value as UserRole)}>
                                            <SelectTrigger className="my-2"><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="donor">Donor</SelectItem>
                                                <SelectItem value="organizer">Organizer</SelectItem>
                                                <SelectItem value="admin">Admin</SelectItem>
                                                <SelectItem value="corporate">Corporate</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <div className="flex gap-2">
                                            <Button onClick={handleUpdateUserRole} disabled={authLoading}>
                                                {authLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>} Update Role
                                            </Button>
                                            <Button variant="outline" onClick={() => setUserToEditRole(null)}>Cancel</Button>
                                        </div>
                                    </Card>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                    <TabsContent value="settings">
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle className="text-primary">Platform Settings</CardTitle>
                                <CardDescription>Configure application settings (Admin only).</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div>
                                    <h3 className="text-lg font-semibold mb-2 text-foreground flex items-center gap-2"><DollarSign className="h-5 w-5 text-primary" /> Financial Settings</h3>
                                    <div className="space-y-4 p-4 border rounded-md bg-muted/30">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <Label htmlFor="default-currency">Default Currency</Label>
                                                <Select value={defaultCurrency} onValueChange={setDefaultCurrency}>
                                                    <SelectTrigger id="default-currency"><SelectValue /></SelectTrigger>
                                                    <SelectContent>
                                                        {currencies.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        <div>
                                            <Label htmlFor="domestic-fee">Domestic Transaction Fee (%)</Label>
                                            <Input id="domestic-fee" type="number" value={domesticFeeRate} onChange={e => setDomesticFeeRate(parseFloat(e.target.value))} placeholder="e.g., 1.5" />
                                        </div>
                                        <div>
                                            <Label htmlFor="international-fee">International Transaction Fee (%)</Label>
                                            <Input id="international-fee" type="number" value={internationalFeeRate} onChange={e => setInternationalFeeRate(parseFloat(e.target.value))} placeholder="e.g., 3.0" />
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-lg font-semibold mb-2 text-foreground flex items-center gap-2"><BellRing className="h-5 w-5 text-primary" /> Notification Settings</h3>
                                    <div className="space-y-4 p-4 border rounded-md bg-muted/30">
                                        <div>
                                            <Label htmlFor="admin-email">Admin Email for Alerts</Label>
                                            <Input id="admin-email" type="email" value={adminEmailForNotifications} onChange={e => setAdminEmailForNotifications(e.target.value)} placeholder="admin-alerts@kipochi.app" />
                                            <p className="text-xs text-muted-foreground mt-1">Email address to receive critical system alerts and summaries.</p>
                                        </div>
                                         <div className="flex items-center space-x-2">
                                            <Checkbox id="sms-notifications-enabled" defaultChecked />
                                            <Label htmlFor="sms-notifications-enabled">Enable SMS Notifications (Global)</Label>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <Checkbox id="email-receipts-enabled" defaultChecked />
                                            <Label htmlFor="email-receipts-enabled">Enable Email Receipts (Global)</Label>
                                        </div>
                                    </div>
                                </div>
                                
                                 <Card className="mt-6">
                                    <CardHeader>
                                        <CardTitle className="text-lg flex items-center gap-2"><MessageSquare className="h-5 w-5 text-primary" /> WhatsApp Group Admin Controls</CardTitle>
                                        <CardDescription>Placeholders for managing group features.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-2">
                                        <Button variant="outline" disabled onClick={() => logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'ADMIN_ATTEMPT_WHATSAPP_SETTING_CHANGE', 'ATTEMPTED', 'setting', 'whatsapp_generate_invite_link')}>Generate New Invite Link (Simulated)</Button>
                                        <p className="text-xs text-muted-foreground">Actual WhatsApp group administration (invites, member management) is handled directly within the WhatsApp application by group admins.</p>
                                    </CardContent>
                                </Card>

                                <Button onClick={() => logAuditFrontend(currentUser?.id || null, currentUser?.role || 'anonymous', 'ADMIN_ATTEMPT_SAVE_SETTINGS', 'ATTEMPTED', 'setting_all', undefined, { 
                                    defaultCurrency, domesticFeeRate, internationalFeeRate, adminEmailForNotifications 
                                })} className="mt-6">Save Settings (Simulated)</Button>
                            </CardContent>
                        </Card>
                    </TabsContent>
                     <TabsContent value="fxManagement">
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle className="text-primary flex items-center gap-2">
                                    <TrendingUpIcon className="h-5 w-5" /> FX Management
                                </CardTitle>
                                <CardDescription>View simulated exchange rates and configure FX buffers (Admin only).</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {fxLoading && (
                                    <div className="flex items-center justify-center p-6">
                                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                        <p className="ml-2 text-muted-foreground">Loading FX Settings...</p>
                                    </div>
                                )}
                                {!fxLoading && fxSettings && (
                                    <>
                                        <div>
                                            <h3 className="text-lg font-semibold mb-2 text-foreground">Simulated Exchange Rates</h3>
                                            {isLoadingFxRates ? (
                                                <div className="flex items-center justify-center p-4">
                                                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                                    <p className="ml-2 text-muted-foreground">Loading current rates...</p>
                                                </div>
                                            ) : fxRates.length > 0 ? (
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead>Currency Pair</TableHead>
                                                            <TableHead className="text-right">Rate</TableHead>
                                                            <TableHead>Last Updated</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {fxRates.map(rate => (
                                                            <TableRow key={rate.pair}>
                                                                <TableCell>{rate.pair}</TableCell>
                                                                <TableCell className="text-right">{rate.rate.toFixed(4)}</TableCell>
                                                                <TableCell>{formatDistanceToNow(parseISO(rate.lastUpdated), { addSuffix: true })}</TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            ) : (
                                                <p className="text-muted-foreground text-center">No FX rates available currently.</p>
                                            )}
                                            <p className="text-xs text-muted-foreground mt-1">Note: These rates are for simulation and demonstration purposes only. Real applications integrate with live FX APIs.</p>
                                        </div>
                                        
                                        <div>
                                            <h3 className="text-lg font-semibold mb-2 text-foreground mt-4">FX Buffer Configuration</h3>
                                             <div className="space-y-4 p-4 border rounded-md bg-muted/30">
                                                <div>
                                                    <Label htmlFor="global-fx-buffer">Global FX Buffer (%)</Label>
                                                    <Input 
                                                        id="global-fx-buffer" 
                                                        type="number" 
                                                        value={updatedGlobalBuffer} 
                                                        onChange={e => setUpdatedGlobalBuffer(parseFloat(e.target.value))} 
                                                        placeholder="e.g., 5" 
                                                        step="0.1"
                                                    />
                                                    <p className="text-xs text-muted-foreground mt-1">A percentage added to the exchange rate to cover volatility for international transactions. E.g., 5 for 5%.</p>
                                                </div>
                                                <Button onClick={handleUpdateFxSettings} disabled={fxLoading} className="mt-2">
                                                    {fxLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                    Save FX Buffer Settings (Simulated)
                                                </Button>
                                             </div>
                                        </div>
                                    </>
                                )}
                                {!fxLoading && !fxSettings && (
                                    <p className="text-muted-foreground text-center py-6">Could not load FX settings.</p>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                    <TabsContent value="reconciliation">
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle className="text-primary flex items-center gap-2"><Shuffle className="h-5 w-5"/>Payment Gateway Reconciliation</CardTitle>
                                <CardDescription>Run and view reconciliation reports between Kipochi records and payment gateway statements (Simulated).</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                                    <div>
                                        <Label htmlFor="recon-campaign">Campaign</Label>
                                        <Select value={reconCampaignId} onValueChange={setReconCampaignId}>
                                            <SelectTrigger id="recon-campaign"><SelectValue placeholder="Select Campaign" /></SelectTrigger>
                                            <SelectContent>
                                                {contextCampaigns.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div>
                                        <Label htmlFor="recon-gateway">Payment Gateway</Label>
                                        <Select value={reconGateway} onValueChange={setReconGateway}>
                                            <SelectTrigger id="recon-gateway"><SelectValue placeholder="Select Gateway" /></SelectTrigger>
                                            <SelectContent>
                                                {paymentGatewaysForRecon.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div>
                                        <Label htmlFor="recon-start-date">Start Date</Label>
                                        <Input type="date" id="recon-start-date" value={reconStartDate} onChange={e => setReconStartDate(e.target.value)} />
                                    </div>
                                    <div>
                                        <Label htmlFor="recon-end-date">End Date</Label>
                                        <Input type="date" id="recon-end-date" value={reconEndDate} onChange={e => setReconEndDate(e.target.value)} min={reconStartDate} />
                                    </div>
                                </div>
                                <Button onClick={handleRunReconciliation} disabled={reconciliationLoading || !reconCampaignId} className="w-full md:w-auto">
                                    {reconciliationLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                    Run Reconciliation
                                </Button>

                                {lastReconReport && (
                                    <Card className="mt-6 bg-muted/30">
                                        <CardHeader>
                                            <CardTitle className="text-lg">Reconciliation Report Summary</CardTitle>
                                            <CardDescription>
                                                For: {getCampaignById(reconCampaignId)?.name || 'N/A'} with {lastReconReport.gatewayName} <br />
                                                Period: {format(new Date(lastReconReport.periodStart), 'MMM dd, yyyy')} - {format(new Date(lastReconReport.periodEnd), 'MMM dd, yyyy')}
                                            </CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-2 text-sm">
                                            <p>Total Gateway Transactions: {lastReconReport.totalGatewayTransactions}</p>
                                            <p>Total Internal Donations in Period: {lastReconReport.totalInternalDonationsInPeriod}</p>
                                            <p className="text-green-600">Matched Transactions: {lastReconReport.matchedTransactions.length} (Total: {formatCurrency(lastReconReport.summary.totalMatchedAmount)})</p>
                                            <p className="text-blue-600">Unmatched Gateway (in gateway, not Kipochi): {lastReconReport.unmatchedGatewayTransactions.length} (Total: {formatCurrency(lastReconReport.summary.totalUnmatchedGatewayAmount)})</p>
                                            <p className="text-purple-600">Unmatched Internal (in Kipochi, not in gateway): {lastReconReport.unmatchedInternalDonations.length} (Total: {formatCurrency(lastReconReport.summary.totalUnmatchedInternalAmount)})</p>
                                            <p className="text-orange-600">Discrepancies Found: {lastReconReport.discrepancies.length}</p>
                                            {lastReconReport.discrepancies.length > 0 && (
                                                <ul className="list-disc pl-5 text-xs">
                                                    {lastReconReport.discrepancies.slice(0,3).map((d,i) => <li key={i}>TxID {d.internalDonation.transactionId.slice(0,10)}...: {d.reason}</li>)}
                                                    {lastReconReport.discrepancies.length > 3 && <li>...and {lastReconReport.discrepancies.length - 3} more.</li>}
                                                </ul>
                                            )}
                                            <Alert variant="default" className="text-xs mt-3">
                                                <FileText className="h-4 w-4"/>
                                                <AlertTitle className="text-xs">Note on Reconciliation</AlertTitle>
                                                <AlertDescription>This is a simplified simulation. Actual reconciliation involves complex matching logic and direct API integration with payment gateways. Internal donation statuses have been updated based on this report.</AlertDescription>
                                            </Alert>
                                        </CardContent>
                                    </Card>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                <TabsContent value="reports">
                   <CampaignAnalyticsDashboard campaigns={contextCampaigns} />
                </TabsContent>
            </Tabs>
        </>
    );
};
