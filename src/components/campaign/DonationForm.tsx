// src/components/campaign/DonationForm.tsx
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription as UiCardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { makeDonationAction } from "@/lib/actions";
import { useCampaignsContext } from "@/contexts/CampaignsContext";
import { useToast } from "@/hooks/use-toast";
import type { Campaign, RecurringDonationDetails } from "@/lib/types";
import React, { useState } from "react";
import { Loader2, Send, RefreshCw, ShieldAlert } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";


const donationFormSchema = z.object({
  donorName: z.string().min(2, "Name must be at least 2 characters long."), // Sensitive PII
  amount: z.coerce.number().positive("Amount must be a positive number."),
  paymentMethod: z.string().min(3, "Payment method is required.").default("M-Pesa"),
  isRecurring: z.boolean().default(false),
  recurringFrequency: z.enum(["weekly", "monthly"]).optional(),
  agreedToTerms: z.boolean().refine(val => val === true, { // Placeholder for consent
    message: "You must agree to the terms and privacy policy to make a donation."
  }).optional(),
}).refine(data => {
  if (data.isRecurring && !data.recurringFrequency) {
    return false;
  }
  return true;
}, {
  message: "Please select a frequency for recurring donations.",
  path: ["recurringFrequency"],
});

type DonationFormValues = z.infer<typeof donationFormSchema>;

interface DonationFormProps {
  campaign: Campaign;
  onDonationSuccess?: () => void;
}

const paymentMethods = [
    { value: 'M-Pesa', label: 'M-Pesa' },
    { value: 'Airtel Money', label: 'Airtel Money' },
    { value: 'Card', label: 'Credit/Debit Card' },
    { value: 'PayPal', label: 'PayPal' },
    { value: 'WorldRemit', label: 'WorldRemit' },
    { value: 'NALA', label: 'NALA' },
    { value: 'Sendwave', label: 'Sendwave' },
];


const DonationFormComponent = ({ campaign, onDonationSuccess }: DonationFormProps) => {
  const { addDonation: addDonationToContext } = useCampaignsContext();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<DonationFormValues>({
    resolver: zodResolver(donationFormSchema),
    defaultValues: {
      donorName: "",
      amount: 100, 
      paymentMethod: "M-Pesa",
      isRecurring: false,
      recurringFrequency: undefined,
      agreedToTerms: false, // Default consent to false
    },
  });

  const watchIsRecurring = form.watch("isRecurring");

  async function onSubmit(values: DonationFormValues) {
    setIsSubmitting(true);
    console.log("[FORM_KYC_NOTE] Donor details for donation are minimal. Payment gateways and backend services handle more detailed checks.");
    // [COMPLIANCE_NOTE] Log attempt to make donation, including form values (excluding sensitive PII like full name if possible, or log hashed PII).

    let recurringDetails: RecurringDonationDetails | undefined = undefined;
    if (values.isRecurring && values.recurringFrequency) {
      const nextDonationDate = new Date();
      if (values.recurringFrequency === 'weekly') {
        nextDonationDate.setDate(nextDonationDate.getDate() + 7);
      } else { // monthly
        nextDonationDate.setMonth(nextDonationDate.getMonth() + 1);
      }
      recurringDetails = {
        frequency: values.recurringFrequency,
        status: 'active',
        nextDonationDate: nextDonationDate.toISOString(),
      };
    }

    try {
      const donationInput = {
        campaignId: campaign.id,
        campaignName: campaign.name,
        donorName: values.donorName, // PII - Handled by server action for encryption if needed
        amount: values.amount,
        currency: campaign.currency || "KES",
        paymentMethod: values.paymentMethod,
        recurringDetails: recurringDetails,
      };
      
      const newDonationFromServer = await makeDonationAction(donationInput);

      addDonationToContext(campaign.id, newDonationFromServer, newDonationFromServer.receiptImage);


      toast({
        title: "Donation Successful!",
        description: `Thank you, ${values.donorName}, for your generous donation of ${values.amount} ${campaign.currency || "KES"} via ${values.paymentMethod}. Transaction ID: ${newDonationFromServer.transactionId}${recurringDetails ? ` This is the first of your ${recurringDetails.frequency} donations.` : ''}`,
        variant: "default",
      });
      form.reset();
      if (onDonationSuccess) {
        onDonationSuccess();
      }
    } catch (error: any) {
      console.error("Failed to make donation:", error);
      toast({
        title: "Donation Error",
        description: error.message || "Failed to process donation. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="w-full shadow-lg">
      <CardHeader>
        <CardTitle className="text-xl text-primary">Make a Donation to {campaign.name}</CardTitle>
        <UiCardDescription>Your support makes a difference. Current goal: {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || "KES" }).format(campaign.goalAmount)}</UiCardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="donorName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Your Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., John Doe" {...field} />
                  </FormControl>
                  <FormDescription>This name may appear on a public donor list if the campaign enables it.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount ({campaign.currency || "KES"})</FormLabel>
                  <FormControl>
                    <Input type="number" placeholder="e.g., 1000" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="paymentMethod"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Payment Method</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select payment method" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {paymentMethods.map(method => (
                        <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {campaign.allowsRecurringDonations && (
              <>
                <FormField
                  control={form.control}
                  name="isRecurring"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-3 shadow-sm">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          id="isRecurringDonation"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <Label htmlFor="isRecurringDonation" className="font-medium cursor-pointer">
                          Make this a recurring donation <RefreshCw className="inline h-4 w-4 ml-1 text-primary" />
                        </Label>
                         <FormDescription>
                          Set up automatic weekly or monthly donations.
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />

                {watchIsRecurring && (
                  <FormField
                    control={form.control}
                    name="recurringFrequency"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Recurring Frequency</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select frequency" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="monthly">Monthly</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </>
            )}

            <FormField
              control={form.control}
              name="agreedToTerms"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 shadow-sm">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      id="agreedToTermsDonation"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <Label htmlFor="agreedToTermsDonation" className="cursor-pointer">
                      I agree to the Kipochi <Link href="/terms" className="underline hover:text-primary">Terms of Service</Link> and <Link href="/privacy" className="underline hover:text-primary">Privacy Policy</Link>.
                    </Label>
                    <FormDescription>
                     You must agree to our terms and conditions before making a donation.
                    </FormDescription>
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
            
            <Alert variant="default" className="mt-4">
                <ShieldAlert className="h-4 w-4" />
                <AlertTitle>Data Usage & Security</AlertTitle>
                <AlertDescription>
                  Your personal information will be used to process this donation and for communication related to this campaign. We are committed to protecting your data and use secure measures.
                </AlertDescription>
            </Alert>

            <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isSubmitting || !form.formState.isValid}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  Donate Now
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

export const DonationForm = React.memo(DonationFormComponent);
