import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import type { FlagView } from "@/lib/flags";

export type FlagOption = FlagView & {
  // Predefinida (userId null): no se edita ni se borra, solo se oculta.
  predefined: boolean;
  hidden: boolean;
};

// Marcas del usuario: las predefinidas primero (en el orden del seed) y después las propias
// por nombre. Incluye las ocultas, marcadas con `hidden`.
export async function getFlags(): Promise<FlagOption[]> {
  const userId = await requireUserId();
  const [flags, hidden] = await Promise.all([
    prisma.flag.findMany({
      where: { OR: [{ userId: null }, { userId }] },
      select: { id: true, name: true, color: true, userId: true },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.hiddenFlag.findMany({ where: { userId }, select: { flagId: true } }),
  ]);
  const hiddenIds = new Set(hidden.map((h) => h.flagId));
  const options = flags.map((flag) => ({
    id: flag.id,
    name: flag.name,
    color: flag.color,
    predefined: flag.userId === null,
    hidden: hiddenIds.has(flag.id),
  }));
  return [
    ...options.filter((f) => f.predefined),
    ...options.filter((f) => !f.predefined).sort((a, b) => a.name.localeCompare(b.name, "es-PE")),
  ];
}
