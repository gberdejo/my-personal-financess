import { FLAG_COLORS, type FlagView } from "@/lib/flags";
import { cn } from "@/lib/utils";

// Punto de color de una marca.
export function FlagDot({ color, className }: { color: FlagView["color"]; className?: string }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", FLAG_COLORS[color].dot, className)} />;
}

// Etiqueta de color de una marca (en la fila de una transacción, en Categorías).
export function FlagChip({ flag, className }: { flag: Pick<FlagView, "name" | "color">; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        FLAG_COLORS[flag.color].chip,
        className
      )}
    >
      <FlagDot color={flag.color} />
      <span className="truncate">{flag.name}</span>
    </span>
  );
}
