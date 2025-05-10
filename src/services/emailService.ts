// src/services/emailService.ts
'use server';

interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Simulates sending an email.
 * In a real application, this would integrate with an email provider (e.g., SendGrid, Mailgun, AWS SES).
 */
export async function sendEmail(to: string, subject: string, body: string, from: string = 'noreply@kipochi.app'): Promise<EmailResult> {
  // Basic validation
  if (!to || !subject || !body) {
    console.error('[EMAIL_SERVICE_ERROR] Missing recipient, subject, or body for email.');
    return { success: false, error: 'Missing recipient, subject, or body.' };
  }
  if (!/\S+@\S+\.\S+/.test(to)) {
    console.error(`[EMAIL_SERVICE_ERROR] Invalid recipient email address: ${to}`);
    return { success: false, error: 'Invalid recipient email address.' };
  }


  console.log(`[EMAIL_SERVICE_SIMULATION_INFO] Sending Email:`);
  console.log(`  From: ${from}`);
  console.log(`  To: ${to}`);
  console.log(`  Subject: "${subject}"`);
  console.log(`  Body (first 100 chars): "${body.substring(0, 100)}..."`);

  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 400));

  // Simulate success/failure
  if (Math.random() > 0.03) { // 97% success rate
    const mockMessageId = `<EMAIL_MOCK_${Date.now()}_${Math.random().toString(36).substring(2, 15)}@kipochi.app>`;
    console.log(`[EMAIL_SERVICE_SIMULATION_SUCCESS] Email "sent" successfully. Message ID: ${mockMessageId}`);
    return { success: true, messageId: mockMessageId };
  } else {
    const errorMessage = 'Simulated email provider failure (e.g., API error, recipient bounced).';
    console.warn(`[EMAIL_SERVICE_SIMULATION_FAILURE] Failed to send email to ${to}: ${errorMessage}`);
    return { success: false, error: errorMessage };
  }
}
