"use client";

import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Check, Flag, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FlagColorPicker } from "@/components/finance/flags/flag-color-picker";
import { FlagDot } from "@/components/finance/flags/flag-chip";
import { createFlag, setTransactionFlag } from "@/features/flags/actions";
import type { FlagOption } from "@/features/flags/queries";
import type { FlagColor } from "@/generated/prisma/client";
import { FLAG_NAME_MAX, type FlagView } from "@/lib/flags";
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
  const [creating, setCreating] = useState(false);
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

  // Las ocultas no se ofrecen, salvo que ya estén puestas (para poder quitarlas).
  const visible = options.filter((f) => !f.hidden || selected.has(f.id));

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
        if (!next) {
          setCreating(false);
          setError(null);
        }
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
        <p className="px-2 pt-1 pb-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
          Marcas
        </p>
        <ul className="flex max-h-72 flex-col overflow-y-auto">
          {visible.map((flag) => {
            const on = selected.has(flag.id);
            return (
              <li key={flag.id}>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={on}
                  onClick={() => toggle(flag.id)}
                  className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
                >
                  <FlagDot color={flag.color} className="size-2.5" />
                  <span className={cn("min-w-0 flex-1 truncate", on && "font-medium")}>{flag.name}</span>
                  {on && <Check className="size-4 shrink-0 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-1 border-t pt-1">
          {creating ? (
            <NewFlagForm
              transactionId={transactionId}
              onDone={() => setCreating(false)}
              onCancel={() => setCreating(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-sm text-primary transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
            >
              <Plus className="size-4" />
              Nueva marca
            </button>
          )}
        </div>
        {error && <p className="px-2 pt-1 text-xs text-destructive">{error}</p>}
      </PopoverContent>
    </Popover>
  );
}

// Nombre + color de una marca nueva. Con `transactionId` queda puesta en esa transacción.
export function NewFlagForm({
  transactionId,
  onDone,
  onCancel,
  submitLabel = "Crear y marcar",
}: {
  transactionId: string | null;
  onDone: () => void;
  onCancel: () => void;
  submitLabel?: string;
}) {
  const [color, setColor] = useState<FlagColor>("BLUE");
  const [state, formAction, pending] = useActionState(createFlag.bind(null, transactionId), null);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && state?.flag) onDone();
    wasPending.current = pending;
  }, [pending, state, onDone]);

  return (
    <form action={formAction} className="flex flex-col gap-2.5 p-2">
      <Input name="name" placeholder="Ej. Cobrar a Juan" maxLength={FLAG_NAME_MAX} autoFocus required />
      <FlagColorPicker value={color} onChange={setColor} />
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Creando…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
