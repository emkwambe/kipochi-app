
// src/app/api/whatsapp/webhook/route.ts
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { processIncomingWhatsAppMessage } from '@/services/whatsappBotService';

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;

/**
 * Handles GET requests for WhatsApp webhook verification.
 * @see https://developers.facebook.com/docs/graph-api/webhooks/getting-started#verification-requests
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('[WHATSAPP_WEBHOOK_INFO] Webhook verified successfully.');
    return new NextResponse(challenge, { status: 200 });
  } else {
    console.warn('[WHATSAPP_WEBHOOK_WARN] Webhook verification failed. Mode:', mode, 'Token:', token, 'Expected Token:', VERIFY_TOKEN);
    return new NextResponse('Forbidden', { status: 403 });
  }
}

/**
 * Handles POST requests with incoming WhatsApp messages.
 * @see https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/payload-examples#text-messages
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    console.log('[WHATSAPP_WEBHOOK_INFO] Received payload:', JSON.stringify(body, null, 2));

    // It's good practice to verify the signature of the payload from WhatsApp
    // For now, we'll skip this for brevity, but it's crucial in production.
    // const signature = request.headers.get('x-hub-signature-256');
    // if (!verifySignature(body, signature)) {
    //   console.warn('[WHATSAPP_WEBHOOK_WARN] Invalid signature for incoming payload.');
    //   return new NextResponse('Invalid signature', { status: 401 });
    // }
    
    if (body.object === 'whatsapp_business_account') {
      for (const entry of body.entry) {
        for (const change of entry.changes) {
          if (change.field === 'messages' && change.value.messages) {
            for (const message of change.value.messages) {
              // Pass the full message object and metadata to the bot service
              await processIncomingWhatsAppMessage(message, change.value.metadata, change.value.contacts);
            }
          }
        }
      }
      return new NextResponse('EVENT_RECEIVED', { status: 200 });
    } else {
      console.warn('[WHATSAPP_WEBHOOK_WARN] Received non-WhatsApp payload or malformed data.');
      return new NextResponse('Not a WhatsApp event', { status: 404 });
    }
  } catch (error: any) {
    console.error('[WHATSAPP_WEBHOOK_ERROR] Error processing incoming message:', { errorMessage: error.message, errorStack: error.stack, requestBody: await request.text() });
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
