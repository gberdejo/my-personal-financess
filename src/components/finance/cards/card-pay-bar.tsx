"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { amountToPay, needsPayment } from "@/components/finance/cards/card-due-summary";
import { OccurrenceDialog } from "@/components/finance/schedule/occurrence-dialog";
import type { CalendarEntry } from "@/features/schedule/queries";
import { daysUntil } from "@/lib/date";
import { formatCountdown, formatMixed } from "@/lib/format";
import { cn } from "@/lib/utils";

type AccountOption = { id: string; name: string };

// Barra fija del celular con lo que falta pagar del ciclo y el botón Pagar. Aparece recién
// cuando el elemento `watchId` (la tarjeta "Pagar ahora", que ya tiene su botón) sale de la
// pantalla: así nunca hay dos botones Pagar visibles. Solo si el vencimiento pide un pago.
export function CardPayBar({
  entry,
  accounts,
  watchId,
}: {
  entry: CalendarEntry;
  accounts: AccountOption[];
  watchId: string;
}) {
  const [visible, setVisible] = useState(false);
  const show = needsPayment(entry.status);

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!show || !target) return;
    const observer = new IntersectionObserver(([item]) => setVisible(!item.isIntersecting));
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId, show]);

  if (!show) return null;
  const toPay = amountToPay(entry);

  return (
    <div
      inert={!visible}
      className={cn(
        // Encima de la barra inferior (que ya cubre el área segura); oculta, queda detrás de ella.
        "fixed inset-x-0 bottom-[var(--mobile-nav-h)] z-20 border-t bg-background px-4 py-3 transition-transform duration-200 ease-out md:hidden",
        visible ? "translate-y-0" : "translate-y-full"
      )}
    >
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
