// src/app/terms/page.tsx
// Removed AppLayout import
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { UserProfile } from '@/lib/types'; // Added UserProfile

interface TermsOfServicePageProps { // Added for currentUser
  currentUser?: UserProfile | null;
}

export default function TermsOfServicePage({ currentUser }: TermsOfServicePageProps) {
  return (
    // AppLayout removed
    <>
      <PageHeader title="Terms of Service" />
      <main className="flex-1 p-4 md:p-6">
        <Card className="max-w-3xl mx-auto">
          <CardHeader>
            <CardTitle className="text-2xl">Kipochi Terms of Service</CardTitle>
            <CardDescription>Last Updated: {new Date().toLocaleDateString()}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 prose dark:prose-invert">
            <p>
              Welcome to Kipochi! These Terms of Service ("Terms") govern your access to and use
              of the Kipochi fundraising platform, including any content, functionality, and
              services offered on or through our application (the "Service"). Please read these
              Terms carefully before you start to use the Service.
            </p>

            <h2 className="text-xl font-semibold">1. Acceptance of Terms</h2>
            <p>
              By using the Service, you accept and agree to be bound and abide by these Terms and
              our Privacy Policy, found at [Link to Privacy Policy], incorporated herein by
              reference. If you do not want to agree to these Terms or the Privacy Policy, you
              must not access or use the Service.
            </p>

            <h2 className="text-xl font-semibold">2. Changes to Terms</h2>
            <p>
              We may revise and update these Terms from time to time in our sole discretion. All
              changes are effective immediately when we post them. Your continued use of the
              Service following the posting of revised Terms means that you accept and agree to
              the changes.
            </p>

            <h2 className="text-xl font-semibold">3. Accessing the Service and Account Security</h2>
            <p>
              We reserve the right to withdraw or amend this Service, and any service or material
              we provide on the Service, in our sole discretion without notice. We will not be
              liable if for any reason all or any part of the Service is unavailable at any time
              or for any period.
            </p>
            <p>
              To access the Service or some of the resources it offers, you may be asked to provide
              certain registration details or other information. It is a condition of your use of
              the Service that all the information you provide on the Service is correct, current,
              and complete.
            </p>

            <h2 className="text-xl font-semibold">4. User Responsibilities</h2>
            <ul className="list-disc pl-6">
              <li>
                <strong>Campaign Organizers:</strong> You are responsible for the accuracy and
                legality of the information provided for your campaigns. You agree to use the
                funds raised solely for the stated purpose of the campaign. You must comply with
                all applicable laws and regulations regarding fundraising and financial
                solicitation.
              </li>
              <li>
                <strong>Donors:</strong> Donations are made voluntarily. Kipochi is a platform
                provider and does not guarantee that campaigns will achieve their goals or that
                funds will be used as stated by the campaign organizer. We encourage donors to do
                their due diligence before making a donation. All donations are processed through
                third-party payment processors and are subject to their terms and conditions.
                Kipochi is not responsible for any payment processing errors or fees.
              </li>
              <li>
                <strong>All Users:</strong> You agree not to use the Service for any unlawful
                purpose or in any way that could harm, disable, overburden, or impair the
                Service.
              </li>
            </ul>
            
            <h2 className="text-xl font-semibold">5. Intellectual Property Rights</h2>
            <p>
              The Service and its entire contents, features, and functionality (including but not
              limited to all information, software, text, displays, images, video, and audio, and
              the design, selection, and arrangement thereof) are owned by Kipochi, its
              licensors, or other providers of such material and are protected by international
              copyright, trademark, patent, trade secret, and other intellectual property or
              proprietary rights laws.
            </p>

            <h2 className="text-xl font-semibold">6. Disclaimer of Warranties</h2>
            <p>
              YOUR USE OF THE SERVICE, ITS CONTENT, AND ANY SERVICES OR ITEMS OBTAINED THROUGH THE
              SERVICE IS AT YOUR OWN RISK. THE SERVICE, ITS CONTENT, AND ANY SERVICES OR ITEMS
              OBTAINED THROUGH THE SERVICE ARE PROVIDED ON AN "AS IS" AND "AS AVAILABLE" BASIS,
              WITHOUT ANY WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED.
            </p>

            <h2 className="text-xl font-semibold">7. Limitation on Liability</h2>
            <p>
              TO THE FULLEST EXTENT PROVIDED BY LAW, IN NO EVENT WILL KIPOCHI, ITS AFFILIATES, OR
              THEIR LICENSORS, SERVICE PROVIDERS, EMPLOYEES, AGENTS, OFFICERS, OR DIRECTORS BE
              LIABLE FOR DAMAGES OF ANY KIND, UNDER ANY LEGAL THEORY, ARISING OUT OF OR IN
              CONNECTION WITH YOUR USE, OR INABILITY TO USE, THE SERVICE.
            </p>

            <h2 className="text-xl font-semibold">8. Governing Law and Jurisdiction</h2>
            <p>
              All matters relating to the Service and these Terms, and any dispute or claim
              arising therefrom or related thereto, shall be governed by and construed in
              accordance with the internal laws of [Specify Jurisdiction, e.g., Kenya] without
              giving effect to any choice or conflict of law provision or rule.
            </p>

            <h2 className="text-xl font-semibold">9. Contact Information</h2>
            <p>
              To ask questions or comment about these Terms of Service, contact us at:
              support@kipochi.app (This is a placeholder email).
            </p>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
