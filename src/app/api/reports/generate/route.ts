// src/app/api/reports/generate/route.ts
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getCurrentUserWithRole } from '@/lib/auth';
import { getAllCampaignsService, getCampaignByIdService } from '@/services/campaignService';
import type { Campaign, Donation } from '@/lib/types';
import { format, parseISO, isValid } from 'date-fns';

const logAuditApi = (
  actorId: string | null,
  actorRole: string,
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'INITIATED',
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorId: actorId || 'anonymous_or_system_api',
    actorRole,
    action: `REPORT_SERVICE_API_${action}`,
    status,
    details,
    apiEndpoint: '/api/reports/generate',
  };
  console.info(`[AUDIT_TRAIL_API] ${JSON.stringify(logEntry)}`);
};

const ReportQuerySchema = z.object({
  format: z.enum(['csv', 'pdf']),
  reportType: z.enum(['donations', 'campaigns_summary']),
  campaignId: z.string().optional(),
  startDate: z.string().optional().refine(val => !val || isValid(parseISO(val)), { message: "Invalid start date format" }),
  endDate: z.string().optional().refine(val => !val || isValid(parseISO(val)), { message: "Invalid end date format" }),
});

function escapeCsvValue(value: any): string {
  if (value === null || typeof value === 'undefined') {
    return '';
  }
  const stringValue = String(value);
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

function donationsToCsv(donations: Donation[], campaigns: Campaign[]): string {
  const campaignMap = new Map(campaigns.map(c => [c.id, c.name]));
  const headers = [
    "Donation ID", "Campaign ID", "Campaign Name", "Donor Name", "Donation Date",
    "Gross Amount", "Fees", "Net Amount", "Currency", "Payment Method", "Status",
    "Transaction ID", "Gateway Ref", "Recurring Frequency", "Next Recurring Date"
  ];
  const rows = donations.map(donation => [
    escapeCsvValue(donation.id),
    escapeCsvValue(donation.campaignId),
    escapeCsvValue(campaignMap.get(donation.campaignId) || donation.campaignId),
    escapeCsvValue(donation.donorName),
    escapeCsvValue(isValid(parseISO(donation.date)) ? format(parseISO(donation.date), 'yyyy-MM-dd HH:mm:ss') : donation.date),
    escapeCsvValue(donation.amount),
    escapeCsvValue(donation.fees || 0),
    escapeCsvValue(donation.netAmount !== undefined ? donation.netAmount : (donation.amount - (donation.fees || 0))),
    escapeCsvValue(donation.currency || "KES"),
    escapeCsvValue(donation.paymentMethod),
    escapeCsvValue(donation.status || "N/A"),
    escapeCsvValue(donation.transactionId),
    escapeCsvValue(donation.paymentGatewayReference || "N/A"),
    escapeCsvValue(donation.recurringDetails?.frequency || "N/A"),
    escapeCsvValue(donation.recurringDetails?.nextDonationDate && isValid(parseISO(donation.recurringDetails.nextDonationDate)) ? format(parseISO(donation.recurringDetails.nextDonationDate), 'yyyy-MM-dd') : "N/A"),
  ].join(','));
  return [headers.join(','), ...rows].join('\n');
}

function campaignsSummaryToCsv(campaigns: Campaign[]): string {
  const headers = [
    "Campaign ID", "Campaign Name", "Status", "Start Date", "End Date",
    "Goal Amount", "Current Amount Raised (Net)", "Total Donations Count", "Currency", "Category", "Creator Name"
  ];
  const rows = campaigns.map(campaign => [
    escapeCsvValue(campaign.id),
    escapeCsvValue(campaign.name),
    escapeCsvValue(campaign.status || "N/A"),
    escapeCsvValue(isValid(parseISO(campaign.startDate)) ? format(parseISO(campaign.startDate), 'yyyy-MM-dd') : campaign.startDate),
    escapeCsvValue(campaign.endDate && isValid(parseISO(campaign.endDate)) ? format(parseISO(campaign.endDate), 'yyyy-MM-dd') : "N/A"),
    escapeCsvValue(campaign.goalAmount),
    escapeCsvValue(campaign.currentAmount),
    escapeCsvValue(campaign.donations.filter(d => d.status === 'succeeded').length),
    escapeCsvValue(campaign.currency || "KES"),
    escapeCsvValue(campaign.category || "N/A"),
    escapeCsvValue(campaign.creatorName),
  ].join(','));
  return [headers.join(','), ...rows].join('\n');
}

/**
 * @openapi
 * /api/reports/generate:
 *   get:
 *     summary: Generate reports for donations or campaign summaries.
 *     description: Creates reports in CSV or PDF format. Admins can access all data, organizers access their own campaigns. PDF generation is currently simulated.
 *     tags:
 *       - Reports
 *     parameters:
 *       - name: format
 *         in: query
 *         required: true
 *         description: The desired format of the report.
 *         schema:
 *           type: string
 *           enum: [csv, pdf]
 *       - name: reportType
 *         in: query
 *         required: true
 *         description: The type of report to generate.
 *         schema:
 *           type: string
 *           enum: [donations, campaigns_summary]
 *       - name: campaignId
 *         in: query
 *         required: false
 *         description: The ID of a specific campaign to report on. If omitted, reports on all accessible campaigns.
 *         schema:
 *           type: string
 *       - name: startDate
 *         in: query
 *         required: false
 *         description: The start date for filtering data (YYYY-MM-DD).
 *         schema:
 *           type: string
 *           format: date
 *       - name: endDate
 *         in: query
 *         required: false
 *         description: The end date for filtering data (YYYY-MM-DD).
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       '200':
 *         description: Report generated successfully. Content-Type varies by format.
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               description: CSV content for the requested report.
 *             example: |-
 *               Donation ID,Campaign ID,Campaign Name,Donor Name,...
 *               don-xyz,camp-123,School Drive,John Doe,...
 *           application/json: # Used for PDF simulation response
 *             schema:
 *               $ref: '#/components/schemas/ReportGenerationPDFSimulatedResponse'
 *       '400':
 *         description: Invalid query parameters.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '401':
 *         description: Unauthorized. User not logged in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '403':
 *         description: Forbidden. User does not have permission.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: Campaign not found (if campaignId provided).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Server error during report generation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function GET(request: NextRequest) {
  const { user, role } = await getCurrentUserWithRole();
  logAuditApi(user?.id || null, role, 'GENERATE_REPORT_ATTEMPT', 'INITIATED');

  if (!user || (role !== 'admin' && role !== 'organizer')) {
    logAuditApi(user?.id || null, role, 'GENERATE_REPORT', 'FAILURE', { reason: 'Unauthorized' });
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 403 });
  }

  const queryParams = Object.fromEntries(request.nextUrl.searchParams.entries());
  const validationResult = ReportQuerySchema.safeParse(queryParams);

  if (!validationResult.success) {
    const errorDetails = validationResult.error.flatten().fieldErrors;
    logAudit(user.id, role, 'GENERATE_REPORT', 'FAILURE', { reason: 'Validation failed', errors: errorDetails });
    return NextResponse.json({ success: false, error: 'Invalid query parameters.', details: errorDetails }, { status: 400 });
  }
  const { format: reportFormat, reportType, campaignId, startDate, endDate } = validationResult.data;

  try {
    let campaignsToProcess: Campaign[] = [];
    if (campaignId) {
      const campaign = await getCampaignByIdService(campaignId);
      if (campaign) {
        if (role === 'organizer' && campaign.creatorId !== user.id) {
          logAudit(user.id, role, 'GENERATE_REPORT', 'FAILURE', { reportType, campaignId, reason: 'Organizer access denied to this campaign' });
          return NextResponse.json({ success: false, error: 'Access denied to this campaign report.' }, { status: 403 });
        }
        campaignsToProcess = [campaign];
      } else {
        logAudit(user.id, role, 'GENERATE_REPORT', 'FAILURE', { reportType, campaignId, reason: 'Campaign not found' });
        return NextResponse.json({ success: false, error: 'Campaign not found.' }, { status: 404 });
      }
    } else {
      const allCampaigns = await getAllCampaignsService();
      if (role === 'organizer') {
        campaignsToProcess = allCampaigns.filter(c => c.creatorId === user.id);
      } else { // admin
        campaignsToProcess = allCampaigns;
      }
    }

    let filteredDonations: Donation[] = [];
    campaignsToProcess.forEach(campaign => {
      let donations = campaign.donations;
      if (startDate) {
        donations = donations.filter(d => parseISO(d.date) >= parseISO(startDate));
      }
      if (endDate) {
        donations = donations.filter(d => parseISO(d.date) <= parseISO(endDate));
      }
      filteredDonations.push(...donations.map(d => ({ ...d, campaignId: campaign.id }))); // ensure campaignId is present
    });


    if (reportFormat === 'csv') {
      let csvContent = '';
      let filename = `kipochi_report_${reportType}_${new Date().toISOString().split('T')[0]}.csv`;

      if (reportType === 'donations') {
        csvContent = donationsToCsv(filteredDonations, campaignsToProcess);
        filename = `kipochi_donations_${campaignId || 'all'}_${new Date().toISOString().split('T')[0]}.csv`;
      } else if (reportType === 'campaigns_summary') {
        csvContent = campaignsSummaryToCsv(campaignsToProcess);
         filename = `kipochi_campaigns_summary_${new Date().toISOString().split('T')[0]}.csv`;
      } else {
        logAudit(user.id, role, 'GENERATE_REPORT_CSV', 'FAILURE', { reportType, reason: 'Invalid report type for CSV' });
        return NextResponse.json({ success: false, error: 'Invalid report type for CSV.' }, { status: 400 });
      }

      logAudit(user.id, role, 'GENERATE_REPORT_CSV', 'SUCCESS', { reportType, campaignId });
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    } else if (reportFormat === 'pdf') {
      // PDF Generation Simulation
      // In a real app, you'd use a library like Puppeteer or pdf-lib here.
      // For this simulation, we'll just log the data that would be used.
      let pdfData: any;
      if (reportType === 'donations') {
        pdfData = { reportTitle: "Donations Report", data: filteredDonations.map(d => ({ ...d, campaignName: campaignsToProcess.find(c => c.id === d.campaignId)?.name })) };
      } else if (reportType === 'campaigns_summary') {
        pdfData = { reportTitle: "Campaigns Summary Report", data: campaignsToProcess };
      } else {
        logAudit(user.id, role, 'GENERATE_REPORT_PDF', 'FAILURE', { reportType, reason: 'Invalid report type for PDF' });
        return NextResponse.json({ success: false, error: 'Invalid report type for PDF.' }, { status: 400 });
      }

      console.log(`[REPORT_SERVICE_INFO] PDF Generation Simulated for ${reportType}. Data:`, JSON.stringify(pdfData, null, 2).substring(0, 500) + "...");
      logAudit(user.id, role, 'GENERATE_REPORT_PDF', 'SUCCESS', { reportType, campaignId, note: 'PDF generation simulated' });
      return NextResponse.json({
        success: true,
        message: 'PDF generation is simulated. Report data logged to server console.',
        reportType,
        filterCampaignId: campaignId,
        filterStartDate: startDate,
        filterEndDate: endDate,
        simulatedDataItemsCount: pdfData.data.length,
      }, { status: 200 });
    }

  } catch (error: any) {
    logAuditApi(user.id, role, 'GENERATE_REPORT', 'FAILURE', { reportType, campaignId, reason: 'Server error', error: error.message, stack: error.stack });
    // In a production system, this error would trigger an alert via a monitoring system.
    return NextResponse.json({ success: false, error: `Server error: ${error.message}` }, { status: 500 });
  }
}
