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
 *       404:
 *         description: Campaign not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
import { NextResponse } from 'next/server';
import { makeDonationAction, type MakeDonationInput } from '@/lib/actions';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import type { PaymentRail } from '@/services/paymentOrchestrator';

// Define the Zod schema locally within the API route file.
// Enforce strict validation on paymentMethod using the Prisma enum.
const MakeDonationActionInputSchema = z.object({
  campaignId: z.string().min(1, "Campaign ID is required."),
  donorName: z.string().min(2, "Donor name must be at least 2 characters."),
  amount: z.number().positive("Amount must be positive."),
  currency: z.string().length(3, "Currency code must be 3 characters."),
  paymentMethod: z.nativeEnum(Prisma.PaymentMethod, {
    errorMap: () => ({ message: "Invalid payment method provided." }),
  }),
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

        // Validate the incoming data against the hardened schema
        const validationResult = MakeDonationActionInputSchema.safeParse(rawInput);
        if (!validationResult.success) {
            console.warn("[PAYMENT_API] Invalid payment data:", validationResult.error.flatten());
            return NextResponse.json({ success: false, error: "Invalid input parameters", details: validationResult.error.flatten() }, { status: 400 });
        }
        
        // This is now a fully validated MakeDonationInput object
        const input: MakeDonationInput = validationResult.data;

        // Call the payment action/service
        const paymentResult = await makeDonationAction(input);

        return NextResponse.json({ success: true, donation: paymentResult });

    } catch (error: any) {
        console.error("[PAYMENT_API] Payment initiation failed:", error);
        // Handle specific errors, e.g., campaign not found
        if (error.message.includes('Campaign not found')) {
            return NextResponse.json({ success: false, error: 'Campaign not found.' }, { status: 404 });
        }
        return NextResponse.json({ success: false, error: `Server Error: ${error.message}` }, { status: 500 });
    }
}
