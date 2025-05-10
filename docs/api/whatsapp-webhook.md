# WhatsApp Webhook API Documentation

This document describes the API endpoints for the Kipochi WhatsApp Webhook.

## Base URL

All API endpoints are relative to the application's base URL. For example, if your application is hosted at `https://kipochi.app`, the webhook endpoint would be `https://kipochi.app/api/whatsapp/webhook`.

## Authentication

The `GET` request for webhook verification uses a `verify_token` passed as a query parameter. This token must match the `WHATSAPP_VERIFY_TOKEN` environment variable set on the server.

The `POST` request for receiving messages from WhatsApp should ideally be secured by verifying the `X-Hub-Signature-256` header. This ensures that the payload is genuinely from WhatsApp. (Currently, signature verification is noted as a TODO in the code).

---

## Webhook Verification

### `GET /api/whatsapp/webhook`

This endpoint is used by Meta (Facebook) to verify your webhook URL when you set it up in the WhatsApp Business Platform App Dashboard.

**Query Parameters:**

*   `hub.mode` (string, required): The mode of the subscription. Expected value: `"subscribe"`.
*   `hub.verify_token` (string, required): The verification token you set in your App Dashboard. This must match the `WHATSAPP_VERIFY_TOKEN` environment variable on your server.
*   `hub.challenge` (string, required): A random string that your endpoint must echo back.

**Responses:**

*   **`200 OK`**:
    *   **Content-Type:** `text/plain`
    *   **Body:** The `hub.challenge` string.
    *   This response is sent if `hub.mode` is `"subscribe"` and `hub.verify_token` matches the server's token.

*   **`403 Forbidden`**:
    *   **Content-Type:** `text/plain`
    *   **Body:** `"Forbidden"`
    *   This response is sent if the verification fails (e.g., incorrect mode or token).

**Example Request (from Meta):**

```
GET /api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=YOUR_VERIFY_TOKEN&hub.challenge=RANDOM_CHALLENGE_STRING
```

---

## Receiving Messages (Notifications)

### `POST /api/whatsapp/webhook`

This endpoint receives notifications from WhatsApp when new messages are sent to your business number or when there are updates to existing messages.

**Request Body:**

The request body is a JSON object containing information about the WhatsApp event. The structure can vary depending on the type of notification. Common examples include:

*   **Text Message:**
    ```json
    {
      "object": "whatsapp_business_account",
      "entry": [
        {
          "id": "WHATSAPP_BUSINESS_ACCOUNT_ID",
          "changes": [
            {
              "value": {
                "messaging_product": "whatsapp",
                "metadata": {
                  "display_phone_number": "YOUR_BUSINESS_PHONE_NUMBER",
                  "phone_number_id": "YOUR_PHONE_NUMBER_ID"
                },
                "contacts": [
                  {
                    "profile": {
                      "name": "SENDER_NAME"
                    },
                    "wa_id": "SENDER_WHATSAPP_ID"
                  }
                ],
                "messages": [
                  {
                    "from": "SENDER_WHATSAPP_ID",
                    "id": "MESSAGE_ID",
                    "timestamp": "MESSAGE_TIMESTAMP",
                    "text": {
                      "body": "MESSAGE_CONTENT"
                    },
                    "type": "text"
                  }
                ]
              },
              "field": "messages"
            }
          ]
        }
      ]
    }
    ```

*   **Interactive Message Reply (e.g., Button Click):**
    ```json
    {
      "object": "whatsapp_business_account",
      "entry": [
        {
          "id": "WHATSAPP_BUSINESS_ACCOUNT_ID",
          "changes": [
            {
              "value": {
                "messaging_product": "whatsapp",
                "metadata": { /* ... */ },
                "contacts": [ /* ... */ ],
                "messages": [
                  {
                    "from": "SENDER_WHATSAPP_ID",
                    "id": "MESSAGE_ID",
                    "timestamp": "MESSAGE_TIMESTAMP",
                    "type": "interactive",
                    "interactive": {
                      "type": "button_reply", // or "list_reply"
                      "button_reply": {
                        "id": "BUTTON_PAYLOAD_ID",
                        "title": "BUTTON_TITLE"
                      }
                      // "list_reply": { ... }
                    },
                    "context": { // Optional context of the original message
                        "from": "YOUR_WHATSAPP_BUSINESS_NUMBER_ID",
                        "id": "ORIGINAL_MESSAGE_ID_THAT_HAD_BUTTONS"
                    }
                  }
                ]
              },
              "field": "messages"
            }
          ]
        }
      ]
    }
    ```

**Key fields in the payload:**

*   `object`: Should be `"whatsapp_business_account"`.
*   `entry[].changes[].value.metadata.phone_number_id`: Your WhatsApp Business Account Phone Number ID.
*   `entry[].changes[].value.contacts[]`: Information about the user who sent the message.
    *   `profile.name`: The user's WhatsApp profile name.
    *   `wa_id`: The user's WhatsApp ID (phone number).
*   `entry[].changes[].value.messages[]`: An array of messages.
    *   `from`: The sender's WhatsApp ID.
    *   `id`: The unique ID of the message.
    *   `timestamp`: Timestamp of the message.
    *   `type`: The type of message (e.g., `"text"`, `"image"`, `"interactive"`, `"document"`, `"audio"`, `"location"`).
    *   `text.body`: The content of a text message.
    *   `interactive`: Contains details for interactive message replies.
        *   `interactive.type`: e.g., `"button_reply"`, `"list_reply"`.
        *   `interactive.button_reply.id`: The unique ID/payload you defined for the button.
        *   `interactive.button_reply.title`: The text of the button clicked.
    *   Other fields specific to the message type (e.g., `image.id` for an image message).

**Processing Logic:**

The endpoint iterates through the `entry` and `changes` arrays. If a `change` has `field === "messages"` and contains `value.messages`, it processes each message by calling the `processIncomingWhatsAppMessage` service function. This service now handles both text commands and interactive message replies.

**Responses:**

*   **`200 OK`**:
    *   **Content-Type:** `text/plain`
    *   **Body:** `"EVENT_RECEIVED"`
    *   This response indicates that the webhook has successfully received and acknowledged the event. WhatsApp expects this response to confirm delivery.

*   **`404 Not Found`**:
    *   **Content-Type:** `text/plain`
    *   **Body:** `"Not a WhatsApp event"`
    *   Sent if the payload `object` is not `"whatsapp_business_account"`.

*   **`500 Internal Server Error`**:
    *   **Content-Type:** `text/plain`
    *   **Body:** `"Internal Server Error"`
    *   Sent if an error occurs while processing the incoming message. Details are logged on the server.

**Important Considerations for `POST` requests:**

*   **Idempotency:** Your webhook should be able to handle duplicate events gracefully. WhatsApp may resend events if it doesn't receive a `200 OK` response quickly.
*   **Quick Response:** Respond to WhatsApp with a `200 OK` as quickly as possible. Perform any time-consuming processing asynchronously (e.g., using a message queue or background jobs) after sending the acknowledgment. The current implementation processes synchronously, which might need refactoring for high-volume scenarios.
*   **Error Handling:** Log errors thoroughly for debugging.

---

See the [Official WhatsApp Cloud API Documentation](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/payload-examples) for more detailed payload examples for different message types and events, including interactive messages.
Also review the [Interactive Message documentation](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages#interactive-messages).
