import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarRange, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CardFormDialog } from "@/components/finance/cards/card-form-dialog";
import { CardCycleBreakdown } from "@/components/finance/cards/card-cycle-breakdown";
import { CardChargesList } from "@/components/finance/cards/card-charges-list";
import { CardCycleLine } from "@/components/finance/cards/card-cycle-line";
import { CardCyclePills, type CyclePill } from "@/components/finance/cards/card-cycle-pills";
import { CardDueSummary, needsPayment } from "@/components/finance/cards/card-due-summary";
import { CardPayBar } from "@/components/finance/cards/card-pay-bar";
import { ChargeStatusChip } from "@/components/finance/cards/charge-status-chip";
import { ConfirmDeleteButton } from "@/components/finance/shared/confirm-delete-button";
import { LinkCardTransactionsDialog } from "@/components/finance/cards/link-card-transactions-dialog";
import { OccurrenceDialog } from "@/components/finance/schedule/occurrence-dialog";
import { OccurrenceStatusMark } from "@/components/finance/schedule/occurrence-row";
import { getAccounts } from "@/features/accounts/queries";
import { deleteCard } from "@/features/cards/actions";
import { getCardDetail } from "@/features/cards/queries";
import { getCategories, getFrequentCategoryIds, getReasonSuggestions } from "@/features/categories/queries";
import { monthLabel, toUTCDateInputValue } from "@/lib/date";
import { formatCurrency, formatDayMonth, formatMixed, formatTransactionDate, formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

// "Noviembre de 2026" del mes del cierre.
function cycleTitle(closing: Date) {
  return monthLabel(closing.getUTCFullYear(), closing.getUTCMonth() + 1);
}

export default async function TarjetaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  // `ciclo`: "YYYY-MM" del mes del cierre. `pago`: "YYYY-MM-DD" del vencimiento
  // (lo usa el enlace de un pago de tarjeta en Transacciones).
  searchParams: Promise<{ ciclo?: string; pago?: string }>;
}) {
  const [{ id }, { ciclo, pago }] = await Promise.all([params, searchParams]);
  const detail = await getCardDetail(id, { cycle: ciclo, payment: pago });
  if (!detail) notFound();

  const [accounts, categories, frequentCategoryIds, reasonSuggestions] = await Promise.all([
    getAccounts(),
    getCategories("EXPENSE"),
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
  // En el celular, la barra fija es el único botón de pago mientras falte pagar.
  const payBar = !!focus && needsPayment(focus.entry.status);

  // Pestañas del celular, del ciclo más antiguo al más nuevo. Si se eligió un ciclo fuera
  // del historial (uno futuro o más viejo), se suma en su lugar.
  const pills: CyclePill[] = [...history].reverse().map((c) => ({
    key: c.key,
    closing: c.closing,
    status: c.status,
    selected: c.selected,
    label: c.isCurrent ? "En curso" : undefined,
  }));
  if (!pills.some((p) => p.selected)) {
    pills.push({ key: cycle.key, closing: cycle.closing, status: entry?.status ?? null, selected: true });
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
      <Link
        href="/dashboard/tarjetas"
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Tarjetas
      </Link>

      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="w-fit rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
            {card.active ? "Tarjeta de crédito" : "Desactivada"}
          </span>
          <h1 className="truncate font-heading text-2xl font-medium italic md:text-3xl">{card.name}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <CardFormDialog
            card={{
              id: card.id,
              name: card.name,
              closingDate: toUTCDateInputValue(card.nextClosing),
              dueDate: toUTCDateInputValue(card.nextDue),
              active: card.active,
            }}
          />
          <Button asChild variant="outline" size="sm" className="max-sm:size-8 max-sm:px-0">
            <Link href={`/dashboard/tarjetas/${card.id}/cronograma?year=${cycle.closing.getUTCFullYear()}`}>
              <CalendarRange />
              <span className="max-sm:sr-only">Cronograma</span>
            </Link>
          </Button>
          {!card.hasCharges && (
            <ConfirmDeleteButton
              title={`¿Eliminar “${card.name}”?`}
              description="Se borran su cronograma, la deuda ingresada, y deja de salir en el calendario. Los pagos que ya hiciste se conservan en su cuenta."
              onConfirm={deleteCard.bind(null, card.id)}
            />
          )}
        </div>
      </div>

      {/* Pagar ahora: siempre el vencimiento que toca pagar, mire el ciclo que mire. */}
      <Card>
        <CardContent className="flex flex-col gap-4">
          {focus ? (
            <>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <CardDueSummary entry={focus.entry} />
                {/* En el celular, mientras falte pagar, el botón está en la barra fija. */}
                <div className={cn("flex items-center", payBar && "max-md:hidden")}>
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
      <CardCyclePills className="lg:hidden" pills={pills} prevKey={pills[0]?.selected ? cycle.prevKey : null} nextKey={null} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="pb-0 lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2">
                {entry && <OccurrenceStatusMark status={entry.status} className="size-4" />}
                <span className="truncate">{cycleTitle(cycle.closing)}</span>
              </CardTitle>
              <CardDescription>
                {cycle.isCurrent
                  ? `En curso · cierra el ${formatDayMonth(cycle.closing)}`
                  : cycle.isFuture
                    ? `Ciclo siguiente · cierra el ${formatDayMonth(cycle.closing)}`
                    : `Cerró el ${formatDayMonth(cycle.closing)}`}
                {" · pago el "}
                {formatDayMonth(cycle.dueDate)}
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
              <p className="text-xs text-muted-foreground">
                Consumos del {formatDayMonth(cycle.start)} al {formatDayMonth(cycle.closing)}
              </p>
              <CardCycleBreakdown spent={cycle.spent} charges={charges} entry={entry} />

              {legacyCount > 0 && (
                <p className="flex items-start gap-1.5 rounded-md bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
                  <Info className="mt-px size-3.5 shrink-0" />
                  {legacyCount === 1
                    ? "Hay 1 gasto con tarjeta de crédito en este ciclo que se descontó de una cuenta."
                    : `Hay ${legacyCount} gastos con tarjeta de crédito en este ciclo que se descontaron de una cuenta.`}{" "}
                  Si son de esta tarjeta, pasalos con “Pasar gastos a la tarjeta”: dejan de restar de su cuenta y se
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
                <LinkCardTransactionsDialog cardId={card.id} cardName={card.name} candidates={candidates} />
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
            <CardDescription>Lo consumido y lo pagado en cada ciclo.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <ul>
              {history.map((c) => (
                <li key={c.key} className="border-t">
                  <Link
                    href={`?ciclo=${c.key}`}
                    aria-current={c.selected ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60",
                      c.selected && "bg-muted/60"
                    )}
                  >
                    {c.status ? (
                      <OccurrenceStatusMark status={c.status} />
                    ) : (
                      <span aria-hidden className="size-5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {c.isCurrent ? "En curso" : cycleTitle(c.closing)}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.paid
                          ? `Pagaste ${formatMixed(c.paid.pen, c.paid.usd)}${c.status === "PARTIAL" ? " (en parte)" : ""}`
                          : c.status === "OVERDUE"
                            ? `Vencido el ${formatDayMonth(c.dueDate)}`
                            : c.status === "SKIPPED"
                              ? "Omitido"
                              : c.isCurrent
                                ? `Cierra el ${formatDayMonth(c.closing)}`
                                : c.isFocus
                                  ? `Por pagar · vence el ${formatDayMonth(c.dueDate)}`
                                  : `${formatDayMonth(c.start)} – ${formatDayMonth(c.closing)} · paga ${formatDayMonth(c.dueDate)}`}
                      </p>
                    </div>
                    {/* Soles y dólares en líneas separadas: juntos no dejan lugar al nombre del ciclo. */}
                    <span className="flex shrink-0 flex-col items-end text-sm font-semibold text-expense tabular-nums">
                      {(c.spent.pen > 0 || c.spent.usd <= 0) && <span>{formatCurrency(c.spent.pen)}</span>}
                      {c.spent.usd > 0 && <span>{formatUsd(c.spent.usd)}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {focus && <CardPayBar entry={focus.entry} accounts={accounts} />}
    </div>
  );
}
