import { Button } from "@/components/ui/button";
import { amountToPay, needsPayment } from "@/components/finance/cards/card-due-summary";
import { OccurrenceDialog } from "@/components/finance/schedule/occurrence-dialog";
import type { CalendarEntry } from "@/features/schedule/queries";
import { daysUntil } from "@/lib/date";
import { formatCountdown, formatMixed } from "@/lib/format";
import { cn } from "@/lib/utils";

type AccountOption = { id: string; name: string };

// Barra fija del celular con lo que falta pagar del ciclo y el botón Pagar: queda a mano
// mientras se recorren los consumos. Solo si el vencimiento todavía pide un pago.
export function CardPayBar({ entry, accounts }: { entry: CalendarEntry; accounts: AccountOption[] }) {
  if (!needsPayment(entry.status)) return null;
  const toPay = amountToPay(entry);

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span
            className={cn(
              "truncate text-base font-semibold tabular-nums",
              entry.status === "OVERDUE" && "text-destructive"
            )}
          >
            {formatMixed(toPay.pen, toPay.usd)}
          </span>
          <span className="truncate font-heading text-xs text-muted-foreground italic">
            {entry.status === "OVERDUE" ? "Vencido · " : entry.status === "PARTIAL" ? "Falta una parte · " : ""}
            {formatCountdown(daysUntil(entry.dueDate))}
          </span>
        </div>
        <OccurrenceDialog entry={entry} accounts={accounts}>
          <Button className="h-10 shrink-0 px-4">
            {entry.status === "PARTIAL" ? "Pagar lo que falta" : "Pagar tarjeta"}
          </Button>
        </OccurrenceDialog>
      </div>
    </div>
  );
}
