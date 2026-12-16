"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Eye, EyeOff, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDeleteButton } from "@/components/finance/shared/confirm-delete-button";
import { FlagChip } from "@/components/finance/flags/flag-chip";
import { FlagColorPicker } from "@/components/finance/flags/flag-color-picker";
import { NewFlagForm } from "@/components/finance/flags/transaction-flags-button";
import { deleteFlag, setFlagHidden, updateFlag } from "@/features/flags/actions";
import type { FlagOption } from "@/features/flags/queries";
import type { FlagColor } from "@/generated/prisma/client";
import { FLAG_NAME_MAX } from "@/lib/flags";
import { cn } from "@/lib/utils";

// Sección "Marcas" de Categorías: las propias se editan y se borran; las predefinidas
// se ocultan o se vuelven a mostrar.
export function FlagsManager({ flags }: { flags: FlagOption[] }) {
  const [creating, setCreating] = useState(false);

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <ul className="divide-y">
        {flags.map((flag) => (
          <FlagRow key={flag.id} flag={flag} />
        ))}
      </ul>
      <div className="border-t p-1.5">
        {creating ? (
          <NewFlagForm
            transactionId={null}
            submitLabel="Crear marca"
            onDone={() => setCreating(false)}
            onCancel={() => setCreating(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm text-primary transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
          >
            <Plus className="size-4" />
            Nueva marca
          </button>
        )}
      </div>
    </div>
  );
}

function FlagRow({ flag }: { flag: FlagOption }) {
  const [editing, setEditing] = useState(false);
  const [hiding, startHiding] = useTransition();

  if (editing) return <EditFlagForm flag={flag} onDone={() => setEditing(false)} />;

  return (
    <li className="flex min-h-12 items-center gap-3 px-4 py-2">
      <span className={cn("min-w-0 flex-1", flag.hidden && "opacity-60")}>
        <FlagChip flag={flag} />
      </span>
      {flag.predefined ? (
        <>
          <span className="text-xs text-muted-foreground">{flag.hidden ? "Oculta" : "Predefinida"}</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={hiding}
            onClick={() => startHiding(() => setFlagHidden(flag.id, !flag.hidden))}
          >
            {flag.hidden ? <Eye /> : <EyeOff />}
            {flag.hidden ? "Mostrar" : "Ocultar"}
          </Button>
        </>
      ) : (
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-4" />
            <span className="sr-only">Editar marca</span>
          </Button>
          <ConfirmDeleteButton
            title={`¿Eliminar la marca “${flag.name}”?`}
            description="Se quita de todas las transacciones que la tienen. Las transacciones no se borran."
            onConfirm={deleteFlag.bind(null, flag.id)}
          />
        </div>
      )}
    </li>
  );
}

function EditFlagForm({ flag, onDone }: { flag: FlagOption; onDone: () => void }) {
  const [color, setColor] = useState<FlagColor>(flag.color);
  const [state, formAction, pending] = useActionState(updateFlag.bind(null, flag.id), null);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && state?.flag) onDone();
    wasPending.current = pending;
  }, [pending, state, onDone]);

  return (
    <li className="bg-muted/40 px-4 py-3">
      <form action={formAction} className="flex flex-col gap-2.5">
        <Input name="name" defaultValue={flag.name} maxLength={FLAG_NAME_MAX} autoFocus required className="sm:max-w-xs" />
        <FlagColorPicker value={color} onChange={setColor} />
        {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            Cancelar
          </Button>
        </div>
      </form>
    </li>
  );
}
