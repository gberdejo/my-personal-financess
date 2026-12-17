import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CardActionsMenu } from "@/components/finance/cards/card-actions-menu";
import { CardHistoryList } from "@/components/finance/cards/card-history-list";
import { breakdownCurrencies, CardCycleBreakdown } from "@/components/finance/cards/card-cycle-breakdown";
import { CardChargesList } from "@/components/finance/cards/card-charges-list";
import { CardCycleLine } from "@/components/finance/cards/card-cycle-line";
import { CardCyclePills, type CyclePill } from "@/components/finance/cards/card-cycle-pills";
import { CardDueSummary, needsPayment } from "@/components/finance/cards/card-due-summary";
import { CardPayBar } from "@/components/finance/cards/card-pay-bar";
import { ChargeStatusChip } from "@/components/finance/cards/charge-status-chip";
import { LinkCardTransactionsDialog } from "@/components/finance/cards/link-card-transactions-dialog";
import { OccurrenceDialog } from "@/components/finance/schedule/occurrence-dialog";
import { OccurrenceDeepLink } from "@/components/finance/schedule/occurrence-deep-link";
import { OccurrenceStatusMark } from "@/components/finance/schedule/occurrence-row";
import { TransactionFormDialog } from "@/components/finance/transactions/transaction-form-dialog";
import { getAccounts } from "@/features/accounts/queries";
import { deleteCard } from "@/features/cards/actions";
import { getCardDetail } from "@/features/cards/queries";
import { getCategories, getFrequentCategoryIds, getReasonSuggestions } from "@/features/categories/queries";
import { toUTCDateInputValue } from "@/lib/date";
import { formatDayMonth, formatTransactionDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export default async function TarjetaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  // `ciclo`: "YYYY-MM" del mes del cierre. `pago`: "YYYY-MM-DD" del vencimiento
  // (lo usa el enlace de un pago de tarjeta en Transacciones). `abrir=1`: abre el modal de
  // pago de ese vencimiento (link del calendario del celular).
  searchParams: Promise<{ ciclo?: string; pago?: string; abrir?: string }>;
}) {
  const [{ id }, { ciclo, pago, abrir }] = await Promise.all([params, searchParams]);
  const detail = await getCardDetail(id, { cycle: ciclo, payment: pago });
  if (!detail) notFound();

  const [accounts, categories, incomeCategories, frequentCategoryIds, reasonSuggestions] = await Promise.all([
    getAccounts(),
    getCategories("EXPENSE"),
    getCategories("INCOME"),
    getFrequentCategoryIds(),
    getReasonSuggestions(),
  ]);

  const { card, cycle, history, charges, candidates, legacyCount, focus } = detail;
  // Ciclo elegido en el Historial (por defecto, el que toca pagar).
  const entry = cycle.entry;
  const paid = entry?.status === "PAID";
  // Un consumo está pagado si el vencimiento está pagado o su moneda ya se resolvió.
  const chargePaid = (currency: "PEN" | "USD") =>
    paid || (entry?.status === "PARTIAL" && !!entry.parts?.[currency === "USD" ? "usd" : "pen"].settled);
  // Con el ciclo pagado en parte, soles y dólares pueden tener distinto estado: va por consumo.
  const partial = entry?.status === "PARTIAL";
  // En el celular, la barra fija de pago aparece al bajar, cuando "Pagar ahora" sale de la pantalla.
  const payBar = !!focus && needsPayment(focus.entry.status);
  // Moneda sin movimiento en el ciclo: el desglose la oculta y, si todavía se puede pagar,
  // ofrece cargarle deuda desde el modal de pago.
  const shown = breakdownCurrencies(cycle.spent, entry);
  const hiddenCurrency =
    !entry || !needsPayment(entry.status)
      ? null
      : !shown.USD && !entry.parts?.usd.settled
        ? "dólares"
        : !shown.PEN && !entry.parts?.pen.settled
          ? "soles"
          : null;

  // Pestañas del celular, del ciclo más antiguo al más nuevo. Si se eligió un ciclo fuera
  // del historial (uno futuro o más viejo), se suma en su lugar.
  // Solo ciclos con vencimiento: los anteriores a la tarjeta no tienen pago ni consumos.
  const cycles = history.filter((c) => c.entry || c.isCurrent);
  const pills: CyclePill[] = [...cycles].reverse().map((c) => ({
    key: c.key,
    closing: c.closing,
    status: c.status,
    selected: c.selected,
    label: c.isCurrent ? "En curso" : formatDayMonth(c.dueDate),
  }));
  if (!pills.some((p) => p.selected)) {
    pills.push({
      key: cycle.key,
      closing: cycle.closing,
      status: entry?.status ?? null,
      selected: true,
      label: formatDayMonth(cycle.dueDate),
    });
    pills.sort((a, b) => a.key.localeCompare(b.key));
  }

  // Acción del ciclo elegido: el de "Pagar ahora" se paga arriba.
  const cycleAction = !entry
    ? null
    : paid
      ? "Ver pago"
      : entry.status === "SKIPPED"
        ? "Omitido"
        : needsPayment(entry.status) && !cycle.isFocus
          ? "Pagar este ciclo"
          : null;

  return (
    <div className={cn("flex flex-col gap-4", payBar && "pb-24 md:pb-0")}>
      {/* Blanco de 40 px: es lo que más se toca en el celular para volver. */}
      <Link
        href="/dashboard/tarjetas"
        className="-my-2 -ml-2 flex h-10 w-fit items-center gap-1 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Tarjetas
      </Link>

      {abrir === "1" && entry && (
        <OccurrenceDeepLink
          entry={entry}
          accounts={accounts}
          closeHref={`/dashboard/tarjetas/${card.id}${
            pago ? `?pago=${encodeURIComponent(pago)}` : ciclo ? `?ciclo=${encodeURIComponent(ciclo)}` : ""
          }`}
        />
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          {!card.active && (
            <span className="w-fit rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              Desactivada
            </span>
          )}
          <h1 className="truncate font-heading text-2xl font-medium italic md:text-3xl">{card.name}</h1>
        </div>
        <CardActionsMenu
          card={{
            id: card.id,
            name: card.name,
            closingDate: toUTCDateInputValue(card.nextClosing),
            dueDate: toUTCDateInputValue(card.nextDue),
            active: card.active,
          }}
          scheduleHref={`/dashboard/tarjetas/${card.id}/cronograma?year=${cycle.closing.getUTCFullYear()}`}
          onDelete={card.hasCharges ? null : deleteCard.bind(null, card.id)}
        />
      </div>

      {/* Pagar ahora: siempre el vencimiento que toca pagar, mire el ciclo que mire. La barra
          fija del celular aparece cuando esta tarjeta sale de la pantalla. */}
      <Card id="pagar-ahora">
        <CardContent className="flex flex-col gap-4">
          {focus ? (
            <>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <CardDueSummary entry={focus.entry} />
                <div className="flex items-center">
                  <OccurrenceDialog entry={focus.entry} accounts={accounts}>
                    <Button variant={payBar ? "default" : "outline"} className="h-10 px-4">
                      {focus.entry.status === "PARTIAL"
                        ? "Pagar lo que falta"
                        : payBar
                          ? "Pagar tarjeta"
                          : focus.entry.status === "SKIPPED"
                            ? "Omitido"
                            : "Ver pago"}
                    </Button>
                  </OccurrenceDialog>
                </div>
              </div>
              <CardCycleLine
                start={focus.start}
                closing={focus.closing}
                dueDate={focus.dueDate}
                overdue={focus.entry.status === "OVERDUE"}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {card.active
                ? "No hay vencimientos para pagar."
                : "La tarjeta está desactivada: no sale en el calendario ni tiene pagos pendientes."}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Historial: se elige un ciclo y se ve su resumen, sus consumos y su pago. */}
      <CardCyclePills className="lg:hidden" pills={pills} prevKey={null} nextKey={null} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="pb-0 lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2">
                {entry && <OccurrenceStatusMark status={entry.status} className="size-4" />}
                <span className="truncate">
                  {cycle.isCurrent ? "Ciclo en curso" : `Pago del ${formatDayMonth(cycle.dueDate)}`}
                </span>
              </CardTitle>
              <CardDescription>
                {cycle.isCurrent || cycle.isFuture
                  ? `Consumos desde el ${formatDayMonth(cycle.start)} · cierra el ${formatDayMonth(cycle.closing)} · paga el ${formatDayMonth(cycle.dueDate)}`
                  : `Consumos del ${formatDayMonth(cycle.start)} al ${formatDayMonth(cycle.closing)} · cerró el ${formatDayMonth(cycle.closing)}`}
                {cycle.isFocus && " · el que toca pagar"}
                {!cycle.fromSchedule && " · según la regla"}
              </CardDescription>
            </div>
            {entry && cycleAction && (
              <OccurrenceDialog entry={entry} accounts={accounts}>
                <Button size="sm" variant={cycleAction === "Pagar este ciclo" ? "default" : "outline"} className="shrink-0">
                  {cycleAction}
                </Button>
              </OccurrenceDialog>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-4 px-0">
            <div className="flex flex-col gap-4 px-(--card-spacing)">
              {!entry && (
                <p className="text-sm text-muted-foreground">
                  Este ciclo es anterior a cuando agregaste la tarjeta: su pago del {formatTransactionDate(cycle.dueDate)} no
                  está en el calendario.
                </p>
              )}
              <div className="flex flex-col gap-1.5">
                <CardCycleBreakdown spent={cycle.spent} charges={charges} entry={entry} />
                {entry && hiddenCurrency && (
                  <OccurrenceDialog entry={entry} accounts={accounts}>
                    <button
                      type="button"
                      className="flex w-fit items-center gap-1 py-1 text-xs font-medium text-primary hover:underline"
                    >
                      <Plus className="size-3" />
                      Agregar deuda en {hiddenCurrency}
                    </button>
                  </OccurrenceDialog>
                )}
              </div>

              {legacyCount > 0 && (
                <p className="flex items-start gap-1.5 rounded-md bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
                  <Info className="mt-px size-3.5 shrink-0" />
                  {legacyCount === 1
                    ? "Hay 1 gasto con tarjeta de crédito en este ciclo que se descontó de una cuenta."
                    : `Hay ${legacyCount} gastos con tarjeta de crédito en este ciclo que se descontaron de una cuenta.`}{" "}
                  Si son de esta tarjeta, pasalos con el botón “Pasar” de Consumos: dejan de restar de su cuenta y se
                  pagan con el periodo.
                </p>
              )}
            </div>

            <section className="flex flex-col">
              <div className="flex items-center justify-between gap-2 border-t px-(--card-spacing) py-3">
                <h2 className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  Consumos
                  {charges.length > 0 && !partial && (
                    <ChargeStatusChip status={chargePaid("PEN") ? "PAID" : "PENDING"} />
                  )}
                </h2>
                <div className="flex shrink-0 items-center gap-2">
                  <LinkCardTransactionsDialog cardId={card.id} cardName={card.name} candidates={candidates} />
                  {card.active && (
                    <TransactionFormDialog
                      accounts={accounts}
                      incomeCategories={incomeCategories}
                      expenseCategories={categories}
                      frequentCategoryIds={frequentCategoryIds}
                      reasonSuggestions={reasonSuggestions}
                      defaultKind="EXPENSE"
                      defaultPaymentMethod="CREDIT_CARD"
                      defaultCardId={card.id}
                      trigger={
                        <Button variant="outline" size="sm">
                          <Plus />
                          Consumo
                        </Button>
                      }
                    />
                  )}
                </div>
              </div>
              {charges.length === 0 ? (
                <p className="border-t px-(--card-spacing) py-4 text-sm text-muted-foreground">
                  No hay consumos con esta tarjeta en este ciclo.
                </p>
              ) : (
                <CardChargesList
                  charges={charges}
                  rowStatus={partial ? (t) => (chargePaid(t.currency) ? "PAID" : "PENDING") : null}
                  context={{ accounts, categories, frequentCategoryIds, reasonSuggestions }}
                />
              )}
            </section>
          </CardContent>
        </Card>

        <Card className="hidden self-start pb-0 lg:flex">
          <CardHeader>
            <CardTitle>Historial</CardTitle>
            <CardDescription>Elegí un ciclo para ver sus consumos y su pago.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <CardHistoryList cycles={cycles} />
          </CardContent>
        </Card>
      </div>

      {focus && <CardPayBar entry={focus.entry} accounts={accounts} watchId="pagar-ahora" />}
    </div>
  );
}
