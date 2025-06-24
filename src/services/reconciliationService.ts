

// src/services/reconciliationService.ts

import type { Donation, GatewayTransaction, ReconciliationReport, Campaign } from '@/lib/types';
import { parseISO, isWithinInterval, differenceInSeconds, format } from 'date-fns';
import { campaignService } from './campaignService';

// Helper to generate a pseudo UUID
const pseudoUuidV4 = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16));

/**
 * Simulates fetching transaction data from a payment gateway.
 * In a real application, this would make an API call to the gateway.
 */
export async function simulateFetchGatewayTransactions(
  gatewayName: string,
  dateRange: { start: Date; end: Date },
  internalDonationsForPeriod: Donation[]
): Promise<GatewayTransaction[]> {
  console.info(`[RECON_SERVICE_INFO] Simulating fetch from ${gatewayName} for ${format(dateRange.start, 'yyyy-MM-dd')} to ${format(dateRange.end, 'yyyy-MM-dd')}`);
  await new Promise(resolve => setTimeout(resolve, 700 + Math.random() * 500)); // Simulate API delay

  const gatewayTransactions: GatewayTransaction[] = [];
  const numSimulatedTransactions = Math.floor(internalDonationsForPeriod.length * (0.8 + Math.random() * 0.4)); // Simulate 80-120% of internal txns

  for (let i = 0; i < numSimulatedTransactions; i++) {
    const baseDonationIndex = i % internalDonationsForPeriod.length;
    const baseDonation = internalDonationsForPeriod[baseDonationIndex];
    
    // Decide if this gateway transaction corresponds to an internal one or is new/unmatched
    const scenarioRoll = Math.random();
    let amount = baseDonation?.amount || Math.floor(Math.random() * 5000) + 100;
    let currency = baseDonation?.currency || 'KES';
    let kipochiTransactionId = baseDonation?.transactionId;
    let status: GatewayTransaction['status'] = 'completed';
    let fees = baseDonation?.fees || 0;
    let netAmount = baseDonation?.netAmount || amount - fees;


    if (scenarioRoll < 0.7 && baseDonation) { // 70% chance of matching an existing internal donation (perfect or with slight discrepancy)
      amount = baseDonation.amount;
      currency = baseDonation.currency || 'KES';
      fees = baseDonation.fees || Math.round(amount * 0.02); // Simulate 2% fee if not present
      netAmount = amount - fees;
      
      if (Math.random() < 0.1) { // 10% of these have a slight amount discrepancy
        amount += (Math.random() > 0.5 ? 1 : -1) * Math.floor(Math.random() * 50); // +/- up to 50
        netAmount = amount - fees;
      }
       if (Math.random() < 0.05) { // 5% have a status mismatch
        status = baseDonation.status === 'succeeded' ? (Math.random() > 0.5 ? 'pending_settlement' : 'refunded') : 'completed';
      } else {
        status = baseDonation.status === 'succeeded' ? 'completed' : baseDonation.status === 'refunded' ? 'refunded' : 'failed';
      }

    } else if (scenarioRoll < 0.9) { // 20% chance of being a new transaction not in Kipochi yet (e.g. direct paybill)
      kipochiTransactionId = undefined; // No Kipochi ID
      status = 'completed';
    } else { // 10% chance of being a failed/refunded transaction from gateway that might not be fully reflected internally
      kipochiTransactionId = baseDonation?.transactionId; // Might or might not have Kipochi ID
      status = Math.random() > 0.5 ? 'failed' : 'refunded';
      if (status === 'refunded') amount = -Math.abs(amount); // Refunds are negative
    }

    // Simulate a timestamp within the date range
    const randomTimestamp = new Date(
      dateRange.start.getTime() + Math.random() * (dateRange.end.getTime() - dateRange.start.getTime())
    );

    gatewayTransactions.push({
      gatewayTransactionId: `${gatewayName.toUpperCase()}_${pseudoUuidV4()}`,
      kipochiTransactionId: kipochiTransactionId,
      amount: amount,
      currency: currency,
      timestamp: randomTimestamp.toISOString(),
      status: status,
      paymentMethod: baseDonation?.paymentMethod || gatewayName,
      donorIdentifier: baseDonation?.donorName ? `Donor_${baseDonation.donorName.replace(/\s/g, '')}` : undefined,
      fees,
      netAmount,
      description: `Simulated ${gatewayName} transaction`,
    });
  }
  console.info(`[RECON_SERVICE_INFO] Simulated ${gatewayTransactions.length} transactions from ${gatewayName}.`);
  return gatewayTransactions;
}


/**
 * Performs reconciliation between internal donations and simulated gateway transactions.
 */
export async function reconcileTransactions(
  campaignId: string,
  gatewayName: string,
  dateRange: { start: Date; end: Date }
): Promise<{report: ReconciliationReport, updatedDonationStatuses: Array<{donationId: string, newStatus: ReconciliationStatus, gatewayTimestamp?: string}>}> {
  console.info(`[RECON_SERVICE_INFO] Starting reconciliation for campaign ${campaignId}, gateway ${gatewayName}.`);
  const targetCampaign = await campaignService.getById(campaignId);

  if (!targetCampaign) {
    console.error(`[RECON_SERVICE_ERROR] Campaign ${campaignId} not found for reconciliation.`);
    throw new Error(`Campaign ${campaignId} not found.`);
  }
  
  const internalDonationsInPeriod = targetCampaign.donations.filter(d => {
    const donationDate = parseISO(d.date);
    return isWithinInterval(donationDate, dateRange);
  });
  console.info(`[RECON_SERVICE_INFO] Found ${internalDonationsInPeriod.length} internal donations in period for campaign ${targetCampaign.name}.`);

  const gatewayTransactions = await simulateFetchGatewayTransactions(gatewayName, dateRange, internalDonationsInPeriod);
  
  const updatedDonationStatuses: Array<{donationId: string, newStatus: ReconciliationStatus, gatewayTimestamp?: string}> = [];

  const report: ReconciliationReport = {
    reportDate: new Date().toISOString(),
    gatewayName,
    periodStart: dateRange.start.toISOString(),
    periodEnd: dateRange.end.toISOString(),
    totalGatewayTransactions: gatewayTransactions.length,
    totalInternalDonationsInPeriod: internalDonationsInPeriod.length,
    matchedTransactions: [],
    unmatchedGatewayTransactions: [],
    unmatchedInternalDonations: [...internalDonationsInPeriod], // Assume all internal are unmatched initially
    discrepancies: [],
    summary: {
      totalMatchedAmount: 0,
      totalUnmatchedGatewayAmount: 0,
      totalUnmatchedInternalAmount: 0,
      totalDiscrepancyAmountInternal: 0,
      totalDiscrepancyAmountGateway: 0,
    },
  };

  const gatewayTxMap = new Map<string, GatewayTransaction>();
  gatewayTransactions.forEach(gt => gatewayTxMap.set(gt.gatewayTransactionId, gt));


  for (const internalDonation of internalDonationsInPeriod) {
    let matchFound = false;
    let bestMatch: GatewayTransaction | undefined = undefined;

    // Attempt to match by Kipochi Transaction ID if gateway provides it
    if (internalDonation.transactionId) {
         const directMatch = gatewayTransactions.find(gt => gt.kipochiTransactionId === internalDonation.transactionId || gt.gatewayTransactionId === internalDonation.transactionId ); // Also check gatewayTxId if it's used as Kipochi's ID
        if (directMatch) {
            bestMatch = directMatch;
        }
    }

    // If no direct ID match, try to find a plausible match (simplified logic)
    if (!bestMatch) {
      for (const gatewayTx of gatewayTransactions) {
        if (gatewayTxMap.has(gatewayTx.gatewayTransactionId)) { // Only consider unmatched gateway txns
          const amountMatches = Math.abs(gatewayTx.amount - internalDonation.amount) < 10; // Allow small diff
          const currencyMatches = gatewayTx.currency === (internalDonation.currency || 'KES');
          const timeDiffSeconds = Math.abs(differenceInSeconds(parseISO(gatewayTx.timestamp), parseISO(internalDonation.date)));
          
          if (amountMatches && currencyMatches && timeDiffSeconds < 3600) { // Within 1 hour
            bestMatch = gatewayTx;
            break; 
          }
        }
      }
    }
    
    if (bestMatch) {
      matchFound = true;
      let discrepancyReason = "";
      const gatewayTxMatched = bestMatch;
      gatewayTxMap.delete(gatewayTxMatched.gatewayTransactionId); // Remove from map as it's now matched
      
      // Check for discrepancies
      if (Math.abs(internalDonation.amount - gatewayTxMatched.amount) >= 0.01) { // Compare with tolerance
        discrepancyReason += `Amount mismatch (Internal: ${internalDonation.amount}, Gateway: ${gatewayTxMatched.amount}). `;
      }
      if ((internalDonation.fees || 0) !== (gatewayTxMatched.fees || 0)) {
         discrepancyReason += `Fees mismatch (Internal: ${internalDonation.fees || 0}, Gateway: ${gatewayTxMatched.fees || 0}). `;
      }

      const internalStatusNormalized = internalDonation.status === 'succeeded' ? 'completed' : internalDonation.status;
      if (internalStatusNormalized !== gatewayTxMatched.status && !(internalDonation.status === 'pending' && gatewayTxMatched.status === 'completed')) { // Allow pending -> completed as a match
        discrepancyReason += `Status mismatch (Internal: ${internalDonation.status}, Gateway: ${gatewayTxMatched.status}). `;
      }

      if (discrepancyReason) {
        const discrepancyDonation = { ...internalDonation, reconciliationStatus: 'discrepancy' as ReconciliationStatus, gatewayTimestamp: gatewayTxMatched.timestamp };
        report.discrepancies.push({
          internalDonation: discrepancyDonation,
          gatewayTransaction: gatewayTxMatched,
          reason: discrepancyReason.trim(),
        });
        updatedDonationStatuses.push({ donationId: internalDonation.id, newStatus: 'discrepancy', gatewayTimestamp: gatewayTxMatched.timestamp });
        report.summary.totalDiscrepancyAmountInternal += internalDonation.amount;
        report.summary.totalDiscrepancyAmountGateway += gatewayTxMatched.amount;
      } else {
        const matchedDonation = { ...internalDonation, reconciliationStatus: 'reconciled' as ReconciliationStatus, gatewayTimestamp: gatewayTxMatched.timestamp };
        report.matchedTransactions.push(matchedDonation);
        updatedDonationStatuses.push({ donationId: internalDonation.id, newStatus: 'reconciled', gatewayTimestamp: gatewayTxMatched.timestamp });
        report.summary.totalMatchedAmount += internalDonation.amount;
      }
      
      // Remove from unmatched internal donations
      report.unmatchedInternalDonations = report.unmatchedInternalDonations.filter(d => d.id !== internalDonation.id);

    } // else internalDonation remains in report.unmatchedInternalDonations
  }

  // Remaining gateway transactions are unmatched
  report.unmatchedGatewayTransactions = Array.from(gatewayTxMap.values());
  report.unmatchedGatewayTransactions.forEach(gt => report.summary.totalUnmatchedGatewayAmount += gt.amount);
  report.unmatchedInternalDonations.forEach(id => report.summary.totalUnmatchedInternalAmount += id.amount);
  
  console.info(`[RECON_SERVICE_INFO] Reconciliation complete. Matched: ${report.matchedTransactions.length}, Unmatched Gateway: ${report.unmatchedGatewayTransactions.length}, Unmatched Internal: ${report.unmatchedInternalDonations.length}, Discrepancies: ${report.discrepancies.length}.`);
  return { report, updatedDonationStatuses };
}
