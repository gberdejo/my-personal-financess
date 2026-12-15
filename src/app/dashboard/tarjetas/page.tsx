import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CardFormDialog } from "@/components/finance/cards/card-form-dialog";
import { CardCycleLine } from "@/components/finance/cards/card-cycle-line";
import { amountToPay, CardDueSummary } from "@/components/finance/cards/card-due-summary";
import { OccurrenceDialog } from "@/components/finance/schedule/occurrence-dialog";
import { OccurrenceStatusMark } from "@/components/finance/schedule/occurrence-row";
import { getAccounts } from "@/features/accounts/queries";
import { getCards, type CardSummary } from "@/features/cards/queries";
import { daysUntil } from "@/lib/date";
import { formatCountdown, formatDayMonth, formatMixed, roundMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

// ¿La tarjeta tiene algo por pagar? Un vencimiento vencido, pagado en parte o pendiente con
// el ciclo ya cerrado. Si solo tiene el ciclo en curso (todavía abierto) o ya pagó, está al día.
function hasDue(card: CardSummary) {
  const next = card.next;
  if (!card.active || !next) return false;
  if (next.status === "OVERDUE" || next.status === "PARTIAL") return true;
  return next.status === "PENDING" && !next.entry.cycle?.open;
}

// Frase de resumen: lo vencido, lo que falta pagar en total y cuándo es el próximo pago.
function DueSentence({ cards }: { cards: CardSummary[] }) {
  const due = cards.flatMap((card) => (hasDue(card) && card.next ? [card.next] : []));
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
  // Las que piden acción van grandes arriba; las demás, en filas compactas (desactivadas al final).
  const dueCards = cards.filter(hasDue);
  const restCards = cards.filter((card) => !hasDue(card));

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
        <>
          {dueCards.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {dueCards.map((card) => (
                <DueCard key={card.id} card={card} accounts={accounts} />
              ))}
            </div>
          )}

          {restCards.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">Al día</h2>
              <Card className="gap-0 py-0">
                <ul className="divide-y">
                  {restCards.map((card) => (
                    <UpToDateRow key={card.id} card={card} />
                  ))}
                </ul>
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}

// Tarjeta con algo por pagar: toda la tarjeta abre el detalle (link estirado sobre la Card) y
// Pagar queda por encima para pagar sin entrar.
function DueCard({ card, accounts }: { card: CardSummary; accounts: { id: string; name: string }[] }) {
  const next = card.next!;
  const entryCycle = next.entry.cycle;
  return (
    <Card className="relative h-full transition-colors hover:ring-primary/30 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring/50">
      <CardHeader>
        <CardTitle className="text-lg">
          <Link
            href={`/dashboard/tarjetas/${card.id}`}
            className="flex items-center gap-1 outline-none after:absolute after:inset-0 after:rounded-xl"
          >
            <span className="truncate">{card.name}</span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <CardDueSummary entry={next.entry} />
          <OccurrenceDialog entry={next.entry} accounts={accounts}>
            <Button className="relative z-10 h-10 shrink-0 px-4">
              {next.status === "PARTIAL" ? "Pagar lo que falta" : "Pagar"}
            </Button>
          </OccurrenceDialog>
        </div>

        {entryCycle && (
          <CardCycleLine
            start={entryCycle.start}
            closing={entryCycle.closing}
            dueDate={next.dueDate}
            overdue={next.status === "OVERDUE"}
          />
        )}

        {card.current && (
          <p className="text-xs text-muted-foreground tabular-nums">
            Llevás{" "}
            <span className="font-medium text-expense">
              {formatMixed(card.current.spent.pen, card.current.spent.usd)}
            </span>{" "}
            en el ciclo en curso · cierra el {formatDayMonth(card.current.closing)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// Tarjeta al día (o desactivada): una fila con lo consumido en el ciclo en curso.
function UpToDateRow({ card }: { card: CardSummary }) {
  const next = card.next;
  const spent = card.current?.spent ?? { pen: 0, usd: 0 };
  const context = !card.active
    ? "Desactivada"
    : next?.status === "PAID"
      ? `Pagado · vencimiento del ${formatDayMonth(next.dueDate)}`
      : card.current
        ? `Cierra el ${formatDayMonth(card.current.closing)} · paga el ${formatDayMonth(card.current.dueDate)}`
        : "Sin vencimientos próximos";

  return (
    <li className={cn(!card.active && "opacity-60")}>
      <Link
        href={`/dashboard/tarjetas/${card.id}`}
        className="flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60"
      >
        {next && card.active ? (
          <OccurrenceStatusMark status={next.status} />
        ) : (
          <span aria-hidden className="size-5 shrink-0" />
        )}
        <span className="block min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{card.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{context}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span
            className={cn(
              "text-sm font-semibold tabular-nums",
              spent.pen > 0 || spent.usd > 0 ? "text-expense" : "text-muted-foreground"
            )}
          >
            {formatMixed(spent.pen, spent.usd)}
          </span>
          <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">consumido</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
