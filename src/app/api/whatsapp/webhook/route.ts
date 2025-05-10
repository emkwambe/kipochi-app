// src/app/api/whatsapp/webhook/route.ts
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { processIncomingWhatsAppMessage } from '@/services/whatsappBotService';

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;

const logAuditApi = (
  action: string,
  status: 'SUCCESS' | 'FAILURE' | 'RECEIVED' | 'PROCESSING', // Added PROCESSING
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
 * @openapi
 * /api/whatsapp/webhook:
 *   get:
 *     summary: Verify WhatsApp Webhook.
 *     description: Handles the webhook verification request from Meta (Facebook) for WhatsApp. Requires `WHATSAPP_VERIFY_TOKEN` environment variable to be set.
 *     tags:
 *       - WhatsApp
 *     parameters:
 *       - name: hub.mode
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *           enum: [subscribe]
 *         description: The mode of the subscription. Must be "subscribe".
 *       - name: hub.verify_token
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *         description: The verification token set in the App Dashboard. This must match the `WHATSAPP_VERIFY_TOKEN` environment variable.
 *       - name: hub.challenge
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *         description: A random string to be echoed back.
 *     responses:
 *       '200':
 *         description: Webhook verified successfully.
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               description: The `hub.challenge` value.
 *       '403':
 *         description: Forbidden. Verification failed (e.g., incorrect token).
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: Forbidden
 *       '500':
 *         description: Server error (e.g., WHATSAPP_VERIFY_TOKEN not configured).
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: Verification token not configured on server.
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');
  const clientIp = request.ip || request.headers.get('x-forwarded-for') || 'N/A';

  const auditDetails = { mode, tokenProvided: !!token, challengeProvided: !!challenge };
  logAuditApi('WHATSAPP_WEBHOOK_VERIFY_ATTEMPT', 'RECEIVED', auditDetails, clientIp);

  if (!VERIFY_TOKEN) {
    console.error("[WHATSAPP_WEBHOOK_ERROR] WHATSAPP_VERIFY_TOKEN is not set in environment variables.");
    logAuditApi('WHATSAPP_WEBHOOK_VERIFY', 'FAILURE', { reason: 'Server configuration error - token missing' }, clientIp);
    // In a production system, this error would trigger an alert.
    return new NextResponse('Verification token not configured on server.', { status: 500 });
  }

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    logAuditApi('WHATSAPP_WEBHOOK_VERIFY', 'SUCCESS', { challenge }, clientIp);
    return new NextResponse(challenge, { status: 200 });
  } else {
    logAuditApi('WHATSAPP_WEBHOOK_VERIFY', 'FAILURE', { reason: 'Token or mode mismatch', mode, tokenProvided: !!token }, clientIp);
    return new NextResponse('Forbidden', { status: 403 });
  }
}

/**
 * @openapi
 * /api/whatsapp/webhook:
 *   post:
 *     summary: Receive WhatsApp Messages & Events.
 *     description: Receives notifications from WhatsApp when new messages are sent to the business number or other events occur. These are processed by the `whatsappBotService`.
 *     tags:
 *       - WhatsApp
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/WebhookEvent' # Example schema for WhatsApp event
 *           examples:
 *             textMessage:
 *               summary: Example of a text message payload
 *               value:
 *                 object: "whatsapp_business_account"
 *                 entry: [{
 *                   id: "WHATSAPP_BUSINESS_ACCOUNT_ID",
 *                   changes: [{
 *                     value: {
 *                       messaging_product: "whatsapp",
 *                       metadata: { display_phone_number: "YOUR_BUSINESS_PHONE_NUMBER", phone_number_id: "YOUR_PHONE_NUMBER_ID" },
 *                       contacts: [{ profile: { name: "SENDER_NAME" }, wa_id: "SENDER_WHATSAPP_ID" }],
 *                       messages: [{
 *                         from: "SENDER_WHATSAPP_ID", id: "MESSAGE_ID", timestamp: "MESSAGE_TIMESTAMP",
 *                         text: { body: "MESSAGE_CONTENT" }, type: "text"
 *                       }]
 *                     },
 *                     field: "messages"
 *                   }]
 *                 }]
 *             interactiveMessage:
 *               summary: Example of an interactive (button reply) message payload
 *               value:
 *                 object: "whatsapp_business_account"
 *                 entry: [{
 *                   id: "WHATSAPP_BUSINESS_ACCOUNT_ID",
 *                   changes: [{
 *                     value: {
 *                       messaging_product: "whatsapp",
 *                       metadata: { display_phone_number: "YOUR_BUSINESS_PHONE_NUMBER", phone_number_id: "YOUR_PHONE_NUMBER_ID" },
 *                       contacts: [{ profile: { name: "SENDER_NAME" }, wa_id: "SENDER_WHATSAPP_ID" }],
 *                       messages: [{
 *                         from: "SENDER_WHATSAPP_ID", id: "MESSAGE_ID", timestamp: "MESSAGE_TIMESTAMP", type: "interactive",
 *                         interactive: { type: "button_reply", button_reply: { id: "BUTTON_PAYLOAD_ID", title: "BUTTON_TITLE" } }
 *                       }]
 *                     },
 *                     field: "messages"
 *                   }]
 *                 }]
 *     responses:
 *       '200':
 *         description: Event received and acknowledged.
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: EVENT_RECEIVED
 *       '404':
 *         description: Not a WhatsApp event (e.g., invalid object type).
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: Not a WhatsApp event
 *       '500':
 *         description: Internal server error during event processing.
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *               example: Internal Server Error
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
      // Process all entries and changes. A single POST can contain multiple events.
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          if (change.field === 'messages' && change.value?.messages) {
            for (const message of change.value.messages) {
              const messageId = message.id || 'N/A_MSG_PROC';
              logAuditApi('WHATSAPP_MESSAGE_PROCESSING_START', 'PROCESSING', { messageId, from: message.from, type: message.type }, clientIp, messageId);
              try {
                // Ensure all necessary parts of the payload are passed to the bot service
                await processIncomingWhatsAppMessage(message, change.value.metadata, change.value.contacts);
                messagesProcessed++;
                logAuditApi('WHATSAPP_MESSAGE_PROCESSING_END', 'SUCCESS', { messageId, from: message.from, type: message.type }, clientIp, messageId);
              } catch (processingError: any) {
                 logAuditApi('WHATSAPP_MESSAGE_PROCESSING_END', 'FAILURE', { messageId, from: message.from, type: message.type, error: processingError.message, stack: processingError.stack }, clientIp, messageId);
                 // In a production system, repeated processing errors might trigger an alert.
                 // Continue processing other messages in the batch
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
    logAuditApi('WHATSAPP_WEBHOOK_POST_ERROR', 'FAILURE', { error: error.message, requestBody: requestBodyText.substring(0, 500) + (requestBodyText.length > 500 ? "..." : ""), stack: error.stack }, clientIp, webhookEventId);
    // In a production system, this error would trigger an alert via a monitoring system.
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
