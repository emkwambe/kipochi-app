// src/services/paymentRails/mpesaAdapter.ts
// Real Daraja API v2 STK Push integration
// Replaces the simulation with actual M-Pesa payment initiation

'use server';

import type { RailAdapter, PaymentInitiationDetails, RailPaymentResult } from './types';

// ─── Constants ────────────────────────────────────────────────────────────────
const MPESA_FEE_PERCENTAGE = 0.015; // 1.5% — update when you have real fee schedule
const STK_TIMEOUT_SECONDS  = 60;    // Safaricom STK push expires after 60s

// ─── Token Cache ──────────────────────────────────────────────────────────────
// In-module cache — persists across requests in the same serverless instance
interface TokenCache {
  access_token: string;
  expires_at:   number; // Unix ms
}
let _tokenCache: TokenCache | null = null;

async function getDarajaToken(): Promise<string> {
  const now = Date.now();

  // Return cached token if still valid (60s buffer)
  if (_tokenCache && _tokenCache.expires_at > now + 60_000) {
    return _tokenCache.access_token;
  }

  const env     = process.env.MPESA_ENVIRONMENT === 'production' ? 'production' : 'sandbox';
  const baseUrl = env === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

  const consumerKey    = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;

  if (!consumerKey || !consumerSecret) {
    throw new Error('MPESA_CONSUMER_KEY and MPESA_CONSUMER_SECRET must be set in environment variables.');
  }

  const credentials = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');

  const res = await fetch(
    `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method:  'GET',
      headers: { Authorization: `Basic ${credentials}` },
      cache:   'no-store',
    }
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Daraja OAuth failed: ${res.status} — ${body}`);
  }

  const data = await res.json();

  _tokenCache = {
    access_token: data.access_token,
    expires_at:   now + parseInt(data.expires_in, 10) * 1000,
  };

  return _tokenCache.access_token;
}

// ─── Phone Normalization ──────────────────────────────────────────────────────
function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0')   && digits.length === 10) return `254${digits.slice(1)}`;
  if (digits.startsWith('7')   && digits.length === 9)  return `254${digits}`;
  if (digits.startsWith('1')   && digits.length === 9)  return `254${digits}`;
  throw new Error(`Cannot normalize phone number: ${phone}. Use format 07XXXXXXXX or +254XXXXXXXXX`);
}

// ─── Timestamp for Daraja ─────────────────────────────────────────────────────
function getDarajaTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    now.getFullYear().toString() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds())
  );
}

// ─── STK Push ─────────────────────────────────────────────────────────────────
async function initiateStkPush(
  details: PaymentInitiationDetails
): Promise<RailPaymentResult> {

  // ── Validate required env vars ─────────────────────────────────────────────
  const shortcode   = process.env.MPESA_SHORTCODE;
  const passkey     = process.env.MPESA_PASSKEY;
  const callbackUrl = process.env.MPESA_CALLBACK_URL;

  if (!shortcode || !passkey || !callbackUrl) {
    console.error('[MPESA_ADAPTER_ERROR] Missing required env vars: MPESA_SHORTCODE, MPESA_PASSKEY, MPESA_CALLBACK_URL');
    return {
      success:                false,
      transactionId:          null,
      paymentGatewayReference: null,
      message:                'M-Pesa is not configured. Please contact support.',
      fees:                   null,
      error:                  'Missing M-Pesa configuration.',
    };
  }

  // ── Validate phone number ──────────────────────────────────────────────────
  if (!details.phoneNumber) {
    return {
      success:                false,
      transactionId:          null,
      paymentGatewayReference: null,
      message:                'Phone number is required for M-Pesa payments.',
      fees:                   null,
      error:                  'MISSING_PHONE_NUMBER',
    };
  }

  let phone: string;
  try {
    phone = normalizePhone(details.phoneNumber);
  } catch (err: any) {
    return {
      success:                false,
      transactionId:          null,
      paymentGatewayReference: null,
      message:                err.message,
      fees:                   null,
      error:                  'INVALID_PHONE_NUMBER',
    };
  }

  // ── Build STK push payload ─────────────────────────────────────────────────
  const timestamp = getDarajaTimestamp();
  const password  = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
  const amount    = Math.round(details.amount); // Daraja requires integer

  // Account reference: max 12 chars, no spaces
  const accountRef = details.kipochiTransactionId.slice(-12).replace(/\s/g, '');
  // Transaction desc: max 13 chars
  const txDesc     = details.campaignName.slice(0, 13);

  const env     = process.env.MPESA_ENVIRONMENT === 'production' ? 'production' : 'sandbox';
  const baseUrl = env === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

  console.log(`[MPESA_ADAPTER_INFO] Initiating STK push — KipochiTX: ${details.kipochiTransactionId}, Amount: ${amount} ${details.currency}, Phone: ${phone.slice(0, 6)}***`);

  try {
    const token = await getDarajaToken();

    const stkBody = {
      BusinessShortCode: shortcode,
      Password:          password,
      Timestamp:         timestamp,
      TransactionType:   'CustomerPayBillOnline',
      Amount:            amount,
      PartyA:            phone,
      PartyB:            shortcode,
      PhoneNumber:       phone,
      CallBackURL:       callbackUrl,
      AccountReference:  accountRef,
      TransactionDesc:   txDesc,
    };

    const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method:  'POST',
      headers: {
        Authorization:  `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body:  JSON.stringify(stkBody),
      cache: 'no-store',
    });

    const stkData = await stkRes.json();

    // ── Daraja success: ResponseCode === '0' ─────────────────────────────────
    if (stkRes.ok && stkData.ResponseCode === '0') {
      const fees = Math.round(amount * MPESA_FEE_PERCENTAGE * 100) / 100;

      console.log(`[MPESA_ADAPTER_SUCCESS] STK push sent — CheckoutRequestID: ${stkData.CheckoutRequestID}`);

      return {
        success:                true,
        transactionId:          stkData.CheckoutRequestID,   // Used to track via callback
        paymentGatewayReference: stkData.MerchantRequestID,
        message:                `M-Pesa payment prompt sent to your phone. Please enter your PIN to complete the donation of ${details.currency} ${amount}.`,
        fees,
        error:                  null,
      };
    }

    // ── Daraja error response ─────────────────────────────────────────────────
    const errorMsg = stkData.errorMessage
      ?? stkData.ResponseDescription
      ?? 'STK push request failed';

    console.warn(`[MPESA_ADAPTER_FAILURE] Daraja error — Code: ${stkData.ResponseCode ?? stkData.errorCode}, Message: ${errorMsg}`);

    return {
      success:                false,
      transactionId:          null,
      paymentGatewayReference: null,
      message:                `M-Pesa payment failed: ${errorMsg}`,
      fees:                   null,
      error:                  errorMsg,
    };

  } catch (err: any) {
    // ── Network or unexpected error ───────────────────────────────────────────
    console.error('[MPESA_ADAPTER_ERROR] Unexpected error during STK push:', err);

    return {
      success:                false,
      transactionId:          null,
      paymentGatewayReference: null,
      message:                'Unable to connect to M-Pesa. Please try again in a moment.',
      fees:                   null,
      error:                  err.message ?? 'NETWORK_ERROR',
    };
  }
}

// ─── Exported Adapter ─────────────────────────────────────────────────────────
export const initiatePayment: RailAdapter['initiatePayment'] = async (details) => {
  return initiateStkPush(details);
};
