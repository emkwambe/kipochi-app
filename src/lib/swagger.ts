// src/lib/swagger.ts
import swaggerJsdoc from 'swagger-jsdoc';
import type { OpenAPI } from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Kipochi API',
      version: '1.0.0',
      description: 'API documentation for the Kipochi fundraising platform, covering payments, reports, and WhatsApp webhooks.',
      contact: {
        name: 'Kipochi Support',
        email: 'support@kipochi.app', // Placeholder
      },
    },
    servers: [
      {
        url: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:9002',
        description: 'Development server',
      },
    ],
    components: {
      securitySchemes: {
        // TODO: Define security schemes if API endpoints require authentication (e.g., Bearer token)
        // bearerAuth: {
        //   type: 'http',
        //   scheme: 'bearer',
        //   bearerFormat: 'JWT',
        // },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: { type: 'string' },
            details: { type: 'object', additionalProperties: true, nullable: true },
          },
        },
        // Schemas for InitiatePayment
        RecurringDonationDetails: {
          type: 'object',
          properties: {
            frequency: { type: 'string', enum: ['weekly', 'monthly'] },
            nextDonationDate: { type: 'string', format: 'date-time', nullable: true },
            endDate: { type: 'string', format: 'date-time', nullable: true },
            status: { type: 'string', enum: ['active', 'paused', 'cancelled', 'completed'], nullable: true },
          },
        },
        InitiatePaymentInput: {
          type: 'object',
          required: ['campaignId', 'donorName', 'amount', 'currency', 'paymentMethod'],
          properties: {
            campaignId: { type: 'string', description: 'Campaign ID is required.' },
            donorName: { type: 'string', description: 'Donor name must be at least 2 characters.' },
            amount: { type: 'number', format: 'float', description: 'Amount must be positive.' },
            currency: { type: 'string', description: 'Currency code must be 3 characters (e.g., KES).' },
            paymentMethod: { type: 'string', enum: ['M_PESA', 'AIRTEL_MONEY', 'CARD', 'PAYPAL', 'WORLDREMIT', 'NALA', 'SENDWAVE'], description: 'Payment method is required.' },
            recurringDetails: {
              $ref: '#/components/schemas/RecurringDonationDetails',
              nullable: true,
            },
            donorId: { type: 'string', description: 'Optional ID of the registered donor.', nullable: true },
          },
        },
        Donation: { // Simplified for response, actual Donation type is more complex
            type: 'object',
            properties: {
                id: { type: 'string' },
                campaignId: { type: 'string' },
                donorName: { type: 'string' },
                amount: { type: 'number' },
                currency: { type: 'string' },
                status: { type: 'string', enum: ['succeeded', 'pending', 'failed', 'refunded', 'disputed'] },
                transactionId: { type: 'string' },
                date: { type: 'string', format: 'date-time' },
                receiptImage: { type: 'string', format: 'uri', nullable: true },
            }
        },
        PaymentResult: {
            type: 'object',
            properties: {
                success: { type: 'boolean' },
                transactionId: { type: 'string', nullable: true },
                paymentGatewayReference: { type: 'string', nullable: true },
                message: { type: 'string', nullable: true },
                fees: { type: 'number', format: 'float', nullable: true },
                error: { type: 'string', nullable: true },
            }
        },
        InitiatePaymentResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            donation: { $ref: '#/components/schemas/Donation' },
            paymentResult: { $ref: '#/components/schemas/PaymentResult' },
          },
        },
        // Schemas for PaymentStatus
        PaymentStatusResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            transactionId: { type: 'string' },
            status: { type: 'string', enum: ['succeeded', 'pending', 'failed', 'refunded', 'disputed'] },
            amount: { type: 'number' },
            currency: { type: 'string' },
            date: { type: 'string', format: 'date-time' },
            paymentMethod: { type: 'string' },
            reconciliationStatus: { type: 'string', nullable: true },
          },
        },
        // Schemas for ReportGeneration
        ReportGenerationPDFSimulatedResponse: {
            type: 'object',
            properties: {
                success: {type: 'boolean'},
                message: {type: 'string'},
                reportType: { type: 'string', enum: ['donations', 'campaigns_summary']},
                filterCampaignId: {type: 'string', nullable: true},
                filterStartDate: {type: 'string', format: 'date', nullable: true},
                filterEndDate: {type: 'string', format: 'date', nullable: true},
                simulatedDataItemsCount: { type: 'integer' }
            }
        },
        // Schemas for WhatsApp Webhook
        WhatsAppMessageComponent: { // Placeholder for complex WhatsApp structure
            type: 'object',
            description: 'Represents a message object within the WhatsApp webhook payload.',
            additionalProperties: true,
        },
        WebhookEvent: { // Simplified representation
            type: 'object',
            properties: {
                object: { type: 'string', example: 'whatsapp_business_account'},
                entry: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string', description: 'WhatsApp Business Account ID'},
                            changes: {
                                type: 'array',
                                items: {
                                    type: 'object',
                                    properties: {
                                        field: { type: 'string', example: 'messages' },
                                        value: {
                                            type: 'object',
                                            properties: {
                                                messaging_product: { type: 'string', example: 'whatsapp'},
                                                metadata: { type: 'object', additionalProperties: true },
                                                contacts: { type: 'array', items: { type: 'object', additionalProperties: true }},
                                                messages: { type: 'array', items: { $ref: '#/components/schemas/WhatsAppMessageComponent' }},
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
      },
    },
  },
  // Path to the API docs
  // Note: glob patterns should match the actual API route files
  apis: ['./src/app/api/**/route.ts'],
};

export const getApiDocs = (): OpenAPI.Document => {
  return swaggerJsdoc(options);
};
