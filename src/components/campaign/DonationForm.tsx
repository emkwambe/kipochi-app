"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { makeDonationAction } from "@/lib/actions";
import { useCampaignsContext } from "@/contexts/CampaignsContext";
import { useToast } from "@/hooks/use-toast";
import type { Campaign } from "@/lib/types";
import React, { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const donationFormSchema = z.object({
  donorName: z.string().min(2, "Name must be at least 2 characters long."),
  amount: z.coerce.number().positive("Amount must be a positive number."),
  paymentMethod: z.string().min(3, "Payment method is required.").default("M-Pesa"),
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
    },
  });

  async function onSubmit(values: DonationFormValues) {
    setIsSubmitting(true);
    // Note on KYC/AML: For donations, the information collected (donor name, amount) is minimal.
    // Payment gateways might perform their own KYC/AML checks.
    // Transaction monitoring (e.g., for large or suspicious donations) would be handled by backend services/actions.
    console.log("[FORM_KYC_NOTE] Donor details for donation are minimal. Payment gateways and backend services handle more detailed checks.");

    try {
      const donationInput = {
        campaignId: campaign.id,
        campaignName: campaign.name,
        donorName: values.donorName,
        amount: values.amount,
        currency: campaign.currency || "KES",
        paymentMethod: values.paymentMethod, 
      };
      
      const newDonationFromServer = await makeDonationAction(donationInput);

      addDonationToContext(campaign.id, newDonationFromServer, newDonationFromServer.receiptImage);


      toast({
        title: "Donation Successful!",
        description: `Thank you, ${values.donorName}, for your generous donation of ${values.amount} ${campaign.currency || "KES"} via ${values.paymentMethod}. Transaction ID: ${newDonationFromServer.transactionId}`,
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
        <CardDescription>Your support makes a difference. Current goal: {new Intl.NumberFormat('en-US', { style: 'currency', currency: campaign.currency || "KES" }).format(campaign.goalAmount)}</CardDescription>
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
            <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={isSubmitting}>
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
