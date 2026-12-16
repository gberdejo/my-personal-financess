"use client";

import { Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/finance/shared/responsive-dialog";
import { ReceiptGallery } from "@/components/finance/shared/receipt-gallery";

// Clip con la cantidad de comprobantes; abre el visor. Con `open` lo controla el padre
// (p. ej. el menú ⋯ de la lista del celular) y no muestra el clip.
export function ReceiptsDialog({
  urls,
  title,
  open,
  onOpenChange,
}: {
  urls: string[];
  title?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  if (urls.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open === undefined && (
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" className="h-7 gap-1 px-1.5 text-muted-foreground">
            <Paperclip className="size-3.5" />
            <span className="text-xs tabular-nums">{urls.length}</span>
            <span className="sr-only">Ver comprobantes</span>
          </Button>
        </DialogTrigger>
      )}
      <ResponsiveDialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{urls.length === 1 ? "Comprobante" : `Comprobantes (${urls.length})`}</DialogTitle>
          {title && <DialogDescription>{title}</DialogDescription>}
        </DialogHeader>
        <ReceiptGallery urls={urls} />
      </ResponsiveDialogContent>
    </Dialog>
  );
}
