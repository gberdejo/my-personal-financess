"use client";

import type { ComponentProps } from "react";
import { DialogContent } from "@/components/ui/dialog";
import { SheetContent } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";

// En el celular el pie (`DialogFooter`) queda pegado abajo mientras el cuerpo hace scroll,
// con el margen del área segura; el encabezado deja lugar para la X.
const MOBILE_BODY = [
  "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-4",
  "pb-[max(1rem,env(safe-area-inset-bottom))] has-[[data-slot=dialog-footer]]:pb-0",
  "[&_[data-slot=dialog-header]]:pr-8",
  "[&_[data-slot=dialog-footer]]:sticky [&_[data-slot=dialog-footer]]:bottom-0 [&_[data-slot=dialog-footer]]:z-10",
  "[&_[data-slot=dialog-footer]]:mt-auto [&_[data-slot=dialog-footer]]:mb-0 [&_[data-slot=dialog-footer]]:rounded-none",
  "[&_[data-slot=dialog-footer]]:bg-popover [&_[data-slot=dialog-footer]]:pb-[max(1rem,env(safe-area-inset-bottom))]",
].join(" ");

// Reemplazo de `DialogContent`: modal centrado en escritorio y panel desde abajo en el
// celular. Sheet y Dialog comparten la raíz de Radix, así que `Dialog`, `DialogTrigger`,
// `DialogHeader`, `DialogTitle` y `DialogFooter` se usan igual. `className` es solo para
// el modal de escritorio (anchos como `sm:max-w-lg`).
export function ResponsiveDialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogContent>) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <SheetContent side="bottom" className="max-h-[90dvh] gap-0 rounded-t-xl p-0" {...props}>
        <div className={MOBILE_BODY}>{children}</div>
      </SheetContent>
    );
  }

  return (
    <DialogContent className={className} {...props}>
      {children}
    </DialogContent>
  );
}
