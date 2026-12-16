"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { monthKey, monthLabel, shiftMonth } from "@/lib/date";

export function MonthNav({ year, month, className }: { year: number; month: number; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function goTo(targetYear: number, targetMonth: number) {
    const params = new URLSearchParams(searchParams);
    params.set("month", monthKey(targetYear, targetMonth));
    router.push(`${pathname}?${params.toString()}`);
  }

  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button variant="outline" size="icon" onClick={() => goTo(prev.year, prev.month)}>
        <ChevronLeft className="size-4" />
        <span className="sr-only">Mes anterior</span>
      </Button>
      <span className="min-w-32 flex-1 text-center text-sm font-medium sm:min-w-36 sm:flex-none">{monthLabel(year, month)}</span>
      <Button variant="outline" size="icon" onClick={() => goTo(next.year, next.month)}>
        <ChevronRight className="size-4" />
        <span className="sr-only">Mes siguiente</span>
      </Button>
    </div>
  );
}
