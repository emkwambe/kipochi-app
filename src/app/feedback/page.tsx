// src/app/feedback/page.tsx
// Removed AppLayout import
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mail, MessageSquareText } from 'lucide-react';
import type { UserProfile } from '@/lib/types'; // Added UserProfile

interface FeedbackPageProps { // Added for currentUser
  currentUser?: UserProfile | null;
}

export default function FeedbackPage({ currentUser }: FeedbackPageProps) {
  return (
    // AppLayout removed
    <>
      <PageHeader title="Provide Feedback" />
      <main className="flex-1 p-4 md:p-6">
        <Card className="max-w-2xl mx-auto shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl text-primary flex items-center gap-2">
              <MessageSquareText className="h-7 w-7" /> We Value Your Feedback!
            </CardTitle>
            <CardDescription>
              Your thoughts and suggestions are important to us. They help us improve Kipochi and make it better for everyone.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <section>
              <h2 className="text-xl font-semibold mb-2 text-secondary">How to Share Your Feedback</h2>
              <p className="text-muted-foreground mb-4">
                We appreciate you taking the time to share your experience. Here are the best ways to get in touch:
              </p>
              <div className="flex items-center gap-3 p-4 border rounded-md bg-muted/50">
                <Mail className="h-6 w-6 text-primary" />
                <div>
                  <h3 className="font-medium">Email Us</h3>
                  <p className="text-sm text-muted-foreground">
                    For detailed feedback, bug reports, or feature requests, please email us at:
                  </p>
                  <a href="mailto:feedback@kipochi.app" className="text-primary hover:underline font-semibold">
                    feedback@kipochi.app
                  </a>
                  <p className="text-xs text-muted-foreground mt-1">
                    (Please note: This is a placeholder email for demonstration purposes.)
                  </p>
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold mb-2 text-secondary">What to Include</h2>
              <p className="text-muted-foreground mb-2">
                To help us understand your feedback better, please consider including:
              </p>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground pl-4">
                <li>A clear description of your feedback or the issue you encountered.</li>
                <li>Steps to reproduce the issue (if it's a bug).</li>
                <li>The page or feature you were using (e.g., "Campaign Creation Form", "Donation Page for X Campaign").</li>
                <li>Any suggestions you have for improvement.</li>
                <li>Screenshots or screen recordings can be very helpful if applicable.</li>
              </ul>
            </section>

            <p className="text-center text-muted-foreground pt-4">
              Thank you for helping us build a better Kipochi!
            </p>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
