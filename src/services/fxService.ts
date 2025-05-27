// src/services/fxService.ts
'use server';

import type { FxRate } from '@/lib/types';

// Mock FX rates against USD
const MOCK_RATES: Record<string, number> = {
  KES: 130.50,
  UGX: 3700.00,
  TZS: 2500.00,
  RWF: 1200.00,
  EUR: 0.92,
  GBP: 0.79,
  USD: 1.0, // Base
};

/**
 * Simulates fetching exchange rates.
 * In a real application, this would call an external FX API.
 */
export async function getExchangeRates(): Promise<FxRate[]> {
  console.log('[FX_SERVICE_INFO] Simulating fetching exchange rates.');
  // Simulate some minor fluctuation and API delay
  await new Promise(resolve => setTimeout(resolve, Math.random() * 100 + 50));

  const rates: FxRate[] = Object.entries(MOCK_RATES).map(([currency, rate]) => {
    // Apply a tiny random fluctuation for "realism"
    const fluctuation = (Math.random() - 0.5) * 0.02; // +/- 1% of the rate itself, so for KES its +/- 1.3
    const currentRate = rate * (1 + fluctuation);
    return {
      pair: `USD/${currency}`, // Assuming USD is the base for these mock rates
      rate: parseFloat(currentRate.toFixed(4)),
      lastUpdated: new Date().toISOString(),
    };
  });

  return rates;
}
