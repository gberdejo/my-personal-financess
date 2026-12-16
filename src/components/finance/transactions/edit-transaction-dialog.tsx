"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Lock, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CategoryCombobox } from "@/components/finance/categories/category-combobox";
import { AmountInput } from "@/components/finance/shared/amount-input";
import { CompactDateField } from "@/components/finance/shared/compact-date-field";
import { MoreDetailsFields } from "@/components/finance/transactions/more-details-fields";
import { useControllableOpen } from "@/hooks/use-controllable-open";
import { ResponsiveFormDialog } from "@/components/finance/shared/responsive-form-dialog";
import {
  ChargeCurrencyHint,
  ChargeCurrencyToggle,
  type ChargeCurrency,
} from "@/components/finance/transactions/charge-currency-field";
import { PaymentMethodSelect } from "@/components/finance/shared/payment-method-select";
import { ReasonField } from "@/components/finance/transactions/reason-field";
import { useCreateCategory } from "@/components/finance/categories/use-create-category";
import { updateTransaction } from "@/features/transactions/actions";
import { formatCurrency, formatUsd } from "@/lib/format";
import { AMOUNT_LOCK_LABELS, type AmountLock } from "@/lib/transaction-lock";
import type { ReasonSuggestion } from "@/features/categories/queries";
import type { PaymentMethod } from "@/generated/prisma/client";
import type { MovementKind } from "@/lib/labels";

type CategoryOption = { id: string; name: string };
type AccountOption = { id: string; name: string };

export function EditTransactionDialog({
  transactionId,
  kind,
  currentDate,
  currentAmount,
  currentCurrency = "PEN",
  currentForeignAmount = null,
  currentExchangeRate = null,
  amountLock,
  currentCategoryId,
  currentPaymentMethod,
  currentCardId,
  currentAccountId,
  accounts = [],
  currentReason,
  currentDescription,
  currentReceiptUrls,
  categories: initialCategories,
  frequentCategoryIds,
  reasonSuggestions,
  trigger,
  open: openProp,
  onOpenChange,
}: {
  transactionId: string;
  kind: MovementKind;
  currentDate: string;
  // Siempre en soles. Un consumo en dólares trae además su monto en US$ y, si ya se pagó, su tipo de cambio.
  currentAmount: number;
  currentCurrency?: ChargeCurrency;
  currentForeignAmount?: number | null;
  currentExchangeRate?: number | null;
  // Gasto de un prepago: el monto se ve pero no se edita.
  amountLock: { kind: AmountLock; href: string } | null;
  currentCategoryId: string;
  currentPaymentMethod: PaymentMethod | null;
  currentCardId: string | null;
  // Null en un consumo con tarjeta (todavía no salió de ninguna cuenta).
  currentAccountId: string | null;
  // Para elegir de qué cuenta sale un consumo que pasa a otro método.
  accounts?: AccountOption[];
  currentReason: string | null;
  currentDescription: string | null;
  currentReceiptUrls: string[];
  // Las del mismo tipo que el movimiento: no se puede pasar de gasto a ingreso.
  categories: CategoryOption[];
  frequentCategoryIds: string[];
  // Por id de categoría.
  reasonSuggestions: Record<string, ReasonSuggestion[]>;
  // Disparador propio (p. ej. la fila entera de un consumo en el celular); si no, el lápiz.
  trigger?: React.ReactNode;
  // Controlado desde afuera (p. ej. la lista del celular): sin disparador. Se monta de nuevo
  // en cada apertura para arrancar desde los valores guardados.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen, controlled] = useControllableOpen(openProp, onOpenChange);
  const [categories, setCategories] = useState(initialCategories);
  const [categoryId, setCategoryId] = useState(currentCategoryId);
  // Igual que al crear: elegir la categoría por un motivo lo completa.
  const [reasonPrefill, setReasonPrefill] = useState({ key: 0, value: currentReason ?? "" });
  const [method, setMethod] = useState<PaymentMethod | null>(currentPaymentMethod);
  const isCharge = kind === "EXPENSE" && currentAccountId === null;
  const initialAmount = (currentCurrency === "USD" && currentForeignAmount !== null ? currentForeignAmount : currentAmount).toFixed(2);
  const [currency, setCurrency] = useState<ChargeCurrency>(currentCurrency);
  // Se controla para estimar los soles de un consumo en dólares.
  const [amount, setAmount] = useState(initialAmount);
  // Solo un consumo que sigue con tarjeta puede ser en dólares.
  const isUsd = isCharge && method === "CREDIT_CARD" && !amountLock && currency === "USD";
  // Un consumo que deja de ser con tarjeta pasa a salir de una cuenta.
  const needsAccount = isCharge && method !== "CREDIT_CARD";
  const {
    create: createCategory,
    pending: categoryPending,
    error: categoryError,
    setError: setCategoryError,
  } = useCreateCategory((created) => {
    setCategories((prev) => [...prev, created]);
    setCategoryId(created.id);
  });
  const [state, formAction, pending] = useActionState(
    updateTransaction.bind(null, transactionId),
    null
  );
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && !state?.error) {
      setOpen(false);
    }
    wasPending.current = pending;
  }, [pending, state, setOpen]);

  // Un consumo en dólares que pasa a soles muestra los soles que tenía (exactos o estimados);
  // si vuelve a dólares, vuelve su monto en US$. Se hace en los handlers, no en un efecto.
  function syncAmount(toUsd: boolean) {
    if (currentCurrency !== "USD" || currentForeignAmount === null) return;
    setAmount((toUsd ? currentForeignAmount : currentAmount).toFixed(2));
  }

  function changeMethod(next: PaymentMethod | null) {
    setMethod(next);
    syncAmount(next === "CREDIT_CARD" && currency === "USD");
  }

  function changeCurrency(next: ChargeCurrency) {
    setCurrency(next);
    syncAmount(method === "CREDIT_CARD" && next === "USD");
  }

  // Al reabrir, arranca de nuevo desde los valores guardados.
  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setMethod(currentPaymentMethod);
      setCurrency(currentCurrency);
      setAmount(initialAmount);
      setCategoryId(currentCategoryId);
      setCategoryError(null);
      setReasonPrefill((prev) => ({ key: prev.key + 1, value: currentReason ?? "" }));
    }
  }

  function handleSelectCategory(id: string, reason?: string) {
    setCategoryId(id);
    setCategoryError(null);
    if (reason) setReasonPrefill((prev) => ({ key: prev.key + 1, value: reason }));
  }

  const showToggle = isCharge && method === "CREDIT_CARD" && !amountLock;

  return (
    <ResponsiveFormDialog
      open={open}
      onOpenChange={handleOpenChange}
      trigger={
        controlled
          ? null
          : (trigger ?? (
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
                <Pencil className="size-4" />
                <span className="sr-only">Editar movimiento</span>
              </Button>
            ))
      }
      title="Editar movimiento"
      description={
        isCharge
          ? "Es un consumo con tarjeta: no sale de ninguna cuenta hasta que pagues su periodo."
          : "El tipo no se puede modificar."
      }
      action={formAction}
      footer={
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
      }
    >
      <div className="flex items-center gap-3">
        <AmountInput
          id="edit-tx-amount"
          prefix={isUsd ? "US$" : "S/"}
          value={amount}
          onChange={setAmount}
          locked={
            amountLock ? (
              <>
                <Lock className="size-4 text-muted-foreground" />
                {currentCurrency === "USD" && currentForeignAmount !== null
                  ? formatUsd(currentForeignAmount)
                  : formatCurrency(currentAmount)}
              </>
            ) : undefined
          }
        />
        {showToggle && <ChargeCurrencyToggle currency={currency} onCurrencyChange={changeCurrency} />}
      </div>
      {showToggle && (
        <ChargeCurrencyHint
          currency={currency}
          amount={amount}
          ownRate={currentCurrency === "USD" ? currentExchangeRate : null}
        />
      )}
      {!amountLock && !isUsd && currentCurrency === "USD" && (
        <p className="text-xs text-muted-foreground tabular-nums">Pasa a soles: {formatCurrency(Number(amount) || 0)}</p>
      )}
      {amountLock && (
        <p className="text-xs text-muted-foreground">
          {AMOUNT_LOCK_LABELS[amountLock.kind]}{" "}
          <Link href={amountLock.href} className="font-medium text-primary hover:underline">
            Ir ahí
          </Link>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        {kind === "EXPENSE" && (
          <PaymentMethodSelect
            key={open ? "open" : "closed"}
            id="edit-tx-payment-method"
            compact
            defaultValue={currentPaymentMethod}
            defaultCardId={currentCardId}
            legacyAccountName={isCharge ? undefined : (accounts.find((a) => a.id === currentAccountId)?.name ?? null)}
            onMethodChange={changeMethod}
          />
        )}
        <div className={kind === "EXPENSE" ? "order-2" : "col-span-2"}>
          <CompactDateField id="edit-tx-date" defaultValue={currentDate} />
        </div>
        {needsAccount && (
          <div className="order-3 col-span-2 flex flex-col gap-1.5">
            <Label htmlFor="edit-tx-account" className="text-xs text-muted-foreground">
              Cuenta
            </Label>
            <Select name="accountId" required>
              <SelectTrigger id="edit-tx-account" className="w-full">
                <SelectValue placeholder="¿De qué cuenta salió?" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Deja de ser un consumo de la tarjeta y resta de esa cuenta.</p>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="edit-tx-category" className="text-xs text-muted-foreground">
            Categoría
          </Label>
          <input type="hidden" name="categoryId" value={categoryId} />
          <CategoryCombobox
            id="edit-tx-category"
            categories={categories}
            value={categoryId}
            frequentIds={frequentCategoryIds}
            reasonSuggestions={reasonSuggestions}
            creating={categoryPending}
            onSelect={handleSelectCategory}
            onCreate={(name) => createCategory(name, kind)}
          />
          {categoryError && <p className="text-sm text-destructive">{categoryError}</p>}
        </div>

        <ReasonField
          key={reasonPrefill.key}
          id="edit-tx-reason"
          defaultValue={reasonPrefill.value}
          suggestions={reasonSuggestions[categoryId] ?? []}
          canSave={categoryId !== ""}
        />
      </div>

      <MoreDetailsFields
        idPrefix="edit-tx"
        defaultDescription={currentDescription}
        defaultReceiptUrls={currentReceiptUrls}
      />

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
    </ResponsiveFormDialog>
  );
}
