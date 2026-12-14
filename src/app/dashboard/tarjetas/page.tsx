import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CardFormDialog } from "@/components/finance/cards/card-form-dialog";
import { CardCycleLine } from "@/components/finance/cards/card-cycle-line";
import { amountToPay, CardDueSummary, needsPayment } from "@/components/finance/cards/card-due-summary";
import { OccurrenceDialog } from "@/components/finance/schedule/occurrence-dialog";
import { getAccounts } from "@/features/accounts/queries";
import { getCards, type CardSummary } from "@/features/cards/queries";
import { daysUntil } from "@/lib/date";
import { formatCountdown, formatDayMonth, formatMixed, roundMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

// Frase de resumen: lo vencido, lo que falta pagar en total y cuándo es el próximo pago.
function DueSentence({ cards }: { cards: CardSummary[] }) {
  const due = cards.flatMap((card) =>
    card.active && card.next && needsPayment(card.next.status) ? [card.next] : []
  );
  if (due.length === 0) return null;

  const sum = (items: typeof due) =>
    items.reduce(
      (total, next) => {
        const part = amountToPay(next.entry);
        return { pen: roundMoney(total.pen + part.pen), usd: roundMoney(total.usd + part.usd) };
      },
      { pen: 0, usd: 0 }
    );
  const overdue = due.filter((next) => next.status === "OVERDUE");
  const overdueTotal = sum(overdue);
  const total = sum(due);
  const upcoming = due
    .filter((next) => next.status !== "OVERDUE")
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())[0];

  return (
    <p className="text-sm text-muted-foreground tabular-nums">
      {overdue.length > 0 && (
        <>
          <span className="font-medium text-destructive">
            {formatMixed(overdueTotal.pen, overdueTotal.usd)} vencido
          </span>
          {" · "}
        </>
      )}
      Por pagar <span className="font-medium text-foreground">{formatMixed(total.pen, total.usd)}</span> en{" "}
      {due.length === 1 ? "1 tarjeta" : `${due.length} tarjetas`}
      {upcoming && (
        <>
          {" · "}el próximo pago es el {formatDayMonth(upcoming.dueDate)}{" "}
          <span className="font-heading italic">({formatCountdown(daysUntil(upcoming.dueDate))})</span>
        </>
      )}
    </p>
  );
}

export default async function TarjetasPage() {
  const [cards, accounts] = await Promise.all([getCards(), getAccounts()]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-heading text-2xl font-medium italic md:text-3xl">Tarjetas</h1>
          <CardFormDialog />
        </div>
        <DueSentence cards={cards} />
      </div>

      {cards.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Sin tarjetas todavía</CardTitle>
            <CardDescription>
              Agregá tus tarjetas de crédito con sus fechas de cierre y pago. Un gasto con tarjeta queda como consumo
              pendiente: no sale de tu cuenta hasta que pagás el periodo. Acá ves cuánto consumiste en cada ciclo, y
              al pagarlo se registra un solo pago desde la cuenta que elijas.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const href = `/dashboard/tarjetas/${card.id}`;
            const next = card.next;
            const entryCycle = next?.entry.cycle ?? null;
            return (
              <Card
                key={card.id}
                className={cn("h-full transition-colors hover:border-primary/40", !card.active && "opacity-60")}
              >
                <CardHeader>
                  <span className="w-fit rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                    {card.active ? "Tarjeta de crédito" : "Desactivada"}
                  </span>
                  <CardTitle className="text-lg">
                    <Link href={href} className="hover:underline">
                      {card.name}
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-4">
                  {next ? (
                    <CardDueSummary entry={next.entry} />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {card.active ? "Sin vencimientos próximos." : "No sale en el calendario mientras esté desactivada."}
                    </p>
                  )}

                  {next && entryCycle && (
                    <CardCycleLine
                      start={entryCycle.start}
                      closing={entryCycle.closing}
                      dueDate={next.dueDate}
                      overdue={next.status === "OVERDUE"}
                    />
                  )}

                  {card.current && (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Ciclo actual · del {formatDayMonth(card.current.start)} al {formatDayMonth(card.current.closing)}
                      {" · "}
                      <span className="font-medium text-expense">
                        {formatMixed(card.current.spent.pen, card.current.spent.usd)}
                      </span>{" "}
                      consumido
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                    {next && needsPayment(next.status) ? (
                      <OccurrenceDialog entry={next.entry} accounts={accounts}>
                        <Button className="h-10 px-4">
                          {next.status === "PARTIAL" ? "Pagar lo que falta" : "Pagar"}
                        </Button>
                      </OccurrenceDialog>
                    ) : (
                      <span />
                    )}
                    <Button asChild variant="ghost" className="h-10">
                      <Link href={href}>
                        Ver detalle
                        <ArrowRight />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
