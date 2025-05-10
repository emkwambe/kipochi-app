
// src/app/api/whatsapp/webhook/route.ts
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { processIncomingWhatsAppMessage } from '@/services/whatsappBotService';

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;

const logAuditApi = (
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'RECEIVED',
  details?: object,
  clientIp?: string,
  webhookEventId?: string, // Optional ID for the specific webhook event if available from headers
) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    actorType: 'webhook_caller', // External system calling the webhook
    actorId: clientIp || 'N/A', // Use IP as identifier for webhook caller
    action,
    status,
    entityType: 'whatsapp_event',
    entityId: webhookEventId || 'N/A', // Could be message ID if available
    details,
    clientIp,
  };
  console.info(`[AUDIT_TRAIL_API] ${JSON.stringify(logEntry)}`);
};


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

  const auditDetails = { mode, tokenProvided: !!token, challengeProvided: !!challenge };
  logAuditApi('WHATSAPP_WEBHOOK_VERIFY_ATTEMPT', 'RECEIVED', auditDetails, clientIp);

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    logAuditApi('WHATSAPP_WEBHOOK_VERIFY', 'SUCCESS', { challenge }, clientIp);
    return new NextResponse(challenge, { status: 200 });
  } else {
    logAuditApi('WHATSAPP_WEBHOOK_VERIFY', 'FAILURE', { reason: 'Token or mode mismatch', mode, tokenProvided: !!token }, clientIp);
    return new NextResponse('Forbidden', { status: 403 });
  }
}

/**
 * Handles POST requests with incoming WhatsApp messages.
 * @see https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/payload-examples#text-messages
 */
export async function POST(request: NextRequest) {
  const clientIp = request.ip || request.headers.get('x-forwarded-for') || 'N/A';
  let requestBodyText = ''; 
  let webhookEventId = 'N/A'; // Attempt to get a unique event identifier

  try {
    requestBodyText = await request.text(); 
    const body = JSON.parse(requestBodyText);
    
    // Attempt to find a message ID or change ID for better audit logging
    webhookEventId = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.id || body.entry?.[0]?.id || 'N/A_POST';
    
    const auditDetailsBase = {
      objectType: body.object,
      entryCount: body.entry?.length || 0,
      payloadTruncated: requestBodyText.substring(0, 300) + (requestBodyText.length > 300 ? "..." : ""),
    };
    logAuditApi('WHATSAPP_WEBHOOK_EVENT_RECEIVED', 'RECEIVED', auditDetailsBase, clientIp, webhookEventId);
    
    if (body.object === 'whatsapp_business_account') {
      let messagesProcessed = 0;
      for (const entry of body.entry) {
        for (const change of entry.changes) {
          if (change.field === 'messages' && change.value.messages) {
            for (const message of change.value.messages) {
              // Log individual message processing attempt
              const messageId = message.id || 'N/A_MSG';
              logAuditApi('WHATSAPP_MESSAGE_PROCESSING_START', 'INITIATED', { messageId, from: message.from, type: message.type }, clientIp, messageId);
              try {
                await processIncomingWhatsAppMessage(message, change.value.metadata, change.value.contacts);
                messagesProcessed++;
                logAuditApi('WHATSAPP_MESSAGE_PROCESSING_END', 'SUCCESS', { messageId, from: message.from, type: message.type }, clientIp, messageId);
              } catch (processingError: any) {
                 logAuditApi('WHATSAPP_MESSAGE_PROCESSING_END', 'FAILURE', { messageId, from: message.from, type: message.type, error: processingError.message }, clientIp, messageId);
                 // Decide if one failed message should stop all. For now, continue.
              }
            }
          }
        }
      }
      logAuditApi('WHATSAPP_WEBHOOK_POST_HANDLED', 'SUCCESS', { messagesProcessedTotal: messagesProcessed }, clientIp, webhookEventId);
      return new NextResponse('EVENT_RECEIVED', { status: 200 });
    } else {
      logAuditApi('WHATSAPP_WEBHOOK_POST_INVALID_OBJECT', 'FAILURE', { objectType: body.object }, clientIp, webhookEventId);
      return new NextResponse('Not a WhatsApp event', { status: 404 });
    }
  } catch (error: any) {
    logAuditApi('WHATSAPP_WEBHOOK_POST_ERROR', 'FAILURE', { error: error.message, requestBody: requestBodyText.substring(0, 500) + (requestBodyText.length > 500 ? "..." : "") }, clientIp, webhookEventId);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}

