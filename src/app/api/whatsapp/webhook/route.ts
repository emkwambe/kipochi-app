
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
  const clientIp = request.ip || request.headers.get('x-forwarded-for') || 'N/A';

  console.info(`[WHATSAPP_WEBHOOK_GET_INFO] Received GET request for verification from IP: ${clientIp}. Mode: ${mode}, Token Provided: ${token ? 'Yes' : 'No'}, Challenge Provided: ${challenge ? 'Yes' : 'No'}`);

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.info('[WHATSAPP_WEBHOOK_GET_SUCCESS] Webhook verified successfully. Responding with challenge.');
    return new NextResponse(challenge, { status: 200 });
  } else {
    console.warn('[WHATSAPP_WEBHOOK_GET_FORBIDDEN_WARN] Webhook verification failed. Mode:', mode, 'Token:', token, 'Expected Token:', VERIFY_TOKEN);
    return new NextResponse('Forbidden', { status: 403 });
  }
}

/**
 * Handles POST requests with incoming WhatsApp messages.
 * @see https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/payload-examples#text-messages
 */
export async function POST(request: NextRequest) {
  const clientIp = request.ip || request.headers.get('x-forwarded-for') || 'N/A';
  let requestBodyText = ''; // To store raw body for error logging
  try {
    requestBodyText = await request.text(); // Read body once as text
    const body = JSON.parse(requestBodyText); // Then parse
    
    console.info(`[WHATSAPP_WEBHOOK_POST_INFO] Received POST request from IP: ${clientIp}. Object Type: ${body.object}. Entries: ${body.entry?.length || 0}. Payload (truncated): ${JSON.stringify(body).substring(0, 300)}...`);

    // TODO: Implement X-Hub-Signature-256 verification in production for security.
    // const signature = request.headers.get('x-hub-signature-256');
    // if (!verifySignature(body, signature)) { // verifySignature would be a custom function
    //   console.warn('[WHATSAPP_WEBHOOK_POST_AUTH_FAIL_WARN] Invalid signature for incoming payload.');
    //   return new NextResponse('Invalid signature', { status: 401 });
    // }
    
    if (body.object === 'whatsapp_business_account') {
      let messagesProcessed = 0;
      for (const entry of body.entry) {
        for (const change of entry.changes) {
          if (change.field === 'messages' && change.value.messages) {
            console.info(`[WHATSAPP_WEBHOOK_POST_PROCESSING_INFO] Processing ${change.value.messages.length} message(s) in change.value. Field: ${change.field}.`);
            for (const message of change.value.messages) {
              // Pass the full message object and metadata to the bot service
              await processIncomingWhatsAppMessage(message, change.value.metadata, change.value.contacts);
              messagesProcessed++;
            }
          } else {
            console.info(`[WHATSAPP_WEBHOOK_POST_SKIP_CHANGE_INFO] Skipping change in entry, field is not 'messages' or no messages present. Field: ${change.field}`);
          }
        }
      }
      console.info(`[WHATSAPP_WEBHOOK_POST_SUCCESS] Successfully processed ${messagesProcessed} message(s). Responding EVENT_RECEIVED.`);
      return new NextResponse('EVENT_RECEIVED', { status: 200 });
    } else {
      console.warn('[WHATSAPP_WEBHOOK_POST_INVALID_OBJECT_WARN] Received non-WhatsApp payload or malformed data. Object:', body.object);
      return new NextResponse('Not a WhatsApp event', { status: 404 });
    }
  } catch (error: any) {
    console.error('[WHATSAPP_WEBHOOK_POST_ERROR] Error processing incoming message:', { errorMessage: error.message, errorStack: error.stack, requestBody: requestBodyText.substring(0, 500) + (requestBodyText.length > 500 ? "..." : "") });
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}

