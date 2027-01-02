/**
 * dashboardService.offline.ts
 *
 * Drop-in replacement for getDashboardStats.
 * When offline, computes stats from cached patients + payments.
 *
 * The money rules here must stay identical to `revenue_statistics` in
 * migration 020, or the totals would change the moment the doctor loses
 * signal: earnings are SUM(amount_paid) and outstanding is
 * SUM(amount - amount_paid), over every payment.
 */

import * as dashboardService from '@/services/dashboardService';
import type { DashboardStats } from '@/services/dashboardService';
import type { Patient, Payment } from '@/types';
import { getIsOnline } from '@/lib/networkState';
import * as offlineCache from '@/lib/offlineCache';
import { collectedAmount, outstandingAmount } from '@/lib/paymentTotals';

export type { DashboardStats };

function computeStatsFromCache(patients: Patient[], payments: Payment[]): DashboardStats {
  let totalEarnings = 0;
  let outstanding = 0;

  for (const p of payments) {
    totalEarnings += collectedAmount(p);
    outstanding += outstandingAmount(p);
  }

  return {
    activePatients: patients.filter((p) => p.is_active).length,
    totalPatients: patients.length,
    totalEarnings,
    outstanding,
  };
}

export async function getDashboardStats(): Promise<{
  data: DashboardStats | null;
  error: string | null;
}> {
  if (getIsOnline()) {
    try {
      return await dashboardService.getDashboardStats();
    } catch {
      // Fall through to offline computation
    }
  }

  // Offline: compute from cached data
  const [patients, payments] = await Promise.all([
    offlineCache.getCollection<Patient>('patients'),
    offlineCache.getCollection<Payment>('payments'),
  ]);

  const stats = computeStatsFromCache(patients ?? [], payments ?? []);
  return { data: stats, error: null };
}
