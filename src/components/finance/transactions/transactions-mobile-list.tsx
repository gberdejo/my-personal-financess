"use client";

import { Fragment, useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { Copy, CreditCard, FileUp, Flag, MoreHorizontal, Paperclip, PiggyBank, Trash2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChargeStatusChip } from "@/components/finance/cards/charge-status-chip";
import { FlagChip } from "@/components/finance/flags/flag-chip";
import { TransactionFlagsSheet } from "@/components/finance/flags/transaction-flags-button";
import { ReceiptsDialog } from "@/components/finance/shared/receipts-dialog";
import { EditTransactionDialog } from "@/components/finance/transactions/edit-transaction-dialog";
import { EditUsdPaymentDialog } from "@/components/finance/transactions/edit-usd-payment-dialog";
import { TransactionFormDialog } from "@/components/finance/transactions/transaction-form-dialog";
import type { ReasonSuggestion } from "@/features/categories/queries";
import type { FlagOption } from "@/features/flags/queries";
import { deleteTransaction } from "@/features/transactions/actions";
import type { TransactionListItem } from "@/features/transactions/queries";
import { parseDateOnly, shiftDay, toUTCDateInputValue } from "@/lib/date";
import {
  formatCurrency,
  formatLimaTime,
  formatRate,
  formatTransactionDate,
  formatUsd,
  formatWeekdayDayMonth,
  roundMoney,
} from "@/lib/format";
import { IMPORT_SOURCES, isImportSource } from "@/lib/imports/sources";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };

type Action = "edit" | "usd" | "flags" | "duplicate" | "receipts" | "delete";

// Modal abierto (uno solo para toda la lista). Al cerrarse se conserva con `open: false` para
// que se vea la animación; `nonce` lo vuelve a montar en cada apertura.
type ActiveDialog = { id: string; action: Action; open: boolean; nonce: number };

type Day = { key: string; date: Date; items: TransactionListItem[]; net: number };

const label = (t: TransactionListItem) => t.reason ?? t.description ?? "—";

// Vienen ordenadas por fecha (desc): basta con cortar cuando cambia el día. El neto es
// ingresos − gastos; los pagos de tarjeta no cuentan, igual que en la línea de totales.
function groupByDay(transactions: TransactionListItem[]) {
  const days: Day[] = [];
  for (const t of transactions) {
    const key = toUTCDateInputValue(t.date);
    let day = days.at(-1);
    if (!day || day.key !== key) {
      day = { key, date: t.date, items: [], net: 0 };
      days.push(day);
    }
    day.items.push(t);
    if (t.kind === "INCOME") day.net += t.amount;
    else if (t.kind === "EXPENSE") day.net -= t.amount;
  }
  return days.map((day) => ({ ...day, net: roundMoney(day.net) }));
}

// De dónde salió: la tarjeta de un consumo, el método de un gasto o, si no, la cuenta.
function sourceLabel(t: TransactionListItem) {
  if (t.charge) return t.cardName;
  if (t.kind === "EXPENSE" && t.paymentMethod) return PAYMENT_METHOD_LABELS[t.paymentMethod];
  return t.accountName;
}

function Amount({ t }: { t: TransactionListItem }) {
  const sign = t.kind === "INCOME" ? "+" : "-";
  if (t.currency === "USD" && t.foreignAmount !== null) {
    return (
      <>
        {sign}
        {formatUsd(t.foreignAmount)}
        <span className="block text-xs font-normal text-muted-foreground">
          {t.exchangeRate !== null
            ? `${formatCurrency(t.amount)} · TC ${formatRate(t.exchangeRate)}`
            : `≈ ${formatCurrency(t.amount)}`}
        </span>
      </>
    );
  }
  return (
    <>
      {sign}
      {formatCurrency(t.amount)}
    </>
  );
}

// Contenido de la fila. Va dentro de un botón o un link: solo spans (en bloque), no div ni p.
function RowContent({ t }: { t: TransactionListItem }) {
  const detail = [t.categoryName, formatLimaTime(t.createdAt), sourceLabel(t)].filter(Boolean).join(" · ");
  return (
    <>
      <span className="block min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label(t)}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
        {(t.charge || t.flags.length > 0) && (
          <span className="mt-1 flex flex-wrap items-center gap-1">
            {t.charge && <ChargeStatusChip status={t.charge.status} />}
            {t.flags.map((f) => (
              <FlagChip key={f.id} flag={f} />
            ))}
          </span>
        )}
      </span>
      <span
        className={cn(
          "shrink-0 text-right text-sm font-medium whitespace-nowrap tabular-nums",
          t.kind === "INCOME" ? "text-income" : "text-expense"
        )}
      >
        <Amount t={t} />
      </span>
    </>
  );
}

const ROW_CLASS =
  "flex w-full items-center gap-3 py-3 pr-12 pl-4 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60 active:bg-muted/60";

// Toda la fila es el blanco: abre Editar (o el editor del pago en dólares); un pago en soles
// lleva al periodo que pagó.
function Row({ t, onAction }: { t: TransactionListItem; onAction: (action: Action) => void }) {
  const usdEditable = t.isUsdPayment && t.foreignAmount !== null && t.exchangeRate !== null;

  if (t.kind !== "CARD_PAYMENT" || usdEditable) {
    return (
      <button type="button" className={ROW_CLASS} onClick={() => onAction(t.kind === "CARD_PAYMENT" ? "usd" : "edit")}>
        <span className="sr-only">Editar: </span>
        <RowContent t={t} />
      </button>
    );
  }
  if (t.cardPaymentHref) {
    return (
      <Link href={t.cardPaymentHref} className={ROW_CLASS}>
        <RowContent t={t} />
      </Link>
    );
  }
  return (
    <div className={cn(ROW_CLASS, "hover:bg-transparent active:bg-transparent")}>
      <RowContent t={t} />
    </div>
  );
}

function RowMenu({ t, onAction }: { t: TransactionListItem; onAction: (action: Action) => void }) {
  const hasLinks = t.charge || t.cardPaymentHref || t.budget || t.imports.length > 0;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-9 text-muted-foreground">
          <MoreHorizontal />
          <span className="sr-only">Más acciones de {label(t)}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem className="py-2" onSelect={() => onAction("flags")}>
          <Flag />
          Marcas
        </DropdownMenuItem>
        {/* Un pago de tarjeta paga un periodo: no se duplica. */}
        {t.kind !== "CARD_PAYMENT" && (
          <DropdownMenuItem className="py-2" onSelect={() => onAction("duplicate")}>
            <Copy />
            Duplicar
          </DropdownMenuItem>
        )}
        {t.receiptUrls.length > 0 && (
          <DropdownMenuItem className="py-2" onSelect={() => onAction("receipts")}>
            <Paperclip />
            Comprobantes
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">{t.receiptUrls.length}</span>
          </DropdownMenuItem>
        )}
        {hasLinks && <DropdownMenuSeparator />}
        {t.charge && (
          <DropdownMenuItem className="py-2" asChild>
            <Link href={t.charge.href}>
              <CreditCard />
              Ver ciclo de la tarjeta
            </Link>
          </DropdownMenuItem>
        )}
        {t.cardPaymentHref && (
          <DropdownMenuItem className="py-2" asChild>
            <Link href={t.cardPaymentHref}>
              <CreditCard />
              Ver el periodo pagado
            </Link>
          </DropdownMenuItem>
        )}
        {t.budget && (
          <DropdownMenuItem className="py-2" asChild>
            <Link href={`/dashboard/presupuestos/${t.budget.id}`}>
              <PiggyBank />
              Ir al presupuesto
            </Link>
          </DropdownMenuItem>
        )}
        {t.imports.map((item) => (
          <DropdownMenuItem key={item.importId} className="py-2" asChild>
            <Link href={`/dashboard/importaciones/${item.importId}?estado=aplicados`}>
              <FileUp />
              Ir a la importación
              {t.imports.length > 1 && (
                <span className="ml-auto text-xs text-muted-foreground">
                  {isImportSource(item.source) ? IMPORT_SOURCES[item.source].label : item.source}
                </span>
              )}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="py-2" variant="destructive" onSelect={() => onAction("delete")}>
          <Trash2 />
          Eliminar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DeleteDialog({
  t,
  open,
  onOpenChange,
}: {
  t: TransactionListItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const isCardPayment = t.kind === "CARD_PAYMENT";

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{isCardPayment ? "¿Eliminar este pago de tarjeta?" : "¿Eliminar este movimiento?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {isCardPayment
              ? "El periodo de la tarjeta vuelve a quedar pendiente, se borra también su pago en soles o en dólares y el monto vuelve a la cuenta."
              : "Esta acción no se puede deshacer."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await deleteTransaction(t.id);
              })
            }
          >
            Eliminar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Listado de Transacciones en el celular: agrupado por día, la fila abre Editar y el resto
// de las acciones va en el menú ⋯. En escritorio se usa la tabla.
export function TransactionsMobileList({
  transactions,
  today,
  emptyMessage,
  flagOptions,
  accounts,
  incomeCategories,
  expenseCategories,
  frequentCategoryIds,
  reasonSuggestions,
}: {
  transactions: TransactionListItem[];
  // "YYYY-MM-DD" en Lima, para "Hoy" y "Ayer".
  today: string;
  emptyMessage: string;
  flagOptions: FlagOption[];
  accounts: Option[];
  incomeCategories: Option[];
  expenseCategories: Option[];
  frequentCategoryIds: string[];
  reasonSuggestions: Record<string, ReasonSuggestion[]>;
}) {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const setOpen = useCallback((open: boolean) => setDialog((prev) => prev && { ...prev, open }), []);

  if (transactions.length === 0) {
    return (
      <Card className="md:hidden">
        <p className="px-4 text-sm text-muted-foreground">{emptyMessage}</p>
      </Card>
    );
  }

  const days = groupByDay(transactions);
  const todayDate = parseDateOnly(today);
  const yesterday = todayDate ? toUTCDateInputValue(shiftDay(todayDate, -1)) : null;
  const thisYear = today.slice(0, 4);

  const dayLabel = (day: Day) => {
    const date = day.key.startsWith(thisYear) ? formatWeekdayDayMonth(day.date) : formatTransactionDate(day.date);
    if (day.key === today) return `Hoy · ${date}`;
    if (day.key === yesterday) return `Ayer · ${date}`;
    return date;
  };

  // Si la transacción ya no está (se borró), su modal se desmonta.
  const active = dialog ? transactions.find((t) => t.id === dialog.id) : undefined;

  function renderDialog(t: TransactionListItem, current: ActiveDialog) {
    const open = current.open;
    switch (current.action) {
      case "edit":
        if (t.kind === "CARD_PAYMENT") return null;
        return (
          <EditTransactionDialog
            open={open}
            onOpenChange={setOpen}
            transactionId={t.id}
            kind={t.kind}
            currentDate={toUTCDateInputValue(t.date)}
            currentAmount={t.amount}
            currentCurrency={t.currency}
            currentForeignAmount={t.foreignAmount}
            currentExchangeRate={t.exchangeRate}
            amountLock={t.amountLock}
            currentCategoryId={t.categoryId}
            currentPaymentMethod={t.paymentMethod}
            currentCardId={t.cardId}
            currentAccountId={t.accountId}
            accounts={accounts}
            currentReason={t.reason}
            currentDescription={t.description}
            currentReceiptUrls={t.receiptUrls}
            categories={t.kind === "INCOME" ? incomeCategories : expenseCategories}
            frequentCategoryIds={frequentCategoryIds}
            reasonSuggestions={reasonSuggestions}
          />
        );
      case "usd":
        if (t.foreignAmount === null || t.exchangeRate === null) return null;
        return (
          <EditUsdPaymentDialog
            open={open}
            onOpenChange={setOpen}
            transactionId={t.id}
            currentDate={toUTCDateInputValue(t.date)}
            currentUsd={t.foreignAmount}
            currentRate={t.exchangeRate}
          />
        );
      case "duplicate":
        if (t.kind === "CARD_PAYMENT") return null;
        return (
          <TransactionFormDialog
            open={open}
            onOpenChange={setOpen}
            accounts={accounts}
            incomeCategories={incomeCategories}
            expenseCategories={expenseCategories}
            frequentCategoryIds={frequentCategoryIds}
            reasonSuggestions={reasonSuggestions}
            copyFrom={{
              kind: t.kind,
              amount: t.amount,
              currency: t.currency,
              foreignAmount: t.foreignAmount,
              categoryId: t.categoryId,
              reason: t.reason,
              paymentMethod: t.paymentMethod,
              cardId: t.cardId,
              accountId: t.accountId,
              date: toUTCDateInputValue(t.date),
              description: t.description,
              receiptUrls: t.receiptUrls,
              flags: t.flags,
            }}
          />
        );
      case "flags":
        return (
          <TransactionFlagsSheet
            open={open}
            onOpenChange={setOpen}
            transactionId={t.id}
            flags={t.flags}
            options={flagOptions}
            title={label(t)}
          />
        );
      case "receipts":
        return (
          <ReceiptsDialog
            open={open}
            onOpenChange={setOpen}
            urls={t.receiptUrls}
            title={t.reason ?? t.description ?? undefined}
          />
        );
      case "delete":
        return <DeleteDialog open={open} onOpenChange={setOpen} t={t} />;
    }
  }

  return (
    <div className="flex flex-col gap-4 md:hidden">
      {days.map((day) => (
        <section key={day.key} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h2
              className={cn(
                "text-[10px] font-medium tracking-wide uppercase",
                day.key === today ? "text-primary" : "text-muted-foreground"
              )}
            >
              {dayLabel(day)}
            </h2>
            <span
              className={cn(
                "text-xs font-medium tabular-nums",
                day.net > 0 ? "text-income" : day.net < 0 ? "text-expense" : "text-muted-foreground"
              )}
            >
              {day.net > 0 ? "+" : day.net < 0 ? "-" : ""}
              {formatCurrency(Math.abs(day.net))}
            </span>
          </div>
          <Card className="gap-0 py-0">
            <ul className="divide-y">
              {day.items.map((t) => {
                const onAction = (action: Action) =>
                  setDialog((prev) => ({ id: t.id, action, open: true, nonce: (prev?.nonce ?? 0) + 1 }));
                return (
                  <li key={t.id} className="relative">
                    <Row t={t} onAction={onAction} />
                    <div className="absolute inset-y-0 right-1.5 flex items-center">
                      <RowMenu t={t} onAction={onAction} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ))}

      {dialog && active && <Fragment key={`${dialog.action}-${dialog.nonce}`}>{renderDialog(active, dialog)}</Fragment>}
    </div>
  );
}
