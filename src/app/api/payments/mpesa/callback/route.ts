// src/app/api/payments/mpesa/callback/route.ts
// Safaricom posts the STK push result to this URL
// Set MPESA_CALLBACK_URL=https://yourdomain.com/api/payments/mpesa/callback

import { NextRequest, NextResponse } from 'next/server';
import { campaignService } from '@/services/campaignService';
import { auditService } from '@/services/auditService';
import prisma from '@/lib/prisma';

export async function POST(req: NextRequest) {
  let body: any;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  }

  // ── Parse Daraja callback ────────────────────────────────────────────────────
  const callback = body?.Body?.stkCallback;
  if (!callback) {
    console.warn('[MPESA_CALLBACK] Invalid payload — missing Body.stkCallback');
    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  }

  const {
    MerchantRequestID: merchantRequestId,
    CheckoutRequestID: checkoutRequestId,
    ResultCode:        resultCode,
    ResultDesc:        resultDesc,
    CallbackMetadata:  metadata,
  } = callback;

  console.log(`[MPESA_CALLBACK] Received — CheckoutRequestID: ${checkoutRequestId}, ResultCode: ${resultCode}`);

  // ── Find the matching donation by transactionId (= CheckoutRequestID) ───────
  // The mpesaAdapter sets transactionId = CheckoutRequestID on STK push initiation
  const donation = await prisma.donation.findFirst({
    where: { paymentReference: checkoutRequestId },
  }).catch(() => null);

  // Also try matching by paymentGatewayReference (MerchantRequestID)
  const donationByMerchant = !donation
    ? await prisma.donation.findFirst({
        where: { paymentGatewayReference: merchantRequestId },
      }).catch(() => null)
    : null;

  const targetDonation = donation ?? donationByMerchant;

  if (!targetDonation) {
    console.warn(`[MPESA_CALLBACK] No donation found for CheckoutRequestID: ${checkoutRequestId}`);
    // Still return 200 — Safaricom will retry on non-200
    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  }

  // Guard: already processed
  if (targetDonation.status !== 'PENDING') {
    console.log(`[MPESA_CALLBACK] Donation ${targetDonation.id} already processed with status: ${targetDonation.status}`);
    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Already processed' });
  }

  const isSuccess = Number(resultCode) === 0;

  if (isSuccess && metadata?.Item) {
    // ── Extract metadata from successful callback ─────────────────────────────
    const items: Array<{ Name: string; Value: any }> = metadata.Item;
    const get = (name: string) => items.find(i => i.Name === name)?.Value;

    const mpesaCode     = String(get('MpesaReceiptNumber') ?? '');
    const confirmedAmt  = Number(get('Amount') ?? targetDonation.amount);

    // ── Update donation to SUCCEEDED ─────────────────────────────────────────
    await prisma.donation.update({
      where: { id: targetDonation.id },
      data: {
        status:                'SUCCEEDED',
        paymentReference:      mpesaCode,       // M-Pesa receipt number
        netAmount:             confirmedAmt,
        updatedAt:             new Date(),
      },
    });

    // ── Update campaign currentAmount ─────────────────────────────────────────
    await prisma.campaign.update({
      where: { id: targetDonation.campaignId },
      data: {
        currentAmount: { increment: confirmedAmt },
        updatedAt:     new Date(),
      },
    });

    await auditService.log({
      action:   'MPESA_CALLBACK_SUCCESS',
      entity:   'Donation',
      entityId: targetDonation.id,
      details:  { mpesaCode, confirmedAmt, checkoutRequestId },
      status:   'SUCCESS',
    });

    console.log(`[MPESA_CALLBACK_SUCCESS] Donation ${targetDonation.id} confirmed — M-Pesa code: ${mpesaCode}`);

  } else {
    // ── Update donation to FAILED ─────────────────────────────────────────────
    await prisma.donation.update({
      where: { id: targetDonation.id },
      data: {
        status:    'FAILED',
        updatedAt: new Date(),
      },
    });

    await auditService.log({
      action:   'MPESA_CALLBACK_FAILURE',
      entity:   'Donation',
      entityId: targetDonation.id,
      details:  { resultCode, resultDesc, checkoutRequestId },
      status:   'FAILURE',
    });

    console.warn(`[MPESA_CALLBACK_FAILURE] Donation ${targetDonation.id} failed — ${resultDesc}`);
  }

  // Always return 200 to Safaricom
  return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
}
