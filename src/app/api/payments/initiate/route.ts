// src/app/api/payments/initiate/route.ts
/**
 * @openapi
 * /api/payments/initiate:
 *   post:
 *     summary: Initiate a payment for a campaign donation.
 *     description: Accepts payment details and returns a result indicating success or failure. Simulates payment processing.
 *     tags:
 *       - Payments
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/InitiatePaymentInput'
 *     responses:
 *       200:
 *         description: Payment initiated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/InitiatePaymentResponse'
 *       400:
 *         description: Invalid input parameters.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Server error during payment initiation.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
import { NextResponse } from 'next/server';
import { makeDonation, type MakeDonationInput } from '@/services/paymentService';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import type { PaymentRail } from '@/services/paymentOrchestrator';

// Define the Zod schema locally within the API route file.
const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."),
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.string(), // We'll validate this as a PaymentRail manually
  recurringDetails: z.object({
    frequency: z.nativeEnum(Prisma.RecurringFrequency),
    nextDonationDate: z.string().optional(),
    status: z.enum(["active", "paused", "cancelled", "completed"]).optional(),
  }).optional(),
  donorId: z.string().optional(),
  fulfilledPledgeId: z.string().optional(),
});


export async function POST(request: Request) {
    try {
        const rawInput = await request.json();

        // Validate the incoming data
        const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
        if (!validationResult.success) {
            console.warn("[PAYMENT_API] Invalid payment data:", validationResult.error.flatten());
            return NextResponse.json({ success: false, error: "Invalid input parameters", details: validationResult.error.flatten() }, { status: 400 });
        }
        
        // This is now a validated MakeDonationInput object
        const input: MakeDonationInput = {
            ...validationResult.data,
            paymentMethod: validationResult.data.paymentMethod as PaymentRail
        };

        // Call the payment service
        const paymentResult = await makeDonation(input);

        return NextResponse.json({ success: true, donation: paymentResult.donation, paymentResult: paymentResult.paymentResult });

    } catch (error: any) {
        console.error("[PAYMENT_API] Payment initiation failed:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
