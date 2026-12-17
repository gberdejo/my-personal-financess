"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { OccurrenceDialog } from "@/components/finance/schedule/occurrence-dialog";
import type { CalendarEntry } from "@/features/schedule/queries";

// Modal de un vencimiento abierto al entrar desde el link de un evento del calendario del
// celular (`abrir` en la URL). Al cerrarlo se vuelve a `closeHref` (la misma página sin
// `abrir`) para que no se abra otra vez al recargar.
export function OccurrenceDeepLink({
  entry,
  accounts,
  closeHref,
}: {
  entry: CalendarEntry;
  accounts: { id: string; name: string }[];
  closeHref: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (!next) router.replace(closeHref, { scroll: false });
    },
    [router, closeHref]
  );

  return <OccurrenceDialog entry={entry} accounts={accounts} open={open} onOpenChange={handleOpenChange} />;
}
