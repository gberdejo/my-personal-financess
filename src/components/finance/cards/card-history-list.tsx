import type { ReactNode } from "react";
import Link from "next/link";
import { amountToPay } from "@/components/finance/cards/card-due-summary";
import { OccurrenceStatusMark } from "@/components/finance/schedule/occurrence-row";
import type { CardDetail } from "@/features/cards/queries";
import { daysUntil } from "@/lib/date";
import { formatCountdown, formatDayMonth, formatMixed } from "@/lib/format";
import { cn } from "@/lib/utils";

type HistoryCycle = CardDetail["history"][number];

type Row = {
  title: string;
  context: ReactNode;
  // Un solo monto por fila, con lo que significa debajo.
  amount: string;
  label: string;
  tone: "foreground" | "expense" | "destructive" | "muted";
};

const TONES: Record<Row["tone"], string> = {
  foreground: "text-foreground",
  expense: "text-expense",
  destructive: "text-destructive",
  muted: "text-muted-foreground",
};

function Countdown({ date }: { date: Date }) {
  return <span className="font-heading italic">{formatCountdown(daysUntil(date))}</span>;
}

// Qué mostrar de un ciclo: el monto que importa según cómo está su pago.
function rowOf(c: HistoryCycle): Row {
  const spent = c.spent.pen > 0 || c.spent.usd > 0 ? formatMixed(c.spent.pen, c.spent.usd) : null;
  const title = c.isCurrent ? "En curso" : `Pago del ${formatDayMonth(c.dueDate)}`;
  const entry = c.entry;

  // El ciclo abierto todavía no tiene deuda final: lo que importa es cuánto lleva consumido.
  if (c.isCurrent && (!entry || entry.status === "PENDING")) {
    return {
      title,
      context: `Cierra el ${formatDayMonth(c.closing)} · paga el ${formatDayMonth(c.dueDate)}`,
      amount: formatMixed(c.spent.pen, c.spent.usd),
      label: "consumido",
      tone: spent ? "expense" : "muted",
    };
  }
  if (!entry) return { title, context: "Sin vencimiento", amount: "—", label: "", tone: "muted" };

  const toPay = amountToPay(entry);
  switch (entry.status) {
    case "OVERDUE":
      return {
        title,
        context: <>Vencido · <Countdown date={c.dueDate} /></>,
        amount: formatMixed(toPay.pen, toPay.usd),
        label: "vencido",
        tone: "destructive",
      };
    case "PENDING":
      return {
        title,
        context: <>Por pagar · <Countdown date={c.dueDate} /></>,
        amount: formatMixed(toPay.pen, toPay.usd),
        label: "debés",
        tone: "foreground",
      };
    case "PARTIAL":
      return {
        title,
        context: c.paid ? `Pagaste ${formatMixed(c.paid.pen, c.paid.usd)}` : "Pagado en parte",
        amount: formatMixed(toPay.pen, toPay.usd),
        label: "falta",
        tone: "expense",
      };
    case "PAID":
      return {
        title,
        context: spent ? `Consumiste ${spent}` : "Pagado",
        amount: c.paid ? formatMixed(c.paid.pen, c.paid.usd) : "—",
        label: c.paid ? "pagaste" : "sin deuda",
        tone: c.paid ? "expense" : "muted",
      };
    case "SKIPPED":
      return { title, context: spent ? `Consumiste ${spent}` : "Sin pago", amount: "—", label: "omitido", tone: "muted" };
  }
}

// Columna Historial del detalle de una tarjeta (escritorio): elegir un ciclo para verlo.
export function CardHistoryList({ cycles }: { cycles: HistoryCycle[] }) {
  return (
    <ul>
      {cycles.map((c) => {
        const row = rowOf(c);
        return (
          <li key={c.key} className="border-t">
            <Link
              href={`?ciclo=${c.key}`}
              aria-current={c.selected ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60",
                c.selected && "bg-muted/60"
              )}
            >
              {c.status ? <OccurrenceStatusMark status={c.status} /> : <span aria-hidden className="size-5 shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{row.title}</p>
                <p className="truncate text-xs text-muted-foreground">{row.context}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <span className={cn("text-sm font-semibold tabular-nums", TONES[row.tone])}>{row.amount}</span>
                {row.label && (
                  <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                    {row.label}
                  </span>
                )}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
