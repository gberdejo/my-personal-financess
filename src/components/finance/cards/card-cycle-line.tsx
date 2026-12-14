import { todayInLima } from "@/lib/date";
import { formatDayMonth } from "@/lib/format";
import { cn } from "@/lib/utils";

// Posición de una fecha en la pista (0–100), recortada a sus extremos.
function position(date: Date, start: Date, end: Date) {
  const total = end.getTime() - start.getTime();
  if (total <= 0) return 100;
  return Math.min(100, Math.max(0, ((date.getTime() - start.getTime()) / total) * 100));
}

// Línea del ciclo de una tarjeta: del primer día de consumos a la fecha de pago, con el
// cierre y el pago marcados y hoy como un punto. Responde "¿en qué parte del ciclo estoy?".
export function CardCycleLine({
  start,
  closing,
  dueDate,
  overdue = false,
  className,
}: {
  start: Date;
  closing: Date;
  dueDate: Date;
  overdue?: boolean;
  className?: string;
}) {
  const today = todayInLima();
  const closingAt = position(closing, start, dueDate);
  // Los consumos corren hasta hoy o hasta el cierre, lo que pase primero.
  const spentUntil = position(today < closing ? today : closing, start, dueDate);
  const todayAt = position(today, start, dueDate);
  const todayInside = today >= start && today <= dueDate;
  const label = `Cierre ${formatDayMonth(closing)} · pago ${formatDayMonth(dueDate)}`;

  return (
    <div className={cn("flex flex-col gap-1.5", className)} role="img" aria-label={label}>
      <div className="relative h-2.5">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted" />
        <div
          className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-expense/70"
          style={{ width: `${spentUntil}%` }}
        />
        <span
          className="absolute top-0 h-2.5 w-px bg-foreground/30"
          style={{ left: `${closingAt}%` }}
        />
        <span className={cn("absolute top-0 right-0 h-2.5 w-px", overdue ? "bg-destructive" : "bg-foreground/30")} />
        {todayInside && (
          <span
            className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card"
            style={{ left: `${todayAt}%` }}
          />
        )}
      </div>
      <div className="flex justify-between gap-2 text-[10px] text-muted-foreground tabular-nums">
        <span>Desde {formatDayMonth(start)}</span>
        <span>{label}</span>
      </div>
    </div>
  );
}
