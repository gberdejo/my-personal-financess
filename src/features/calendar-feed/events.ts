import { latestExchangeRate } from "@/features/cards/lookup";
import { prepaymentsForUser } from "@/features/loans/queries";
import { getEntriesForUser, type CalendarEntry, type PartView } from "@/features/schedule/queries";
import { daysUntil, shiftDay, todayInLima, toUTCDateInputValue } from "@/lib/date";
import { formatCurrency, formatDayMonth, formatEntryAmount, formatMixed, formatRate, formatUsd } from "@/lib/format";
import type { IcalEvent } from "@/lib/ical";

const PAST_DAYS = 90;
const FUTURE_DAYS = 400;
// Prioridad alta: además de los vencidos, los más grandes por pagar de cada mes (si el
// mes tiene más que estos; si no, todos serían "importantes").
const BIG_PER_MONTH = 3;
const HIGH_PRIORITY = 1;

function needsPayment(entry: CalendarEntry) {
  return entry.status === "PENDING" || entry.status === "OVERDUE" || entry.status === "PARTIAL";
}

// Lo que se sigue debiendo con la fecha ya pasada (igual que "Vencidos" en el calendario).
function isOverdue(entry: CalendarEntry, today: Date) {
  return entry.status === "OVERDUE" || (entry.status === "PARTIAL" && entry.dueDate < today);
}

function overdueText(dueDate: Date) {
  const days = -daysUntil(dueDate);
  return days === 1 ? "venció ayer" : `venció hace ${days} días`;
}

// "el 3 jun. desde BCP Ahorros" (lo que se sepa).
function paidText(paidOn: Date | null, accountName: string | null) {
  return [paidOn && `el ${formatDayMonth(paidOn)}`, accountName && `desde ${accountName}`].filter(Boolean).join(" ");
}

// El link abre el modal del vencimiento: tarjetas en su detalle, el resto en el calendario.
function entryUrl(baseUrl: string, entry: CalendarEntry) {
  return entry.type === "CREDIT_CARD"
    ? `${baseUrl}/dashboard/tarjetas/${entry.scheduledPaymentId}?pago=${entry.dueDateValue}&abrir=1`
    : `${baseUrl}/dashboard/calendario?month=${entry.dueDateValue.slice(0, 7)}&abrir=${entry.key}`;
}

function entrySummary(entry: CalendarEntry, overdue: boolean, big: boolean) {
  const money = formatEntryAmount(entry);
  // Los vencidos ya se marcan con ⚠.
  const mark = big && !overdue ? "❗ " : "";
  switch (entry.status) {
    case "PAID":
      return `✓ Pagado · ${entry.name} · ${money}`;
    case "SKIPPED":
      return `Omitido · ${entry.name}`;
    case "PARTIAL":
      return `${mark}${overdue ? "⚠" : "◐"} Falta ${money} · ${entry.name}`;
    case "OVERDUE":
      return `⚠ Vencido · ${entry.name} · ${money}`;
    default:
      return `${mark}Pendiente · ${entry.name} · ${money}`;
  }
}

function statusLine(entry: CalendarEntry, overdue: boolean) {
  switch (entry.status) {
    case "PAID":
      if (entry.type === "CREDIT_CARD") return "Pagado";
      if (!entry.transactionId) return "Pagado (solo marcado, sin registrar el gasto)";
      return `Pagado ${paidText(entry.paidOn, entry.paidAccountName)}`.trim();
    case "SKIPPED":
      return "Omitido";
    case "PARTIAL":
      return overdue ? `Pagado en parte · ${overdueText(entry.dueDate)}` : "Pagado en parte";
    case "OVERDUE":
      return `Vencido · ${overdueText(entry.dueDate)}`;
    default:
      return "Pendiente";
  }
}

// Servicio o préstamo: lo pagado (y el estimado si difiere) o lo que toca pagar.
function amountLine(entry: CalendarEntry) {
  if (entry.status === "SKIPPED") return null;
  if (entry.status === "PAID") {
    const differs = Math.abs(entry.amount - entry.estimated) >= 0.005 && entry.estimated > 0;
    return `Pagaste ${formatCurrency(entry.amount)}${differs ? ` · estimado ${formatCurrency(entry.estimated)}` : ""}`;
  }
  if (entry.amount <= 0) return null;
  return entry.type === "LOAN" ? `Cuota: ${formatCurrency(entry.amount)}` : `Estimado: ${formatCurrency(entry.amount)}`;
}

function loanLines(entry: CalendarEntry) {
  const installment = entry.installment;
  if (!installment) return [];
  const breakdown = [
    `capital ${formatCurrency(installment.principal)}`,
    `interés ${formatCurrency(installment.interest)}`,
    installment.insurance > 0 ? `seguros ${formatCurrency(installment.insurance)}` : null,
  ].filter(Boolean);
  return [
    `Cuota ${installment.number}/${installment.count}: ${breakdown.join(", ")}`,
    `Saldo después: ${formatCurrency(installment.balance)}`,
  ];
}

// Una moneda de la tarjeta: pagada (con día, cuenta y TC), solo marcada o lo que falta.
function cardPartLine(label: string, part: PartView, format: (amount: number) => string, rate: number | null) {
  if (part.settled) {
    if (part.amount <= 0) return null;
    if (part.markOnly) return `${label}: ${format(part.amount)} (solo marcado)`;
    const tc = rate !== null ? ` a TC ${formatRate(rate)}` : "";
    return `${label}: pagaste ${format(part.amount)}${tc} ${paidText(part.paidOn, part.accountName)}`.trim();
  }
  return part.pending > 0 ? `${label}: falta ${format(part.pending)}` : null;
}

function cardLines(entry: CalendarEntry) {
  const lines: string[] = [];
  if (entry.parts) {
    const parts = [
      cardPartLine("Soles", entry.parts.pen, formatCurrency, null),
      cardPartLine("Dólares", entry.parts.usd, formatUsd, entry.exchangeRate),
    ].filter((line): line is string => line !== null);
    lines.push(...(parts.length > 0 ? parts : ["Sin deuda en el ciclo"]));
  }
  if (needsPayment(entry)) {
    const statement = entry.statementAmount !== null || entry.statementAmountUsd !== null;
    lines.push(
      statement
        ? "Deuda del estado de cuenta"
        : `Estimado con los consumos del ciclo${entry.cycle?.open ? " (sigue abierto: puede subir)" : ""}`
    );
  }
  if (entry.cycle) {
    lines.push(`Consumos del ${formatDayMonth(entry.cycle.start)} al ${formatDayMonth(entry.cycle.closing)}`);
  }
  if (entry.cycleChange) lines.push("Ojo: los consumos del ciclo cambiaron después de pagarla");
  return lines;
}

function entryDescription(entry: CalendarEntry, overdue: boolean, big: boolean, url: string) {
  const lines = [
    statusLine(entry, overdue),
    ...(entry.type === "CREDIT_CARD" ? cardLines(entry) : [amountLine(entry), ...loanLines(entry)]),
    entry.categoryName ? `Categoría: ${entry.categoryName}` : null,
    big && !overdue ? `Prioridad alta: uno de los ${BIG_PER_MONTH} pagos más grandes del mes` : null,
    `Abrir: ${url}`,
  ];
  return lines.filter(Boolean).join("\n");
}

// Los más grandes por pagar de cada mes (dólares pasados a soles para comparar).
function bigEntryKeys(entries: CalendarEntry[], rate: number) {
  const byMonth = new Map<string, CalendarEntry[]>();
  for (const entry of entries.filter(needsPayment)) {
    const month = entry.dueDateValue.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), entry]);
  }
  const keys = new Set<string>();
  const toPay = (entry: CalendarEntry) => entry.amountPen + entry.amountUsd * rate;
  for (const list of byMonth.values()) {
    if (list.length <= BIG_PER_MONTH) continue;
    [...list]
      .sort((a, b) => toPay(b) - toPay(a))
      .slice(0, BIG_PER_MONTH)
      .filter((entry) => toPay(entry) > 0)
      .forEach((entry) => keys.add(entry.key));
  }
  return keys;
}

// Eventos del feed de un usuario: vencimientos, cierres de tarjeta, prepagos y, si hay
// vencidos, un aviso en el día de hoy. Cada evento es de día completo; la alarma solo
// va en lo que falta pagar.
export async function buildFeedEvents(userId: string, baseUrl: string): Promise<IcalEvent[]> {
  const today = todayInLima();
  const start = shiftDay(today, -PAST_DAYS);
  const end = shiftDay(today, FUTURE_DAYS);

  const [entries, prepayments, lastRate] = await Promise.all([
    getEntriesForUser(userId, start, end),
    prepaymentsForUser(userId, start, end),
    latestExchangeRate(userId),
  ]);

  const big = bigEntryKeys(entries, lastRate ?? 1);
  const events: IcalEvent[] = [];

  for (const entry of entries) {
    const overdue = isOverdue(entry, today);
    const isBig = big.has(entry.key);
    const url = entryUrl(baseUrl, entry);

    events.push({
      uid: `${entry.key}@mis-finanzas`,
      date: entry.dueDate,
      summary: entrySummary(entry, overdue, isBig),
      description: entryDescription(entry, overdue, isBig, url),
      url,
      alarm: needsPayment(entry) ? "dayBefore" : undefined,
      priority: overdue || isBig ? HIGH_PRIORITY : undefined,
    });

    if (entry.type === "CREDIT_CARD" && entry.cycle) {
      const closeUrl = `${baseUrl}/dashboard/tarjetas/${entry.scheduledPaymentId}?ciclo=${toUTCDateInputValue(entry.cycle.closing).slice(0, 7)}`;
      events.push({
        uid: `close:${entry.key}@mis-finanzas`,
        date: entry.cycle.closing,
        summary: `Cierre · ${entry.name}`,
        description: `Desde mañana los consumos van al siguiente ciclo\nAbrir: ${closeUrl}`,
        url: closeUrl,
      });
    }
  }

  // Un evento nuevo cada día (UID con la fecha) para que vuelva a avisar mientras haya vencidos.
  const overdue = entries.filter((entry) => isOverdue(entry, today));
  if (overdue.length > 0) {
    const url = `${baseUrl}/dashboard/calendario`;
    const pen = overdue.reduce((sum, entry) => sum + entry.amountPen, 0);
    const usd = overdue.reduce((sum, entry) => sum + entry.amountUsd, 0);
    events.push({
      uid: `vencidos:${toUTCDateInputValue(today)}@mis-finanzas`,
      date: today,
      summary: `⚠ ${overdue.length === 1 ? "1 pago vencido" : `${overdue.length} pagos vencidos`} · ${formatMixed(pen, usd)}`,
      description: [
        ...overdue.map((entry) => `• ${entry.name} · ${formatEntryAmount(entry)} · ${overdueText(entry.dueDate)}`),
        `Abrir: ${url}`,
      ].join("\n"),
      url,
      alarm: "sameDay",
      priority: HIGH_PRIORITY,
    });
  }

  for (const prepayment of prepayments) {
    const done = prepayment.status === "DONE";
    const money = formatCurrency(prepayment.amount);
    const url = `${baseUrl}/dashboard/prestamos/${prepayment.scheduledPaymentId}`;
    events.push({
      uid: `prepago:${prepayment.id}@mis-finanzas`,
      date: prepayment.date,
      summary: `${done ? "✓ " : ""}Prepago · ${prepayment.loanName} · ${money}`,
      description: `${prepayment.note ?? "Pago extra a capital"}\nAbrir: ${url}`,
      url,
      alarm: done ? undefined : "dayBefore",
    });
  }

  return events;
}
