"use client";

import type { FlagColor } from "@/generated/prisma/client";
import { FLAG_COLOR_ORDER, FLAG_COLORS } from "@/lib/flags";
import { cn } from "@/lib/utils";

// Muestras de la paleta fija de las marcas. Manda el color elegido en `name` (campo de formulario).
export function FlagColorPicker({
  name = "color",
  value,
  onChange,
}: {
  name?: string;
  value: FlagColor;
  onChange: (color: FlagColor) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-2">
      <input type="hidden" name={name} value={value} />
      {FLAG_COLOR_ORDER.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={FLAG_COLORS[color].label}
          title={FLAG_COLORS[color].label}
          onClick={() => onChange(color)}
          className={cn(
            "size-6 rounded-full ring-offset-2 ring-offset-popover transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            FLAG_COLORS[color].dot,
            value === color && "ring-2 ring-ring"
          )}
        />
      ))}
    </div>
  );
}
