// src/services/smsService.ts
'use server';

interface SmsResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Simulates sending an SMS.
 * In a real application, this would integrate with an SMS gateway provider (e.g., Twilio, Africa's Talking).
 */
export async function sendSms(phoneNumber: string, message: string): Promise<SmsResult> {
  // Basic validation
  if (!phoneNumber || !message) {
    console.error('[SMS_SERVICE_ERROR] Missing phone number or message for SMS.');
    return { success: false, error: 'Missing phone number or message.' };
  }

  console.log(`[SMS_SERVICE_SIMULATION_INFO] Sending SMS to: ${phoneNumber}`);
  console.log(`[SMS_SERVICE_SIMULATION_INFO] Message: "${message}"`);

  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));

  // Simulate success/failure
  if (Math.random() > 0.05) { // 95% success rate
    const mockMessageId = `SMS_MOCK_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
    console.log(`[SMS_SERVICE_SIMULATION_SUCCESS] SMS "sent" successfully. Message ID: ${mockMessageId}`);
    return { success: true, messageId: mockMessageId };
  } else {
    const errorMessage = 'Simulated SMS gateway failure (e.g., insufficient credit, invalid number).';
    console.warn(`[SMS_SERVICE_SIMULATION_FAILURE] Failed to send SMS to ${phoneNumber}: ${errorMessage}`);
    return { success: false, error: errorMessage };
  }
}
