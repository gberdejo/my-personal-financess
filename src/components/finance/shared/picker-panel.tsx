"use client";

import type { KeyboardEvent, ReactNode, Ref } from "react";
import { Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

type SearchProps = {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  placeholder: string;
  label: string;
};

// Contenedor de un selector con buscador (categoría, motivo): desplegable en escritorio y
// panel desde abajo en el celular. En el celular el buscador no abre el teclado solo (al
// abrir se ve la lista entera), usa 16 px para que iOS no haga zoom y las opciones
// (`role="option"`) son filas de 44 px sin resaltado por teclado, solo al tocar.
export function PickerPanel({
  open,
  onOpenChange,
  trigger,
  title,
  search,
  listRef,
  popoverClassName,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  // Título del panel en el celular ("Categoría", "Motivo").
  title: string;
  search: SearchProps;
  listRef: Ref<HTMLDivElement>;
  popoverClassName?: string;
  children: ReactNode;
}) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="h-[85dvh] gap-0 rounded-t-xl p-0"
          // El foco va al panel y no al buscador: así no se abre el teclado y tapa la lista.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus();
          }}
        >
          <SheetHeader className="pb-2">
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-2">
            <div className="flex items-center gap-2 rounded-lg border px-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                type="search"
                enterKeyHint="done"
                autoComplete="off"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                onKeyDown={search.onKeyDown}
                placeholder={search.placeholder}
                aria-label={search.label}
                className="h-11 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
            </div>
          </div>
          <div
            ref={listRef}
            role="listbox"
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[max(1rem,env(safe-area-inset-bottom))]",
              "[&_[role=option]]:min-h-11 [&_[role=option]]:px-3 [&_[role=option]]:text-base",
              "[&_[role=option]]:bg-transparent [&_[role=option]:active]:bg-accent [&_p]:px-3"
            )}
          >
            {children}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    // `modal`: dentro de un Dialog, el bloqueo de scroll del diálogo impide
    // scrollear la lista (está en un portal fuera de él). Modal la habilita.
    <Popover open={open} onOpenChange={onOpenChange} modal>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className={cn("w-(--radix-popover-trigger-width) p-0", popoverClassName)}>
        <div className="flex items-center gap-2 border-b px-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            onKeyDown={search.onKeyDown}
            placeholder={search.placeholder}
            aria-label={search.label}
            className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto p-1">
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}
