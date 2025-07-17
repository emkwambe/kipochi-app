import { config } from 'dotenv';
config();

import '@/ai/flows/generate-receipt.ts';
import '@/ai/flows/generate-impact-summary.ts';
import '@/ai/flows/send-whatsapp-message.ts'; // Ensure this flow is registered
import '@/ai/flows/generate-campaign-status-image.ts';
