"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { FlagMenu } from "@/components/finance/flags/flag-menu";
import { setTransactionFlag } from "@/features/flags/actions";
import type { FlagOption } from "@/features/flags/queries";
import type { FlagView } from "@/lib/flags";
import { cn } from "@/lib/utils";

// Marcas puestas (optimistas) y el toggle que las guarda al tocar.
function useTransactionFlags(transactionId: string, flags: FlagView[]) {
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

  return { selected, toggle, error, setError };
}

type FlagsProps = {
  transactionId: string;
  // Las que tiene puestas.
  flags: FlagView[];
  // Todas las del usuario (predefinidas y propias, también las ocultas).
  options: FlagOption[];
};

// Botón de marcas de una transacción (aparte del lápiz de editar): un panel para tildar
// marcas, que se guardan al tocar, y crear una nueva que queda puesta.
export function TransactionFlagsButton({ transactionId, flags, options }: FlagsProps) {
  const [open, setOpen] = useState(false);
  const { selected, toggle, error, setError } = useTransactionFlags(transactionId, flags);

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

// El mismo panel de marcas en el celular: desde abajo, abierto desde el menú ⋯ de la fila.
export function TransactionFlagsSheet({
  transactionId,
  flags,
  options,
  title,
  open,
  onOpenChange,
}: FlagsProps & {
  // Motivo o descripción de la transacción, para saber cuál se está marcando.
  title?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { selected, toggle, error } = useTransactionFlags(transactionId, flags);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-xl p-0">
        <SheetHeader className="pr-12">
          <SheetTitle>Marcas</SheetTitle>
          <SheetDescription className="truncate">{title ?? "Se guardan al tocar."}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[max(1rem,env(safe-area-inset-bottom))] [&_[role=menuitemcheckbox]]:h-11 [&_[role=menuitemcheckbox]]:text-base [&>p:first-child]:hidden [&>div>button]:h-11 [&>div>button]:text-base">
          <FlagMenu
            options={options}
            isOn={(id) => selected.has(id)}
            onToggle={toggle}
            transactionId={transactionId}
          />
          {error && <p className="px-2 pt-1 text-sm text-destructive">{error}</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
