"use server";

import { getDashboardSummaryForRange } from "./queries";

// `account` y `card`: ALL, NONE o un id (ver `features/dashboard/filters.ts`).
export async function getDashboardSummaryForRangeAction(startIso: string, endIso: string, account: string, card: string) {
  return getDashboardSummaryForRange(new Date(startIso), new Date(endIso), account, card);
}
