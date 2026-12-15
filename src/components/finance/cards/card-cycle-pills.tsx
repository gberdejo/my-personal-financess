"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { OccurrenceStatusMark } from "@/components/finance/schedule/occurrence-row";
import type { OccurrenceStatusView } from "@/features/schedule/queries";
import { cn } from "@/lib/utils";

export type CyclePill = {
  // "YYYY-MM" del mes del cierre.
  key: string;
  closing: Date;
  status: OccurrenceStatusView | null;
  selected: boolean;
  // Texto propio (p. ej. "En curso"); si no, el mes del cierre.
  label?: string;
};

// "nov. 26": mes del cierre, que es como se nombra el ciclo.
const pillFormatter = new Intl.DateTimeFormat("es-PE", { month: "short", year: "2-digit", timeZone: "UTC" });

const PILL =
  "flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

// Pestañas de los ciclos de una tarjeta en una fila deslizable (por debajo de `lg:`), del
// más antiguo al más nuevo.
// `prevKey` / `nextKey` agregan una pastilla para ir más allá de la lista.
export function CardCyclePills({
  pills,
  prevKey,
  nextKey,
  className,
}: {
  pills: CyclePill[];
  prevKey: string | null;
  nextKey: string | null;
  className?: string;
}) {
  const activeRef = useRef<HTMLAnchorElement>(null);
  const selectedKey = pills.find((pill) => pill.selected)?.key;

  // Al cambiar de ciclo la página no se vuelve a montar: se centra la pastilla elegida cada vez.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selectedKey]);

  return (
    <nav aria-label="Ciclos de facturación" className={cn("-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0", className)}>
      <ul className="flex w-max gap-2 pb-1">
        {prevKey && (
          <li>
            <Link href={`?ciclo=${prevKey}`} className={cn(PILL, "text-muted-foreground hover:bg-muted/60")}>
              <ChevronLeft className="size-3.5" />
              Anterior
            </Link>
          </li>
        )}
        {pills.map((pill) => (
          <li key={pill.key}>
            <Link
              ref={pill.selected ? activeRef : undefined}
              href={`?ciclo=${pill.key}`}
              aria-current={pill.selected ? "page" : undefined}
              className={cn(
                PILL,
                pill.selected
                  ? "border-primary/20 bg-primary/10 text-primary"
                  : pill.status === "OVERDUE"
                    ? "border-destructive/40 text-destructive hover:bg-destructive/5"
                    : "text-foreground hover:bg-muted/60"
              )}
            >
              {pill.status && <OccurrenceStatusMark status={pill.status} className="size-3.5" />}
              {pill.label ?? pillFormatter.format(pill.closing)}
            </Link>
          </li>
        ))}
        {nextKey && (
          <li>
            <Link href={`?ciclo=${nextKey}`} className={cn(PILL, "text-muted-foreground hover:bg-muted/60")}>
              Siguiente
              <ChevronRight className="size-3.5" />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
