import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/auth";
import { chargeStatuses } from "@/features/cards/charges";
import { ALL, NONE } from "@/features/dashboard/filters";
import type { PaymentMethod, Prisma } from "@/generated/prisma/client";

// `account`: ALL, NONE o el id de una cuenta (lo que entró y salió de las cuentas).
// `card`: ALL, NONE o el id de una tarjeta (sus consumos, por fecha de compra).
export async function getDashboardSummaryForRange(start: Date, end: Date, account: string = ALL, card: string = NONE) {
  const userId = await requireUserId();

  const sources: Prisma.TransactionWhereInput[] = [];
  if (account !== NONE) sources.push({ accountId: account === ALL ? { not: null } : account });
  if (card !== NONE) sources.push({ kind: "EXPENSE", accountId: null, cardId: card === ALL ? { not: null } : card });

  const transactions = sources.length
    ? await prisma.transaction.findMany({
        where: { userId, date: { gte: start, lt: end }, OR: sources },
        include: { category: true, account: true, card: { select: { name: true } } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      })
    : [];

  // Un consumo es un gasto sin cuenta: todavía no salió de ninguna cuenta.
  const isCharge = (t: (typeof transactions)[number]) => t.kind === "EXPENSE" && t.accountId === null;
  const sum = (list: typeof transactions) => list.reduce((total, t) => total + Number(t.amount), 0);

  const charges = transactions.filter(isCharge);
  const statuses = await chargeStatuses(
    charges.map((c) => ({ id: c.id, date: c.date, cardId: c.cardId, currency: c.currency }))
  );

  const income = sum(transactions.filter((t) => t.kind === "INCOME"));
  const expense = sum(transactions.filter((t) => t.kind === "EXPENSE" && !isCharge(t)));
  const cardPayments = sum(transactions.filter((t) => t.kind === "CARD_PAYMENT"));
  const consumed = sum(charges);
  const paid = sum(charges.filter((c) => statuses.get(c.id)?.status === "PAID"));

  // Los análisis miran los gastos: los de las cuentas más los consumos. Nunca los pagos de tarjeta.
  const spending = transactions.filter((t) => t.kind === "EXPENSE");

  const byCategory = new Map<string, { name: string; total: number }>();
  for (const t of spending) {
    const prev = byCategory.get(t.categoryId) ?? { name: t.category.name, total: 0 };
    prev.total += Number(t.amount);
    byCategory.set(t.categoryId, prev);
  }
  const expenseByCategory = [...byCategory.values()].sort((a, b) => b.total - a.total);

  // null agrupa los gastos registrados sin método de pago.
  const byPaymentMethod = new Map<PaymentMethod | null, number>();
  for (const t of spending) {
    byPaymentMethod.set(t.paymentMethod, (byPaymentMethod.get(t.paymentMethod) ?? 0) + Number(t.amount));
  }
  const expenseByPaymentMethod = [...byPaymentMethod.entries()]
    .map(([method, total]) => ({ method, total }))
    .sort((a, b) => b.total - a.total);

  return {
    // null cuando no se eligió ninguna cuenta / ninguna tarjeta.
    accounts: account === NONE ? null : { balance: income - expense - cardPayments, income, expense, cardPayments },
    cards: card === NONE ? null : { consumed, paid, pending: consumed - paid, count: charges.length },
    // Total de los gastos analizados (cuentas + consumos), base de los porcentajes.
    spent: expense + consumed,
    expenseByCategory,
    expenseByPaymentMethod,
    transactions: transactions.map((t) => ({
      id: t.id,
      date: t.date,
      reason: t.reason,
      amount: Number(t.amount),
      kind: t.kind,
      categoryName: t.category.name,
      accountName: t.account?.name ?? null,
      cardName: isCharge(t) ? (t.card?.name ?? null) : null,
      // Solo en consumos.
      chargeStatus: isCharge(t) ? (statuses.get(t.id)?.status ?? "PENDING") : null,
    })),
  };
}

export type DashboardSummary = Awaited<ReturnType<typeof getDashboardSummaryForRange>>;
