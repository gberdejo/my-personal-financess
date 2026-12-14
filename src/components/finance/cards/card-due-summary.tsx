import { CycleChangeMark, OccurrenceStatusMark, occurrenceAmountClass } from "@/components/finance/schedule/occurrence-row";
import type { CalendarEntry } from "@/features/schedule/queries";
import { daysUntil } from "@/lib/date";
import { formatCountdown, formatEntryAmount, formatMixed, formatTransactionDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const LABELS: Record<CalendarEntry["status"], string> = {
  PENDING: "Por pagar",
  OVERDUE: "Vencido",
  PARTIAL: "Pagado en parte",
  PAID: "Pagado",
  SKIPPED: "Omitido",
};

// Vencimiento que todavía pide un pago (lo que muestran el botón Pagar y la barra fija).
export function needsPayment(status: CalendarEntry["status"]) {
  return status === "PENDING" || status === "OVERDUE" || status === "PARTIAL";
}

// Lo que falta pagar de un vencimiento de tarjeta, por moneda. En "pagado en parte"
// solo cuenta la moneda que sigue pendiente.
export function amountToPay(entry: CalendarEntry) {
  if (!needsPayment(entry.status)) return { pen: 0, usd: 0 };
  if (entry.parts) {
    return {
      pen: entry.parts.pen.settled ? 0 : entry.parts.pen.pending,
      usd: entry.parts.usd.settled ? 0 : entry.parts.usd.pending,
    };
  }
  return { pen: entry.amountPen, usd: entry.amountUsd };
}

// Bloque principal de una tarjeta: cuánto pagar, para cuándo y en qué estado está.
export function CardDueSummary({ entry, className }: { entry: CalendarEntry; className?: string }) {
  const pending = needsPayment(entry.status);
  const toPay = amountToPay(entry);
  const fromStatement = entry.statementAmount !== null || entry.statementAmountUsd !== null;

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span
        className={cn(
          "text-[10px] font-medium tracking-wide uppercase",
          entry.status === "OVERDUE" ? "text-destructive" : "text-muted-foreground"
        )}
      >
        {LABELS[entry.status]}
      </span>
      <span
        className={cn(
          "font-sans text-2xl font-semibold tabular-nums",
          entry.status === "PENDING" ? "text-foreground" : occurrenceAmountClass(entry.status)
        )}
      >
        {pending ? formatMixed(toPay.pen, toPay.usd) : formatEntryAmount(entry)}
      </span>
      <span className="text-xs text-muted-foreground">
        {entry.status === "PARTIAL"
          ? "lo que falta pagar"
          : pending
            ? fromStatement
              ? "según el estado de cuenta"
              : "estimado con los consumos del ciclo"
            : entry.status === "PAID"
              ? "pagado"
              : "este vencimiento se omitió"}
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-sm">
        <OccurrenceStatusMark status={entry.status} className="size-4" />
        <span>Paga el {formatTransactionDate(entry.dueDate)}</span>
        {pending && (
          <span className="font-heading text-muted-foreground italic">
            · {formatCountdown(daysUntil(entry.dueDate))}
          </span>
        )}
        {entry.cycleChange && <CycleChangeMark />}
      </span>
    </div>
  );
}
