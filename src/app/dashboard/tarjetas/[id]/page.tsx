import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarRange, ChevronLeft, ChevronRight, Info } from "lucide-react";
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
import { formatCurrency, formatDayMonth, formatTransactionDate, formatUsd } from "@/lib/format";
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

  const { card, cycle, history, charges, candidates, legacyCount } = detail;
  const entry = cycle.entry;
  const paid = entry?.status === "PAID";
  // Un consumo está pagado si el vencimiento está pagado o su moneda ya se resolvió.
  const chargePaid = (currency: "PEN" | "USD") =>
    paid || (entry?.status === "PARTIAL" && !!entry.parts?.[currency === "USD" ? "usd" : "pen"].settled);
  // Con el ciclo pagado en parte, soles y dólares pueden tener distinto estado: va por consumo.
  const partial = entry?.status === "PARTIAL";
  // En el celular, la barra fija es el único botón de pago mientras falte pagar.
  const payBar = !!entry && needsPayment(entry.status);

  // Pastillas del celular, del ciclo más antiguo al más nuevo. Si se eligió un ciclo fuera
  // del historial (uno futuro o más viejo), se suma en su lugar.
  const pills: CyclePill[] = [...history].reverse().map((c) => ({
    key: c.key,
    closing: c.closing,
    status: c.status,
    selected: c.selected,
  }));
  if (!pills.some((p) => p.selected)) {
    pills.push({ key: cycle.key, closing: cycle.closing, status: entry?.status ?? null, selected: true });
    pills.sort((a, b) => a.key.localeCompare(b.key));
  }
  const selectedAt = pills.findIndex((p) => p.selected);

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

      <CardCyclePills
        className="md:hidden"
        pills={pills}
        prevKey={selectedAt === 0 ? cycle.prevKey : null}
        nextKey={selectedAt === pills.length - 1 ? cycle.nextKey : null}
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div className="min-w-0">
            <CardDescription>
              {cycle.isCurrent ? "Ciclo actual" : cycle.isFuture ? "Ciclo siguiente" : "Ciclo anterior"}
              {!cycle.fromSchedule && " · según la regla"}
            </CardDescription>
            <CardTitle className="truncate">Cierre de {cycleTitle(cycle.closing).toLowerCase()}</CardTitle>
          </div>
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <Button asChild variant="outline" size="icon">
              <Link href={`?ciclo=${cycle.prevKey}`}>
                <ChevronLeft className="size-4" />
                <span className="sr-only">Ciclo anterior</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="icon">
              <Link href={`?ciclo=${cycle.nextKey}`}>
                <ChevronRight className="size-4" />
                <span className="sr-only">Ciclo siguiente</span>
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {entry ? (
            <>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <CardDueSummary entry={entry} />
                <div className="flex flex-wrap items-center gap-2">
                  <OccurrenceDialog entry={entry} accounts={accounts}>
                    <Button
                      variant={paid ? "outline" : "default"}
                      className={cn("h-10 px-4", payBar && "max-md:hidden")}
                    >
                      {paid
                        ? "Ver pago"
                        : entry.status === "SKIPPED"
                          ? "Omitida"
                          : entry.status === "PARTIAL"
                            ? "Pagar lo que falta"
                            : "Pagar tarjeta"}
                    </Button>
                  </OccurrenceDialog>
                  <Button asChild variant="ghost" className="h-10">
                    <Link href={`/dashboard/tarjetas/${card.id}/${entry.dueDateValue}`}>
                      Deuda del estado de cuenta
                      <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </div>
              <CardCycleLine
                start={cycle.start}
                closing={cycle.closing}
                dueDate={cycle.dueDate}
                overdue={entry.status === "OVERDUE"}
              />
            </>
          ) : (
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
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="pb-0 lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="flex flex-wrap items-center gap-2">
                Consumos del ciclo
                {charges.length > 0 && !partial && <ChargeStatusChip status={chargePaid("PEN") ? "PAID" : "PENDING"} />}
              </CardTitle>
              <CardDescription>No salen de ninguna cuenta hasta que pagás el periodo.</CardDescription>
            </div>
            <LinkCardTransactionsDialog cardId={card.id} cardName={card.name} candidates={candidates} />
          </CardHeader>
          <CardContent className="px-0">
            {charges.length === 0 ? (
              <p className="border-t px-4 py-4 text-sm text-muted-foreground">
                No hay consumos con esta tarjeta en este ciclo.
              </p>
            ) : (
              <CardChargesList
                charges={charges}
                rowStatus={partial ? (t) => (chargePaid(t.currency) ? "PAID" : "PENDING") : null}
                context={{ accounts, categories, frequentCategoryIds, reasonSuggestions }}
              />
            )}
          </CardContent>
        </Card>

        <Card className="hidden pb-0 md:flex">
          <CardHeader>
            <CardTitle>Periodos</CardTitle>
            <CardDescription>Consumos de los últimos ciclos.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <ul>
              {history.map((c) => (
                <li key={c.key} className="border-t">
                  <Link
                    href={`?ciclo=${c.key}`}
                    className={cn(
                      "flex items-center gap-3 px-4 py-2.5 hover:bg-muted/60",
                      c.selected && "bg-muted/60"
                    )}
                  >
                    {c.status ? (
                      <OccurrenceStatusMark status={c.status} />
                    ) : (
                      <span aria-hidden className="size-5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{cycleTitle(c.closing)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDayMonth(c.start)} – {formatDayMonth(c.closing)} · paga {formatDayMonth(c.dueDate)}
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

      {entry && <CardPayBar entry={entry} accounts={accounts} />}
    </div>
  );
}
