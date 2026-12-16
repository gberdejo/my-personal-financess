"use client";

import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FlagDot } from "@/components/finance/flags/flag-chip";
import type { FlagOption } from "@/features/flags/queries";

const ALL = "ALL";

// Filtro de Transacciones por marca, controlado: `null` es "Todas las marcas".
export function FlagFilter({
  flags,
  value,
  onChange,
}: {
  flags: FlagOption[];
  value: string | null;
  onChange: (next: string | null) => void;
}) {
  // Las ocultas no se ofrecen, salvo la que ya está filtrada.
  const options = flags.filter((f) => !f.hidden || f.id === value);

  return (
    <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? null : next)}>
      <SelectTrigger className="w-40" aria-label="Filtrar por marca">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>Todas las marcas</SelectItem>
        <SelectSeparator />
        {options.map((flag) => (
          <SelectItem key={flag.id} value={flag.id}>
            <FlagDot color={flag.color} />
            {flag.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
