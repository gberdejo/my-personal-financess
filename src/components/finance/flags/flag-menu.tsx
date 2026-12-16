"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FlagColorPicker } from "@/components/finance/flags/flag-color-picker";
import { FlagDot } from "@/components/finance/flags/flag-chip";
import { createFlag } from "@/features/flags/actions";
import type { FlagOption } from "@/features/flags/queries";
import type { FlagColor } from "@/generated/prisma/client";
import { FLAG_NAME_MAX, type FlagView } from "@/lib/flags";
import { cn } from "@/lib/utils";

// Contenido del panel de marcas: lista para tildar y "Nueva marca". Lo usan la fila de
// Transacciones (guarda al tocar) y la importación (cambia el borrador). `isOn` puede ser
// "some" con varios elegidos que no coinciden.
export function FlagMenu({
  options,
  isOn,
  onToggle,
  onCreated,
  transactionId = null,
}: {
  options: FlagOption[];
  isOn: (id: string) => boolean | "some";
  onToggle: (id: string) => void;
  // La marca recién creada (con `transactionId` ya queda puesta en esa transacción).
  onCreated?: (flag: FlagView) => void;
  transactionId?: string | null;
}) {
  const [creating, setCreating] = useState(false);
  // Las ocultas no se ofrecen, salvo que ya estén puestas (para poder quitarlas).
  const visible = options.filter((f) => !f.hidden || isOn(f.id) !== false);

  return (
    <>
      <p className="px-2 pt-1 pb-1.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">Marcas</p>
      <ul className="flex max-h-72 flex-col overflow-y-auto">
        {visible.map((flag) => {
          const on = isOn(flag.id);
          return (
            <li key={flag.id}>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={on === "some" ? "mixed" : on}
                onClick={() => onToggle(flag.id)}
                className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
              >
                <FlagDot color={flag.color} className="size-2.5" />
                <span className={cn("min-w-0 flex-1 truncate", on === true && "font-medium")}>{flag.name}</span>
                {on === true && <Check className="size-4 shrink-0 text-primary" />}
                {on === "some" && <span className="h-0.5 w-3 shrink-0 rounded-full bg-primary" />}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-1 border-t pt-1">
        {creating ? (
          <NewFlagForm
            transactionId={transactionId}
            submitLabel={transactionId || onCreated ? "Crear y marcar" : "Crear marca"}
            onDone={(flag) => {
              setCreating(false);
              onCreated?.(flag);
            }}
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
    </>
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
  onDone: (flag: FlagView) => void;
  onCancel: () => void;
  submitLabel?: string;
}) {
  const [color, setColor] = useState<FlagColor>("BLUE");
  const [state, formAction, pending] = useActionState(createFlag.bind(null, transactionId), null);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && state?.flag) onDone(state.flag);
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
