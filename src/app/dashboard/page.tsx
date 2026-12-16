import { DashboardOverview } from "@/components/finance/dashboard/dashboard-overview";
import { getAccounts } from "@/features/accounts/queries";
import { ALL, NONE } from "@/features/dashboard/filters";
import { getDashboardSummaryForRange } from "@/features/dashboard/queries";
import { toUTCDateInputValue } from "@/lib/date";
import { getPresetRange, periodNowInLima } from "@/lib/period";

export default async function DashboardPage() {
  // Carga inicial: últimos 7 días, todas las cuentas y ninguna tarjeta.
  const range = getPresetRange("last7Days", "", "", periodNowInLima());
  if (!range) throw new Error("No se pudo calcular el rango de los últimos 7 días");
  const [accounts, summary] = await Promise.all([
    getAccounts(),
    getDashboardSummaryForRange(range.start, range.end, ALL, NONE),
  ]);

  return (
    <DashboardOverview
      initialSummary={summary}
      initialStart={toUTCDateInputValue(range.start)}
      accounts={accounts}
    />
  );
}
