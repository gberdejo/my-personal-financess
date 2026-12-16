import { useCallback, useState } from "react";

// Apertura de un modal que el padre puede controlar (`open` + `onOpenChange`, p. ej. desde
// un menú ⋯) o, si no la pasa, el propio componente con su disparador.
export function useControllableOpen(open?: boolean, onOpenChange?: (open: boolean) => void) {
  const [innerOpen, setInnerOpen] = useState(false);
  const controlled = open !== undefined;
  const setOpen = useCallback(
    (next: boolean) => {
      if (!controlled) setInnerOpen(next);
      onOpenChange?.(next);
    },
    [controlled, onOpenChange]
  );
  return [controlled ? open : innerOpen, setOpen, controlled] as const;
}
