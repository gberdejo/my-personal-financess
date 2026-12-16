"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCreditCards } from "@/components/finance/cards/credit-cards-context";
import { CategoryPieChart } from "@/components/finance/dashboard/category-pie-chart";
import { PaymentMethodBreakdown } from "@/components/finance/dashboard/payment-method-breakdown";
import { RecurringExpensesList } from "@/components/finance/dashboard/recurring-expenses-list";
import { TopExpensesList } from "@/components/finance/dashboard/top-expenses-list";
import { PeriodRangeFilter, type PeriodSelection } from "@/components/finance/shared/period-range-filter";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getDashboardSummaryForRangeAction } from "@/features/dashboard/actions";
import { ALL, NONE } from "@/features/dashboard/filters";
import type { DashboardSummary } from "@/features/dashboard/queries";
import { getPresetRange } from "@/lib/period";
import { toDateInputValue } from "@/lib/date";
import { formatCurrency, formatTransactionDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type AccountOption = { id: string; name: string };
type TransactionRow = DashboardSummary["transactions"][number];

export function DashboardOverview({
  initialSummary,
  initialStart,
  accounts,
}: {
  initialSummary: DashboardSummary;
  initialStart: string;
  accounts: AccountOption[];
}) {
  const cards = useCreditCards();
  const [draftSelection, setDraftSelection] = useState<PeriodSelection>(() => ({
    preset: "last7Days",
    customStart: initialStart,
    customEnd: toDateInputValue(new Date()),
  }));
  const [draftAccount, setDraftAccount] = useState<string>(ALL);
  const [draftCard, setDraftCard] = useState<string>(NONE);
  // Filtros con los que se trajo el resumen que se está mostrando.
  const [applied, setApplied] = useState(() => ({
    selection: draftSelection,
    account: draftAccount,
    card: draftCard,
  }));
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [isPending, startTransition] = useTransition();

  const nothingChosen = draftAccount === NONE && draftCard === NONE;
  const hasChanges =
    draftAccount !== applied.account ||
    draftCard !== applied.card ||
    draftSelection.preset !== applied.selection.preset ||
    draftSelection.customStart !== applied.selection.customStart ||
    draftSelection.customEnd !== applied.selection.customEnd;

  // Nombre de lo que muestra cada métrica, según los filtros aplicados.
  const accountLabel =
    applied.account === ALL ? null : (accounts.find((a) => a.id === applied.account)?.name ?? null);
  const cardLabel = applied.card === ALL ? null : (cards.find((c) => c.id === applied.card)?.name ?? null);

  function handleSearch() {
    const range = getPresetRange(draftSelection.preset, draftSelection.customStart, draftSelection.customEnd);
    if (!range || nothingChosen) return;
    const next = { selection: draftSelection, account: draftAccount, card: draftCard };
    startTransition(async () => {
      const result = await getDashboardSummaryForRangeAction(
        range.start.toISOString(),
        range.end.toISOString(),
        next.account,
        next.card
      );
      setSummary(result);
      setApplied(next);
    });
  }

  return (
    <div className={`flex flex-col gap-4 transition-opacity ${isPending ? "opacity-60" : ""}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-heading text-2xl font-medium italic md:text-3xl">Resumen</h1>
        <div className="flex flex-col gap-1.5 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            {accounts.length > 0 && (
              <Select value={draftAccount} onValueChange={setDraftAccount}>
                <SelectTrigger aria-label="Cuenta" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas las cuentas</SelectItem>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                  <SelectSeparator />
                  <SelectItem value={NONE}>Ninguna cuenta</SelectItem>
                </SelectContent>
              </Select>
            )}
            {cards.length > 0 && (
              <Select value={draftCard} onValueChange={setDraftCard}>
                <SelectTrigger aria-label="Tarjeta de crédito" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Ninguna tarjeta</SelectItem>
                  <SelectSeparator />
                  <SelectItem value={ALL}>Todas las tarjetas</SelectItem>
                  {cards.map((card) => (
                    <SelectItem key={card.id} value={card.id}>
                      {card.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <PeriodRangeFilter value={draftSelection} onApply={setDraftSelection} applyLabel="Listo" />
            <Button onClick={handleSearch} disabled={isPending || !hasChanges || nothingChosen}>
              <Search className="size-4" data-icon="inline-start" />
              {isPending ? "Buscando…" : "Buscar"}
            </Button>
          </div>
          {nothingChosen ? (
            <p className="text-xs text-muted-foreground">Elegí una cuenta o una tarjeta para buscar.</p>
          ) : (
            hasChanges &&
            !isPending && <p className="text-xs text-muted-foreground">Presiona Buscar para actualizar el resumen.</p>
          )}
        </div>
      </div>

      {summary.accounts && (
        <section aria-label="Cuentas" className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">
            Lo que entró y salió de {accountLabel ? <span className="font-medium text-foreground">{accountLabel}</span> : "tus cuentas"}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Balance del periodo"
              value={summary.accounts.balance}
              className={summary.accounts.balance < 0 ? "text-expense" : undefined}
            />
            <Metric label="Ingresos" value={summary.accounts.income} className="text-income" />
            <Metric label="Gastos" value={summary.accounts.expense} className="text-expense" />
            <Metric
              label="Pagos de tarjeta"
              value={summary.accounts.cardPayments}
              hint="salió de la cuenta · no es gasto"
            />
          </div>
        </section>
      )}

      {summary.cards && <CardChargesMetric data={summary.cards} cardName={cardLabel} />}

      {summary.accounts && summary.cards && (
        <p className="text-sm text-muted-foreground tabular-nums">
          Gastaste <span className="font-medium text-foreground">{formatCurrency(summary.spent)}</span>:{" "}
          {formatCurrency(summary.accounts.expense)} de {accountLabel ?? "tus cuentas"} +{" "}
          {formatCurrency(summary.cards.consumed)} con {cardLabel ?? "tarjeta"}.
          {summary.accounts.cardPayments > 0 && (
            <>
              {" "}
              Los <span className="font-medium text-foreground">{formatCurrency(summary.accounts.cardPayments)}</span> de
              pagos de tarjeta no se suman: pagan consumos que ya se contaron cuando compraste.
            </>
          )}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryPieChart data={summary.expenseByCategory} />

        <PaymentMethodBreakdown data={summary.expenseByPaymentMethod} totalExpense={summary.spent} />

        <TopExpensesList transactions={summary.transactions} totalExpense={summary.spent} />

        <RecurringExpensesList transactions={summary.transactions} />

        <Card>
          <CardHeader>
            <CardTitle>Transacciones del periodo</CardTitle>
            <CardDescription>
              <Link href="/dashboard/transacciones" className="hover:underline">
                Ver todas
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {summary.transactions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay transacciones en este periodo.</p>
            ) : (
              <div className="flex max-h-96 flex-col divide-y overflow-y-auto">
                {summary.transactions.map((t) => (
                  <SummaryTransactionRow key={t.id} transaction={t} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  className,
  hint,
}: {
  label: string;
  value: number;
  className?: string;
  // Aclaración corta debajo del monto.
  hint?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={cn("font-sans text-2xl not-italic font-semibold tabular-nums", className)}>
          {formatCurrency(value)}
        </CardTitle>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardHeader>
    </Card>
  );
}

// Consumos con tarjeta del periodo: no salieron de ninguna cuenta hasta que se paga la tarjeta.
function CardChargesMetric({
  data,
  cardName,
}: {
  data: NonNullable<DashboardSummary["cards"]>;
  cardName: string | null;
}) {
  const paidShare = data.consumed > 0 ? (data.paid / data.consumed) * 100 : 0;
  return (
    <Card>
      <CardContent className="grid gap-4 sm:grid-cols-[1fr_minmax(0,18rem)] sm:items-end">
        <div className="flex flex-col gap-1.5">
          <CardDescription>Consumos con {cardName ?? "tarjetas"}</CardDescription>
          <CardTitle className="font-sans text-2xl not-italic font-semibold tabular-nums text-expense">
            {formatCurrency(data.consumed)}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {data.count === 1 ? "1 consumo" : `${data.count} consumos`} · no salen de tus cuentas hasta que pagás la tarjeta
          </p>
        </div>
        {data.consumed > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-4 text-xs text-muted-foreground tabular-nums">
              <span>
                Pagado <span className="font-medium text-foreground">{formatCurrency(data.paid)}</span>
              </span>
              <span>
                Pendiente <span className="font-medium text-foreground">{formatCurrency(data.pending)}</span>
              </span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${paidShare}%` }} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryTransactionRow({ transaction: t }: { transaction: TransactionRow }) {
  const isCardPayment = t.kind === "CARD_PAYMENT";
  const details = isCardPayment
    ? ["Pago de tarjeta", t.accountName, "no suma en gastos"]
    : t.chargeStatus
      ? [t.categoryName, t.cardName, t.chargeStatus === "PAID" ? "Pagado" : "Pendiente"]
      : [t.categoryName];
  return (
    <div className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{t.reason || t.categoryName}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[...details.filter(Boolean), formatTransactionDate(t.date)].join(" · ")}
        </p>
      </div>
      <span
        className={cn(
          "shrink-0 text-sm font-medium tabular-nums",
          t.kind === "INCOME" ? "text-income" : isCardPayment ? "text-muted-foreground" : "text-expense"
        )}
      >
        {t.kind === "INCOME" ? "+" : "-"}
        {formatCurrency(t.amount)}
      </span>
    </div>
  );
}
