// src/app/api/cron/send-reminders/route.ts
import { NextResponse, type NextRequest } from 'next/server';
import { campaignService } from '@/services/campaignService';
import { userService } from '@/services/userService';
import { sendReminderNotification } from '@/services/notificationService';
import { isPast, subDays } from 'date-fns';

const logCronAudit = (
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'STARTED' | 'NO_WORK',
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorType: 'cron_job',
    actorId: 'Cron/send-reminders',
    action: `CRON_JOB_${action}`,
    status,
    details,
  };
  console.info(`[AUDIT_TRAIL_CRON] ${JSON.stringify(logEntry)}`);
};

// In a real app, this endpoint would be protected by a secret token passed in the header
// or by IP whitelisting to prevent unauthorized execution.
// export const config = {
//   runtime: 'edge', // Or 'nodejs' depending on dependencies
// };

export async function GET(request: NextRequest) {
  logCronAudit('PLEDGE_REMINDER_JOB', 'STARTED');

  let remindersSent = 0;
  let pledgesChecked = 0;
  let errors = 0;

  try {
    const allCampaigns = await campaignService.getAll();
    const now = new Date();
    const reminderWindowStart = subDays(now, 1); // Remind for pledges due yesterday...
    const reminderWindowEnd = now; // ...up to today.

    for (const campaign of allCampaigns) {
      if (campaign.status !== 'active' || !campaign.pledges) continue;

      for (const pledge of campaign.pledges) {
        if (pledge.status !== 'pending') continue;
        pledgesChecked++;

        const expectedDate = pledge.expectedFulfilmentDate ? new Date(pledge.expectedFulfilmentDate) : null;
        
        // Logic: Send a reminder if the expected date is in the past and no reminder has been sent yet.
        if (expectedDate && isPast(expectedDate) && !pledge.reminderSentAt) {
            
            const user = await userService.getById(pledge.userId); // This assumes pledge.userId is a UserProfile ID
            if (!user?.phoneNumber) {
                logCronAudit('SEND_PLEDGE_REMINDER', 'FAILURE', { pledgeId: pledge.id, reason: 'User or phone number not found for pledge.' });
                errors++;
                continue;
            }

            try {
                await sendReminderNotification(
                    'pledge_due',
                    {
                        campaignName: campaign.name,
                        donorName: pledge.userName,
                        amount: pledge.amount,
                        currency: pledge.currency,
                        expectedFulfilmentDate: pledge.expectedFulfilmentDate,
                        campaignKeywordOrId: campaign.id, // Use campaign ID for GIVE command
                    },
                    { whatsapp: user.phoneNumber } // Send via WhatsApp
                );

                await campaignService.updatePledgeReminderSentTimestamp(pledge.id, new Date().toISOString());
                remindersSent++;
                logCronAudit('SEND_PLEDGE_REMINDER', 'SUCCESS', { pledgeId: pledge.id, userId: pledge.userId });

            } catch (reminderError: any) {
                errors++;
                logCronAudit('SEND_PLEDGE_REMINDER', 'FAILURE', { pledgeId: pledge.id, error: reminderError.message });
            }
        }
      }
    }

    const summary = {
      message: 'Cron job for pledge reminders executed.',
      checked: pledgesChecked,
      sent: remindersSent,
      errors,
    };
    logCronAudit('PLEDGE_REMINDER_JOB', 'SUCCESS', summary);
    return NextResponse.json(summary, { status: 200 });

  } catch (error: any) {
    logCronAudit('PLEDGE_REMINDER_JOB', 'FAILURE', { error: error.message, stack: error.stack });
    return NextResponse.json(
      { success: false, error: `Cron job failed: ${error.message}` },
      { status: 500 }
    );
  }
}
