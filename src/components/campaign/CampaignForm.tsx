// src/components/campaign/CampaignForm.tsx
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
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription as UiCardDescription } from "@/components/ui/card";
import { createCampaignAction, notifyGroupCampaignCreatedAction } from "@/lib/actions";
import { useCampaignsContext } from "@/contexts/CampaignsContext";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import type { Campaign } from "@/lib/types";
import React, { useState } from "react";
import { Loader2, Link as LinkIcon, RefreshCwIcon, ShieldAlert, MessageSquareText, Percent } from "lucide-react"; 
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import NextLink from 'next/link';
import { format } from 'date-fns';

// Helper function to get today's date in YYYY-MM-DD format
function getTodayDateString(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const campaignFormSchema = z.object({
  name: z.string().min(5, "Campaign name must be at least 5 characters long."),
  description: z.string().min(20, "Description must be at least 20 characters long.").max(500, "Description must be less than 500 characters."),
  goalAmount: z.coerce.number().positive("Goal amount must be a positive number."),
  creatorName: z.string().min(2, "Your name must be at least 2 characters long."), 
  currency: z.string().min(3, "Currency code must be 3 characters").max(3, "Currency code must be 3 characters").default("KES"),
  category: z.string().min(3, "Category is required.").default("OTHER"),
  startDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), { 
    message: "Start date must be a valid date string."
  }),
  endDate: z.string().optional().refine(val => !val || !isNaN(Date.parse(val)), {
    message: "End date must be a valid date string."
  }).refine(val => !val || new Date(val) > new Date(), { 
    message: "End date must be in the future."
  }),
  coverImage: z.string().url("Must be a valid URL for cover image").optional().or(z.literal('')),
  isGroupOnly: z.boolean().default(false).optional(),
  whatsAppGroupId: z.string().optional().or(z.literal('')), 
  whatsAppGroupInviteLink: z.string()
    .optional()
    .or(z.literal(''))
    .refine(val => !val || val === '' || /^https:\/\/chat\.whatsapp\.com\//.test(val), {
      message: "If provided, must be a valid WhatsApp group invite link (e.g., https://chat.whatsapp.com/...)."
    }),
  allowsRecurringDonations: z.boolean().default(true).optional(),
  sendDonationUpdatesToGroup: z.boolean().default(true).optional(),
  fxBufferPercentage: z.coerce.number().min(0, "FX Buffer cannot be negative.").max(100, "FX Buffer cannot exceed 100%.").optional().describe("Override global FX buffer. E.g., 5 for 5%."),
  agreedToTerms: z.boolean().refine(val => val === true, {
    message: "You must agree to the terms and privacy policy."
  }), 
}).refine(data => {
  if (data.startDate && data.endDate && new Date(data.endDate) <= new Date(data.startDate)) {
    return false;
  }
  return true; 
}, {
  message: "End date must be after the start date.",
  path: ["endDate"], 
});

type CampaignFormValues = z.infer<typeof campaignFormSchema>;

const categories = [
  { value: "EDUCATION", label: "Education" },
  { value: "HEALTH", label: "Health" },
  { value: "COMMUNITY", label: "Community" },
  { value: "ENVIRONMENT", label: "Environment" },
  { value: "EMERGENCY", label: "Emergency" },
  { value: "ARTS", label: "Arts" },
  { value: "SPORTS", label: "Sports" },
  { value: "WEDDING", label: "Wedding" },
  { value: "FUNERAL", label: "Funeral" },
  { value: "GRADUATION", label: "Graduation" },
  { value: "GET_TOGETHER", label: "Get Together" },
  { value: "BIRTHDAY", label: "Birthday" },
  { value: "FAMILY_REUNION", label: "Family Reunion" },
  { value: "OTHER", label: "Other" }
];

const currencies = ["KES", "UGX", "TZS", "RWF", "USD", "EUR", "GBP"];


export function CampaignForm() {
  const router = useRouter();
  const { addCampaign: addCampaignToContext } = useCampaignsContext();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: {
      name: "",
      description: "",
      goalAmount: 10000,
      creatorName: "",
      currency: "KES",
      category: "OTHER",
      startDate: getTodayDateString(), 
      endDate: "",
      coverImage: "",
      isGroupOnly: false,
      whatsAppGroupId: "",
      whatsAppGroupInviteLink: "",
      allowsRecurringDonations: true,
      sendDonationUpdatesToGroup: true,
      fxBufferPercentage: undefined,
      agreedToTerms: false, 
    },
  });

  const watchIsGroupOnly = form.watch("isGroupOnly");
  const watchStartDate = form.watch("startDate");


  async function onSubmit(values: CampaignFormValues) {
    setIsSubmitting(true);
    console.log("[FORM_KYC_NOTE] Creator details collected are minimal. Production systems would require more robust creator verification.");
    
    try {
      const campaignDataForAction = {
        name: values.name,
        description: values.description,
        goalAmount: values.goalAmount,
        creatorName: values.creatorName, 
        currency: values.currency,
        category: values.category,
        startDate: values.startDate ? new Date(values.startDate).toISOString() : undefined, 
        endDate: values.endDate ? new Date(values.endDate).toISOString() : undefined,
        coverImage: values.coverImage || `https://picsum.photos/seed/${values.name.replace(/\s+/g, '-')}/600/400`, 
        isGroupOnly: values.isGroupOnly,
        whatsAppGroupId: values.isGroupOnly ? values.whatsAppGroupId : undefined, 
        whatsAppGroupInviteLink: values.isGroupOnly ? values.whatsAppGroupInviteLink : undefined,
        allowsRecurringDonations: values.allowsRecurringDonations,
        sendDonationUpdatesToGroup: values.isGroupOnly ? values.sendDonationUpdatesToGroup : false,
        fxBufferPercentage: values.fxBufferPercentage,
      };
      
      const newCampaign = await createCampaignAction(campaignDataForAction);
      addCampaignToContext(newCampaign); 

      toast({
        title: "Campaign Created!",
        description: `Your campaign "${newCampaign.name}" (Status: ${newCampaign.status}) has been successfully created.`,
        variant: "default",
      });
      
      if (newCampaign.isGroupOnly && newCampaign.whatsAppGroupId) {
        toast({
          title: "Notifying WhatsApp Group...",
          description: `Attempting to send a notification to group ID: ${newCampaign.whatsAppGroupId}.`,
          variant: "default",
        });
        notifyGroupCampaignCreatedAction({
          groupId: newCampaign.whatsAppGroupId,
          campaignName: newCampaign.name,
        }).then(response => {
          if (response.success) {
            toast({ title: "WhatsApp Group Notified", description: `Message sent to group ${newCampaign.whatsAppGroupId}. (Message ID: ${response.messageId})`, variant: "default" });
          } else {
            toast({ title: "WhatsApp Notification Failed", description: response.error || "Could not notify the group. Please check group ID and bot setup.", variant: "destructive" });
          }
        }).catch(err => {
          console.error("Error calling notifyGroupCampaignCreatedAction:", err);
          toast({ title: "WhatsApp Notification Error", description: "An unexpected error occurred. The group may not have been notified.", variant: "destructive"})
        });
      }

      router.push(`/campaigns/${newCampaign.id}`);

    } catch (error: any) {
      console.error("Failed to create campaign:", error);
      toast({
        title: "Error Creating Campaign",
        description: error.message || "Failed to create campaign. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="w-full max-w-2xl mx-auto shadow-xl">
      <CardHeader>
        <CardTitle className="text-2xl text-primary">Start a New Campaign</CardTitle>
         <UiCardDescription>
          Complete the form below to launch your fundraising initiative. All information submitted is subject to our privacy policy and terms of service.
        </UiCardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Campaign Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Kibera Kids School Fund" {...field} />
                  </FormControl>
                  <FormDescription>
                    A catchy and descriptive name for your campaign.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Tell us more about your campaign's purpose and impact..."
                      className="resize-y min-h-[100px]"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="goalAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Goal Amount</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="e.g., 500000" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Currency</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select currency" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {currencies.map(curr => (
                          <SelectItem key={curr} value={curr}>{curr}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a category" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {categories.map(cat => (
                         <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="creatorName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Your Name / Organization Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Alice W. or Green Future NGO" {...field} />
                  </FormControl>
                  <FormDescription>This name will be publicly displayed as the campaign organizer.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="startDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Date</FormLabel>
                    <FormControl>
                      <Input 
                        type="date" {...field} 
                        value={field.value ? format(new Date(field.value), 'yyyy-MM-dd') : ""}
                        min={new Date().toLocaleDateString('en-CA')}
                      />
                    </FormControl>
                    <FormDescription>When the campaign will officially start. Defaults to today.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="endDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Optional: Campaign End Date</FormLabel>
                    <FormControl>
                      <Input 
                        type="date" {...field} 
                        value={field.value || ""}
                        min={watchStartDate ? new Date(new Date(watchStartDate).getTime() + 86400000).toLocaleDateString('en-CA') : new Date(Date.now() + 86400000).toLocaleDateString('en-CA')}
                      />
                    </FormControl>
                    <FormDescription>Leave blank if campaign is ongoing. Must be after start date.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
             <FormField
              control={form.control}
              name="coverImage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Optional: Cover Image URL</FormLabel>
                  <FormControl>
                    <Input type="url" placeholder="https://example.com/image.jpg" {...field} />
                  </FormControl>
                   <FormDescription>Link to an image for your campaign. If blank, a placeholder will be used.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="fxBufferPercentage"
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
                          value={field.value === undefined ? '' : field.value}
                          onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                        />
                    </div>
                  </FormControl>
                  <FormDescription>
                    Set a specific FX buffer for this campaign if it involves international donations (0-100).
                    If blank, the global default buffer will be used.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="isGroupOnly"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 shadow-sm">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      id="isGroupOnlyCampaign"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <Label htmlFor="isGroupOnlyCampaign" className="cursor-pointer">
                      This is a WhatsApp Group-Only Campaign
                    </Label>
                    <FormDescription>
                      Primary interactions and updates for this campaign will be managed within a specific WhatsApp group. Providing a Group ID or Invite Link is highly recommended.
                    </FormDescription>
                     <FormMessage /> 
                  </div>
                </FormItem>
              )}
            />

            {watchIsGroupOnly && (
              <>
                <FormField
                  control={form.control}
                  name="whatsAppGroupId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>WhatsApp Group ID (Recommended for notifications)</FormLabel>
                      <FormControl>
                        <Input placeholder="Enter WhatsApp Group ID (e.g., A1B2C3D4E5@us.whatsgroups.com)" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormDescription>
                        The unique ID of the WhatsApp group. Used for sending automated notifications about this campaign to the group.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="whatsAppGroupInviteLink"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>WhatsApp Group Invite Link (Recommended)</FormLabel>
                      <FormControl>
                        <div className="flex items-center gap-2">
                           <LinkIcon className="h-5 w-5 text-muted-foreground" />
                           <Input type="url" placeholder="https://chat.whatsapp.com/yourgroupinvite" {...field} value={field.value ?? ""} />
                        </div>
                      </FormControl>
                      <FormDescription>
                        A direct link for users to join the WhatsApp group associated with this campaign.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                 <FormField
                  control={form.control}
                  name="sendDonationUpdatesToGroup"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-3 shadow-sm bg-muted/30">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          id="sendDonationUpdatesToGroup"
                          disabled={!watchIsGroupOnly || !form.getValues("whatsAppGroupId")}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <Label htmlFor="sendDonationUpdatesToGroup" className="font-medium cursor-pointer">
                          Send real-time donation updates to the WhatsApp group <MessageSquareText className="inline h-4 w-4 ml-1 text-primary"/>
                        </Label>
                        <FormDescription>
                          If checked, a message announcing each successful donation (e.g., "Frank donated 300 KES!") will be sent to the linked group. Requires a Group ID.
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />
              </>
            )}

            <FormField
              control={form.control}
              name="allowsRecurringDonations"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 shadow-sm">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      id="allowsRecurringDonations"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <Label htmlFor="allowsRecurringDonations" className="cursor-pointer">
                      Allow Recurring Donations <RefreshCwIcon className="inline h-4 w-4 ml-1 text-primary"/>
                    </Label>
                    <FormDescription>
                      Enable donors to set up automatic weekly or monthly contributions for this campaign.
                    </FormDescription>
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="agreedToTerms"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 shadow-sm">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      id="agreedToTerms"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <Label htmlFor="agreedToTerms" className="cursor-pointer">
                      I agree to the Kipochi <NextLink href="/terms" className="underline hover:text-primary">Terms of Service</NextLink> and <NextLink href="/privacy" className="underline hover:text-primary">Privacy Policy</NextLink>.
                    </Label>
                    <FormDescription>
                     You must agree to our terms and conditions before creating a campaign.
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
                  The information you provide will be used to create and manage your fundraising campaign. We are committed to protecting your data and use secure measures, including encryption for sensitive information. For more details, please review our Privacy Policy.
                </AlertDescription>
            </Alert>
            
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating Campaign...
                </>
              ) : (
                "Create Campaign"
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}