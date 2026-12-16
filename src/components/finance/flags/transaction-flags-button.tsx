"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FlagMenu } from "@/components/finance/flags/flag-menu";
import { setTransactionFlag } from "@/features/flags/actions";
import type { FlagOption } from "@/features/flags/queries";
import type { FlagView } from "@/lib/flags";
import { cn } from "@/lib/utils";

// Botón de marcas de una transacción (aparte del lápiz de editar): un panel para tildar
// marcas, que se guardan al tocar, y crear una nueva que queda puesta.
export function TransactionFlagsButton({
  transactionId,
  flags,
  options,
}: {
  transactionId: string;
  // Las que tiene puestas.
  flags: FlagView[];
  // Todas las del usuario (predefinidas y propias, también las ocultas).
  options: FlagOption[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startToggle] = useTransition();
  const [selected, toggleOptimistic] = useOptimistic(
    new Set(flags.map((f) => f.id)),
    (current: Set<string>, change: { id: string; on: boolean }) => {
      const next = new Set(current);
      if (change.on) next.add(change.id);
      else next.delete(change.id);
      return next;
    }
  );

  function toggle(id: string) {
    const on = !selected.has(id);
    setError(null);
    startToggle(async () => {
      toggleOptimistic({ id, on });
      const result = await setTransactionFlag(transactionId, id, on);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(selected.size > 0 ? "text-foreground" : "text-muted-foreground", "hover:text-foreground")}
        >
          <Flag className="size-4" />
          <span className="sr-only">Marcas</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1.5">
        <FlagMenu
          options={options}
          isOn={(id) => selected.has(id)}
          onToggle={toggle}
          transactionId={transactionId}
        />
        {error && <p className="px-2 pt-1 text-xs text-destructive">{error}</p>}
      </PopoverContent>
    </Popover>
  );
}
