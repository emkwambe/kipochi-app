// src/components/campaign/DonationForm.tsx
// Updated: added phone number field for M-Pesa STK push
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
import {
  Card,
  CardContent,
  CardDescription as UiCardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { makeDonationAction } from "@/lib/actions";
import { useCampaignsContext } from "@/contexts/CampaignsContext";
import { useToast } from "@/hooks/use-toast";
import type { Campaign, RecurringDonationDetails, Donation } from "@/lib/types";
import React, { useState } from "react";
import { Loader2, Send, RefreshCw, ShieldAlert, Smartphone } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import NextLink from "next/link";
import { Prisma } from "@prisma/client";

// ─── Mobile money payment methods that require a phone number ─────────────────
const MOBILE_MONEY_METHODS = new Set(['MPESA', 'AIRTEL_MONEY']);

// ─── Validation Schema ────────────────────────────────────────────────────────
const donationFormSchema = z
  .object({
    donorName: z.string().min(2, "Name must be at least 2 characters long."),
    amount: z.coerce.number().positive("Amount must be a positive number."),
    paymentMethod: z.enum(["MPESA","AIRTEL_MONEY","CARD","PAYPAL","WORLDREMIT","NALA","SENDWAVE","OTHER"]),

    // Phone number — required for mobile money, optional otherwise
    phoneNumber: z
      .string()
      .optional()
      .refine(
        (val) => {
          if (!val) return true; // Optional field — validated conditionally below
          const digits = val.replace(/\D/g, '');
          // Accept: 07XXXXXXXX (10 digits), 254XXXXXXXXX (12 digits), +254XXXXXXXXX
          return digits.length === 9 || digits.length === 10 || digits.length === 12;
        },
        { message: "Enter a valid phone number e.g. 0712345678 or +254712345678" }
      ),

    isRecurring: z.boolean().default(false),
    recurringFrequency: z.enum(["WEEKLY","MONTHLY"]).optional(),
    agreedToTerms: z.boolean().refine((val) => val === true, {
      message: "You must agree to the terms and privacy policy to make a donation.",
    }),
  })
  .refine(
    (data) => {
      // Phone required for mobile money methods
      if (MOBILE_MONEY_METHODS.has(data.paymentMethod) && !data.phoneNumber?.trim()) {
        return false;
      }
      return true;
    },
    {
      message: "Phone number is required for mobile money payments.",
      path: ["phoneNumber"],
    }
  )
  .refine(
    (data) => {
      if (data.isRecurring && !data.recurringFrequency) return false;
      return true;
    },
    {
      message: "Please select a frequency for recurring donations.",
      path: ["recurringFrequency"],
    }
  );

type DonationFormValues = z.infer<typeof donationFormSchema>;

// ─── Payment Methods ──────────────────────────────────────────────────────────
const paymentMethods = [
  { value: 'MPESA',        label: 'M-Pesa',            mobile: true  },
  { value: 'AIRTEL_MONEY', label: 'Airtel Money',       mobile: true  },
  { value: 'CARD',         label: 'Credit/Debit Card',  mobile: false },
  { value: 'PAYPAL',       label: 'PayPal',             mobile: false },
  { value: 'WORLDREMIT',   label: 'WorldRemit',         mobile: false },
  { value: 'NALA',         label: 'NALA',               mobile: false },
  { value: 'SENDWAVE',     label: 'Sendwave',           mobile: false },
];

// ─── Props ────────────────────────────────────────────────────────────────────
interface DonationFormProps {
  campaign: Campaign;
  onDonationSuccess?: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────
const DonationFormComponent = ({ campaign, onDonationSuccess }: DonationFormProps) => {
  const { addDonation: addDonationToContext } = useCampaignsContext();
  const { toast }       = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<DonationFormValues>({
    resolver: zodResolver(donationFormSchema),
    defaultValues: {
      donorName:          "",
      amount:             100,
      paymentMethod:      "MPESA",
      phoneNumber:        "",
      isRecurring:        false,
      recurringFrequency: undefined,
      agreedToTerms:      false,
    },
  });

  const watchIsRecurring    = form.watch("isRecurring");
  const watchPaymentMethod  = form.watch("paymentMethod");
  const isMobileMoney       = MOBILE_MONEY_METHODS.has(watchPaymentMethod);

  // ── Submit handler ──────────────────────────────────────────────────────────
  async function onSubmit(values: DonationFormValues) {
    setIsSubmitting(true);

    let recurringDetails: RecurringDonationDetails | undefined;
    if (values.isRecurring && values.recurringFrequency) {
      const nextDate = new Date();
      if (values.recurringFrequency === 'weekly') {
        nextDate.setDate(nextDate.getDate() + 7);
      } else {
        nextDate.setMonth(nextDate.getMonth() + 1);
      }
      recurringDetails = {
        frequency:       values.recurringFrequency,
        status:          'active',
        nextDonationDate: nextDate.toISOString(),
      };
    }

    try {
      const donationInputForApi = {
        campaignId:      campaign.id,
        donorName:       values.donorName,
        amount:          values.amount,
        currency:        campaign.currency || "KES",
        paymentMethod:   values.paymentMethod,
        phoneNumber:     values.phoneNumber?.trim() || undefined,
        recurringDetails,
      };

      const newDonation: Donation = await makeDonationAction(donationInputForApi);

      addDonationToContext(campaign.id, newDonation);

      // ── Success message varies by payment method ────────────────────────────
      const isMobileMoneyMethod = MOBILE_MONEY_METHODS.has(values.paymentMethod);
      const successTitle        = isMobileMoneyMethod
        ? "Payment Prompt Sent!"
        : "Donation Submitted!";
      const successDesc         = isMobileMoneyMethod
        ? `A payment prompt has been sent to ${values.phoneNumber}. Please enter your PIN to complete your donation of ${values.amount} ${campaign.currency || "KES"}.`
        : `Thank you, ${values.donorName}! Your donation of ${values.amount} ${campaign.currency || "KES"} via ${values.paymentMethod} has been submitted. Reference: ${newDonation.transactionId}`;

      toast({
        title:       successTitle,
        description: successDesc,
        variant:     "default",
      });

      form.reset();
      onDonationSuccess?.();

    } catch (error: any) {
      console.error("[DONATION_FORM_ERROR]", error);
      toast({
        title:       "Donation Error",
        description: error.message || "Failed to process donation. Please try again.",
        variant:     "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <Card className="w-full shadow-lg">
      <CardHeader>
        <CardTitle className="text-xl text-primary">
          Make a Donation to {campaign.name}
        </CardTitle>
        <UiCardDescription>
          Your support makes a difference. Current goal:{" "}
          {new Intl.NumberFormat("en-US", {
            style:    "currency",
            currency: campaign.currency || "KES",
          }).format(campaign.goalAmount)}
        </UiCardDescription>
      </CardHeader>

      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

            {/* Donor Name */}
            <FormField
              control={form.control}
              name="donorName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Your Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., John Doe" {...field} />
                  </FormControl>
                  <FormDescription>
                    This name may appear on a public donor list if the campaign enables it.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Amount */}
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

            {/* Payment Method */}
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
                      {paymentMethods.map((method) => (
                        <SelectItem key={method.value} value={method.value}>
                          {method.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Phone Number — shown only for mobile money methods */}
            {isMobileMoney && (
              <FormField
                control={form.control}
                name="phoneNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-primary" />
                      {watchPaymentMethod === 'MPESA' ? 'M-Pesa' : 'Airtel Money'} Phone Number
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="tel"
                        placeholder="e.g., 0712 345 678"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      {watchPaymentMethod === 'MPESA'
                        ? "You will receive an M-Pesa prompt on this number. Enter your PIN to confirm."
                        : "You will receive an Airtel Money prompt on this number."
                      }
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Recurring Donation */}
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
                          Make this a recurring donation{" "}
                          <RefreshCw className="inline h-4 w-4 ml-1 text-primary" />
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

            {/* Terms */}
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
                      I agree to the Kipochi{" "}
                      <NextLink href="/terms" className="underline hover:text-primary">
                        Terms of Service
                      </NextLink>{" "}
                      and{" "}
                      <NextLink href="/privacy" className="underline hover:text-primary">
                        Privacy Policy
                      </NextLink>
                      .
                    </Label>
                    <FormDescription>
                      You must agree to our terms and conditions before making a donation.
                    </FormDescription>
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />

            {/* Security Notice */}
            <Alert variant="default" className="mt-4">
              <ShieldAlert className="h-4 w-4" />
              <AlertTitle>Data Usage & Security</AlertTitle>
              <AlertDescription>
                Your personal information will be used to process this donation and for
                communication related to this campaign. We are committed to protecting your
                data and use secure measures.
              </AlertDescription>
            </Alert>

            {/* Submit */}
            <Button
              type="submit"
              className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
              disabled={isSubmitting || !form.formState.isValid}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {isMobileMoney ? "Sending payment prompt..." : "Processing..."}
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  {isMobileMoney
                    ? `Pay via ${watchPaymentMethod === 'MPESA' ? 'M-Pesa' : 'Airtel Money'}`
                    : "Donate Now"
                  }
                </>
              )}
            </Button>

          </form>
        </Form>
      </CardContent>
    </Card>
  );
};

export const DonationForm = React.memo(DonationFormComponent);
