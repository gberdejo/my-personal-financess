"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CalendarRange, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CardFormDialog, type CardFormValues } from "@/components/finance/cards/card-form-dialog";

// Acciones de una tarjeta en un solo botón "⋯": Editar, Cronograma y Eliminar. Los modales
// se abren desde afuera del menú (controlados), así no quedan atrapados cuando el menú se cierra.
export function CardActionsMenu({
  card,
  scheduleHref,
  onDelete,
}: {
  card: CardFormValues;
  scheduleHref: string;
  // Null si la tarjeta tiene consumos: no se puede eliminar.
  onDelete: (() => Promise<void>) | null;
}) {
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" className="size-9 shrink-0">
            <MoreHorizontal />
            <span className="sr-only">Acciones de la tarjeta</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem className="py-2" onSelect={() => setDialog("edit")}>
            <Pencil />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem className="py-2" asChild>
            <Link href={scheduleHref}>
              <CalendarRange />
              Cronograma
            </Link>
          </DropdownMenuItem>
          {onDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="py-2" variant="destructive" onSelect={() => setDialog("delete")}>
                <Trash2 />
                Eliminar
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <CardFormDialog
        card={card}
        open={dialog === "edit"}
        onOpenChange={(open) => setDialog(open ? "edit" : null)}
      />

      {onDelete && (
        <AlertDialog open={dialog === "delete"} onOpenChange={(open) => setDialog(open ? "delete" : null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar “{card.name}”?</AlertDialogTitle>
              <AlertDialogDescription>
                Se borran su cronograma, la deuda ingresada, y deja de salir en el calendario. Los pagos que ya hiciste
                se conservan en su cuenta.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction disabled={pending} onClick={() => startTransition(onDelete)}>
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
