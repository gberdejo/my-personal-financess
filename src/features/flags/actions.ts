"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { FLAG_NAME_MAX, isFlagColor, normalizeFlagName, type FlagView } from "@/lib/flags";

export type FlagActionState = { error?: string; flag?: FlagView } | null;

function revalidateFlags() {
  revalidatePath("/dashboard/transacciones");
  revalidatePath("/dashboard/categorias");
  // Las marcas también se eligen al aplicar movimientos importados.
  revalidatePath("/dashboard/importaciones", "layout");
}

// Una marca del usuario o predefinida.
async function findUsableFlag(userId: string, flagId: string) {
  return prisma.flag.findFirst({ where: { id: flagId, OR: [{ userId: null }, { userId }] } });
}

// Nombre y color del formulario; el nombre no puede repetir otra marca (propia o predefinida).
async function readFlag(userId: string, formData: FormData, exceptId?: string) {
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const color = String(formData.get("color") ?? "");
  if (!name) return { error: "Poné un nombre a la marca." } as const;
  if (name.length > FLAG_NAME_MAX) return { error: `El nombre puede tener hasta ${FLAG_NAME_MAX} caracteres.` } as const;
  if (!isFlagColor(color)) return { error: "Elegí un color." } as const;

  const existing = await prisma.flag.findMany({
    where: { OR: [{ userId: null }, { userId }] },
    select: { id: true, name: true },
  });
  const key = normalizeFlagName(name);
  if (existing.some((f) => f.id !== exceptId && normalizeFlagName(f.name) === key)) {
    return { error: "Ya hay una marca con ese nombre." } as const;
  }
  return { name, color } as const;
}

// Crea una marca propia. Con `transactionId`, además la pone en esa transacción
// (se crea desde el panel de marcas de una fila).
export async function createFlag(
  transactionId: string | null,
  _prevState: FlagActionState,
  formData: FormData
): Promise<FlagActionState> {
  const userId = await requireUserId();
  const data = await readFlag(userId, formData);
  if ("error" in data) return { error: data.error };

  if (transactionId) {
    const transaction = await prisma.transaction.findFirst({ where: { id: transactionId, userId }, select: { id: true } });
    if (!transaction) return { error: "Movimiento inválido." };
  }

  const flag = await prisma.flag.create({
    data: {
      userId,
      name: data.name,
      color: data.color,
      ...(transactionId ? { transactions: { create: { transactionId } } } : {}),
    },
  });
  revalidateFlags();
  return { flag: { id: flag.id, name: flag.name, color: flag.color } };
}

// Renombra o cambia el color de una marca propia (las predefinidas no se editan).
export async function updateFlag(
  flagId: string,
  _prevState: FlagActionState,
  formData: FormData
): Promise<FlagActionState> {
  const userId = await requireUserId();
  const flag = await prisma.flag.findFirst({ where: { id: flagId, userId } });
  if (!flag) return { error: "Solo se pueden editar las marcas propias." };

  const data = await readFlag(userId, formData, flag.id);
  if ("error" in data) return { error: data.error };

  const updated = await prisma.flag.update({ where: { id: flag.id }, data: { name: data.name, color: data.color } });
  revalidateFlags();
  return { flag: { id: updated.id, name: updated.name, color: updated.color } };
}

// Borra una marca propia: se quita de todas sus transacciones (cascade).
export async function deleteFlag(flagId: string) {
  const userId = await requireUserId();
  await prisma.flag.deleteMany({ where: { id: flagId, userId } });
  revalidateFlags();
}

// Oculta o vuelve a mostrar una marca predefinida para este usuario.
export async function setFlagHidden(flagId: string, hidden: boolean) {
  const userId = await requireUserId();
  const flag = await prisma.flag.findFirst({ where: { id: flagId, userId: null }, select: { id: true } });
  if (!flag) return;
  if (hidden) {
    await prisma.hiddenFlag.upsert({
      where: { userId_flagId: { userId, flagId } },
      create: { userId, flagId },
      update: {},
    });
  } else {
    await prisma.hiddenFlag.deleteMany({ where: { userId, flagId } });
  }
  revalidateFlags();
}

// Pone o quita una marca en una transacción.
export async function setTransactionFlag(transactionId: string, flagId: string, on: boolean) {
  const userId = await requireUserId();
  const [transaction, flag] = await Promise.all([
    prisma.transaction.findFirst({ where: { id: transactionId, userId }, select: { id: true } }),
    findUsableFlag(userId, flagId),
  ]);
  if (!transaction || !flag) return { error: "Marca inválida." };

  if (on) {
    await prisma.transactionFlag.upsert({
      where: { transactionId_flagId: { transactionId, flagId } },
      create: { transactionId, flagId },
      update: {},
    });
  } else {
    await prisma.transactionFlag.deleteMany({ where: { transactionId, flagId } });
  }
  revalidatePath("/dashboard/transacciones");
  return null;
}
