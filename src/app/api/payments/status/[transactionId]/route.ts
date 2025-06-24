// src/app/api/payments/status/[transactionId]/route.ts
import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUserWithRole } from '@/lib/auth';
import { campaignService } from '@/services/campaignService';
import type { Donation } from '@/lib/types';

const logAuditApi = (
  actorId: string | null,
  actorRole: string,
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'NOT_FOUND',
  entityType?: string,
  entityId?: string,
  details?: object
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorId: actorId || 'anonymous_or_system_api',
    actorRole,
    action: `PAYMENT_ORCHESTRATOR_API_${action}`,
    status,
    entityType,
    entityId,
    details,
    apiEndpoint: '/api/payments/status',
  };
  console.info(`[AUDIT_TRAIL_API] ${JSON.stringify(logEntry)}`);
};

/**
 * @openapi
 * /api/payments/status/{transactionId}:
 *   get:
 *     summary: Get the status of a specific payment transaction.
 *     description: Retrieves details for a given transaction ID, including its status, amount, and payment method.
 *     tags:
 *       - Payments
 *     parameters:
 *       - name: transactionId
 *         in: path
 *         required: true
 *         description: The ID of the transaction to query (can be Kipochi's donation ID or the gateway's transaction ID).
 *         schema:
 *           type: string
 *     responses:
 *       '200':
 *         description: Transaction found and status returned.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaymentStatusResponse'
 *       '400':
 *         description: Transaction ID is required.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '403':
 *         description: Unauthorized to view this transaction status (if sensitive and user-tied).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '404':
 *         description: Transaction not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         description: Server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { transactionId: string } }
) {
  const { user, role } = await getCurrentUserWithRole();
  const transactionId = params.transactionId;

  logAuditApi(user?.id || null, role as string, 'GET_PAYMENT_STATUS_ATTEMPT', 'SUCCESS', 'payment_status_query', transactionId);

  if (!transactionId) {
    logAuditApi(user?.id || null, role as string, 'GET_PAYMENT_STATUS', 'FAILURE', 'payment_status_query', undefined, { reason: 'Missing transaction ID' });
    return NextResponse.json({ success: false, error: 'Transaction ID is required.' }, { status: 400 });
  }

  try {
    // This is a simplified way to find a transaction. In a real app, you'd have a dedicated TransactionService
    // that queries the Donation model directly.
    const campaigns = await campaignService.getAll();
    let foundDonation: Donation | undefined;

    for (const campaign of campaigns) {
      foundDonation = campaign.donations.find(d => d.transactionId === transactionId || d.id === transactionId);
      if (foundDonation) break;
    }

    if (foundDonation) {
      logAuditApi(user?.id || null, role as string, 'GET_PAYMENT_STATUS', 'SUCCESS', 'donation', transactionId, { status: foundDonation.status });
      return NextResponse.json({
        success: true,
        transactionId: foundDonation.transactionId,
        status: foundDonation.status,
        amount: foundDonation.amount,
        currency: foundDonation.currency,
        date: foundDonation.date,
        paymentMethod: foundDonation.paymentMethod,
        reconciliationStatus: foundDonation.reconciliationStatus,
      }, { status: 200 });
    } else {
      logAuditApi(user?.id || null, role as string, 'GET_PAYMENT_STATUS', 'NOT_FOUND', 'donation', transactionId, { reason: 'Transaction not found' });
      return NextResponse.json({ success: false, error: 'Transaction not found.' }, { status: 404 });
    }
  } catch (error: any) {
    logAuditApi(user?.id || null, role as string, 'GET_PAYMENT_STATUS', 'FAILURE', 'donation', transactionId, { reason: 'Server error', error: error.message });
    return NextResponse.json({ success: false, error: `Server error: ${error.message}` }, { status: 500 });
  }
}
