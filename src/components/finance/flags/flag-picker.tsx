"use client";

import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FlagChip } from "@/components/finance/flags/flag-chip";
import { FlagMenu } from "@/components/finance/flags/flag-menu";
import type { FlagOption } from "@/features/flags/queries";

// Elegir marcas sin guardar (p. ej. un movimiento importado antes de aplicarlo): el botón
// muestra las elegidas como chips, o "Marcas" si no hay.
export function FlagPicker({
  options,
  value,
  onChange,
}: {
  options: FlagOption[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const chosen = value.map((id) => options.find((f) => f.id === id)).filter((f) => f !== undefined);

  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-8 max-w-full justify-start gap-1 px-2 font-normal text-muted-foreground"
        >
          {chosen.length === 0 ? (
            <>
              <Flag className="size-3.5" />
              Marcas
            </>
          ) : (
            <span className="flex min-w-0 flex-wrap gap-1">
              {chosen.map((flag) => (
                <FlagChip key={flag.id} flag={flag} />
              ))}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1.5">
        <FlagMenu
          options={options}
          isOn={(id) => value.includes(id)}
          onToggle={toggle}
          onCreated={(flag) => onChange([...value, flag.id])}
        />
      </PopoverContent>
    </Popover>
  );
}
