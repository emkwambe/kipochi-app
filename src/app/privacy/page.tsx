// src/app/privacy/page.tsx
// Removed AppLayout import
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { UserProfile } from '@/lib/types'; // Added UserProfile

interface PrivacyPolicyPageProps { // Added for currentUser
  currentUser?: UserProfile | null;
}

export default function PrivacyPolicyPage({ currentUser }: PrivacyPolicyPageProps) {
  return (
    // AppLayout removed
    <>
      <PageHeader title="Privacy Policy" />
      <main className="flex-1 p-4 md:p-6">
        <Card className="max-w-3xl mx-auto">
          <CardHeader>
            <CardTitle className="text-2xl">Kipochi Privacy Policy</CardTitle>
            <CardDescription>Last Updated: {new Date().toLocaleDateString()}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 prose dark:prose-invert">
            <p>
              Welcome to Kipochi! This Privacy Policy explains how we collect, use, disclose, and
              safeguard your information when you use our fundraising platform. Please read this
              privacy policy carefully. If you do not agree with the terms of this privacy policy,
              please do not access the application.
            </p>

            <h2 className="text-xl font-semibold">1. Information We Collect</h2>
            <p>
              We may collect information about you in a variety of ways. The information we may
              collect on the Site includes:
            </p>
            <ul className="list-disc pl-6">
              <li>
                <strong>Personal Data:</strong> Personally identifiable information (PII), such as your
                name, WhatsApp number (PII), email address (PII), and demographic information, that you
                voluntarily give to us when you register with the Site or when you choose to
                participate in various activities related to the Site, such as online chat and
                message boards.
              </li>
              <li>
                <strong>Financial Data:</strong> Financial information, such as data related to
                your payment method (e.g. M-Pesa transaction details for reconciliation, but not
                full payment credentials which are handled by payment processors) that we may
                collect when you donate to a campaign. We store only very limited, if any,
                financial information. Otherwise, all financial information is stored by our
                payment processors. Transaction IDs and amounts are stored for auditing and reporting.
              </li>
              <li>
                <strong>Derivative Data:</strong> Information our servers automatically collect
                when you access the Site, such as your IP address, your browser type, your
                operating system, your access times, and the pages you have viewed directly before
                and after accessing the Site. (This is standard for most web applications).
              </li>
            </ul>

            <h2 className="text-xl font-semibold">2. Use of Your Information</h2>
            <p>
              Having accurate information about you permits us to provide you with a smooth,
              efficient, and customized experience. Specifically, we may use information
              collected about you via the Site to:
            </p>
            <ul className="list-disc pl-6">
              <li>Create and manage your account.</li>
              <li>Process your donations and manage fundraising campaigns.</li>
              <li>Send you a confirmation email or WhatsApp message for your donation.</li>
              <li>Generate receipts for donations.</li>
              <li>Notify you of updates to campaigns you are involved with.</li>
              <li>Monitor and analyze usage and trends to improve your experience with the Site.</li>
              <li>Prevent fraudulent transactions, monitor against theft, and protect against criminal activity. This may include basic Anti-Money Laundering (AML) checks on transaction patterns.</li>
            </ul>

            <h2 className="text-xl font-semibold">3. Disclosure of Your Information</h2>
            <p>
              We may share information we have collected about you in certain situations. Your
              information may be disclosed as follows:
            </p>
            <ul className="list-disc pl-6">
              <li>
                <strong>By Law or to Protect Rights:</strong> If we believe the release of
                information about you is necessary to respond to legal process, to investigate or
                remedy potential violations of our policies, or to protect the rights, property,
                and safety of others, we may share your information as permitted or required by
                any applicable law, rule, or regulation.
              </li>
              <li>
                <strong>Third-Party Service Providers:</strong> We may share your information with
                third parties that perform services for us or on our behalf, including payment
                processing, data analysis, email delivery, hosting services, customer service, and
                marketing assistance.
              </li>
               <li>
                <strong>Campaign Organizers:</strong> If you donate to a campaign, we may share your name (as provided during donation) and donation amount with the campaign organizer for their records and acknowledgement. Your direct contact information (email/phone) is not shared with organizers unless you explicitly consent or it's part of a group campaign where your WhatsApp ID is inherently visible.
              </li>
            </ul>

            <h2 className="text-xl font-semibold">4. Security of Your Information</h2>
            <p>
              We use administrative, technical, and physical security measures to help protect
              your personal information. This includes encryption for sensitive data both in transit (HTTPS)
              and at rest (for critical data like password hashes, though full database encryption depends on the underlying infrastructure).
              Access to data is controlled via Role-Based Access Control (RBAC).
              While we have taken reasonable steps to secure the
              personal information you provide to us, please be aware that despite our efforts, no
              security measures are perfect or impenetrable, and no method of data transmission
              can be guaranteed against any interception or other type of misuse.
            </p>
            
            <h2 className="text-xl font-semibold">5. Data Retention</h2>
            <p>
              We will retain your personal information only for as long as is necessary for the purposes set out in this Privacy Policy.
              We will retain and use your information to the extent necessary to comply with our legal obligations (for example, if we are required to retain your data to comply with applicable laws, such as financial record-keeping requirements), resolve disputes, and enforce our legal agreements and policies.
              Transaction data related to donations may be kept for longer periods as required by financial regulations for auditing purposes. You can request the deletion of your account and associated personal data, subject to these legal and operational requirements.
            </p>

            <h2 className="text-xl font-semibold">6. Policy for Children</h2>
            <p>
              We do not knowingly solicit information from or market to children under the age of 13.
              If you become aware of any data we have collected from children under age 13, please
              contact us using the contact information provided below.
            </p>

            <h2 className="text-xl font-semibold">7. Changes to This Privacy Policy</h2>
            <p>
              We may update this Privacy Policy from time to time in order to reflect, for example,
              changes to our practices or for other operational, legal or regulatory reasons. We will
              notify you of any changes by posting the new Privacy Policy on this page.
            </p>

            <h2 className="text-xl font-semibold">8. Contact Us</h2>
            <p>
              If you have questions or comments about this Privacy Policy, please contact us at:
              privacy@kipochi.app (This is a placeholder email).
            </p>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
