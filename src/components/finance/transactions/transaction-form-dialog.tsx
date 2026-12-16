"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CategoryCombobox } from "@/components/finance/categories/category-combobox";
import { ReasonField } from "@/components/finance/transactions/reason-field";
import { useCreateCategory } from "@/components/finance/categories/use-create-category";
import { PaymentMethodSelect } from "@/components/finance/shared/payment-method-select";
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
import { createTransaction } from "@/features/transactions/actions";
import type { ReasonSuggestion } from "@/features/categories/queries";
import { todayInLima, toUTCDateInputValue } from "@/lib/date";
import type { MovementKind } from "@/lib/labels";
import type { PaymentMethod } from "@/generated/prisma/client";
import { FlagChip } from "@/components/finance/flags/flag-chip";
import type { FlagView } from "@/lib/flags";

type CategoryOption = { id: string; name: string };
type AccountOption = { id: string; name: string };

// Lo que se copia al duplicar un movimiento: todos sus valores (la hora es la de guardar).
export type TransactionCopy = {
  kind: MovementKind;
  // En soles; en un consumo en dólares se usa `foreignAmount` (US$).
  amount: number;
  currency: ChargeCurrency;
  foreignAmount: number | null;
  categoryId: string;
  reason: string | null;
  paymentMethod: PaymentMethod | null;
  cardId: string | null;
  accountId: string | null;
  // "YYYY-MM-DD".
  date: string;
  description: string | null;
  receiptUrls: string[];
  // Marcas que tiene: la copia las lleva también.
  flags: FlagView[];
};

export function TransactionFormDialog({
  accounts,
  incomeCategories,
  expenseCategories,
  frequentCategoryIds,
  reasonSuggestions,
  defaultPaymentMethod = null,
  defaultCardId = null,
  defaultAccountId = null,
  defaultKind = null,
  trigger,
  copyFrom = null,
  open: openProp,
  onOpenChange,
}: {
  accounts: AccountOption[];
  incomeCategories: CategoryOption[];
  expenseCategories: CategoryOption[];
  frequentCategoryIds: string[];
  // Por id de categoría.
  reasonSuggestions: Record<string, ReasonSuggestion[]>;
  // Método (y tarjeta) del filtro de Transacciones: el gasto nuevo arranca con ese método.
  defaultPaymentMethod?: PaymentMethod | null;
  defaultCardId?: string | null;
  // Cuenta del filtro de Transacciones: el movimiento nuevo arranca con esa cuenta.
  defaultAccountId?: string | null;
  // Tipo del filtro de Transacciones: el modal abre en esa pestaña (Gasto si no hay).
  defaultKind?: MovementKind | null;
  // Disparador propio (p. ej. "+ Consumo" en el detalle de una tarjeta); si no, "Agregar movimiento".
  trigger?: React.ReactNode;
  // Duplicar: el formulario arranca con una copia de este movimiento (ver `TransactionCopy`).
  copyFrom?: TransactionCopy | null;
  // Controlado desde afuera (el "+" de la barra del celular, el menú ⋯ de una fila): sin
  // disparador. Se monta de nuevo en cada apertura para arrancar limpio (o con la copia).
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen, controlled] = useControllableOpen(openProp, onOpenChange);
  // Valores con los que arranca (y vuelve) el formulario: la copia o los filtros de la página.
  const initialKind: MovementKind = copyFrom?.kind ?? defaultKind ?? "EXPENSE";
  const initialMethod = copyFrom ? copyFrom.paymentMethod : defaultPaymentMethod;
  const initialCardId = copyFrom ? copyFrom.cardId : defaultCardId;
  const initialAccountId = copyFrom ? copyFrom.accountId : defaultAccountId;
  const initialCurrency: ChargeCurrency = copyFrom?.currency ?? "PEN";
  const initialAmount = !copyFrom
    ? ""
    : (copyFrom.currency === "USD" && copyFrom.foreignAmount !== null
        ? copyFrom.foreignAmount
        : copyFrom.amount
      ).toFixed(2);
  const [kind, setKind] = useState<MovementKind>(initialKind);
  const [categories, setCategories] = useState({ INCOME: incomeCategories, EXPENSE: expenseCategories });
  const [categoryId, setCategoryId] = useState(copyFrom?.categoryId ?? "");
  // Motivo a completar al elegir la categoría por uno de sus motivos (o el de la copia).
  // `key` remonta el campo para que tome el valor nuevo.
  const [reasonPrefill, setReasonPrefill] = useState({ key: 0, value: copyFrom?.reason ?? "" });
  // Con tarjeta de crédito el gasto es un consumo: no pide cuenta.
  const [method, setMethod] = useState<PaymentMethod | null>(initialMethod);
  // Remonta el método de pago al limpiar el formulario.
  const [methodKey, setMethodKey] = useState(0);
  // Un consumo con tarjeta puede ser en dólares; el monto se controla para estimar los soles.
  const [currency, setCurrency] = useState<ChargeCurrency>(initialCurrency);
  const [amount, setAmount] = useState(initialAmount);

  const [state, formAction, pending] = useActionState(createTransaction, null);
  const {
    create: createCategory,
    pending: categoryPending,
    error: categoryError,
    setError: setCategoryError,
  } = useCreateCategory((created) => {
    setCategories((prev) => ({ ...prev, [created.kind]: [...prev[created.kind], created] }));
    setCategoryId(created.id);
  });

  // Vuelve a la copia completa (cada vez que se abre "Duplicar" y después de guardar).
  function resetToCopy() {
    if (!copyFrom) return;
    setKind(copyFrom.kind);
    setMethod(copyFrom.paymentMethod);
    setMethodKey((key) => key + 1);
    setCurrency(initialCurrency);
    setAmount(initialAmount);
    setCategoryId(copyFrom.categoryId);
    setReasonPrefill((prev) => ({ key: prev.key + 1, value: copyFrom.reason ?? "" }));
    setCategoryError(null);
  }

  const formRef = useRef<HTMLFormElement>(null);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && !state?.error) {
      setOpen(false);
      formRef.current?.reset();
      if (copyFrom) {
        resetToCopy();
        return;
      }
      setKind(initialKind);
      setMethod(defaultPaymentMethod);
      setMethodKey((key) => key + 1);
      setCurrency("PEN");
      setAmount("");
      setCategoryId("");
      setCategoryError(null);
    }
    wasPending.current = pending;
    // `resetToCopy` cambia en cada render, pero el efecto solo actúa al terminar de guardar.
  }, [pending, state, setOpen, setCategoryError, defaultPaymentMethod, initialKind, copyFrom, resetToCopy]);

  // El contenido del modal se desmonta al cerrarse: al abrirlo, el tipo y el método vuelven a
  // los del filtro para que coincidan con lo que muestran los selectores.
  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next && copyFrom) {
      resetToCopy();
      return;
    }
    if (next) {
      if (kind !== initialKind) {
        setKind(initialKind);
        setCategoryId("");
      }
      setMethod(defaultPaymentMethod);
      setCurrency("PEN");
    }
  }

  function handleSelectCategory(id: string, reason?: string) {
    setCategoryId(id);
    setCategoryError(null);
    if (reason) setReasonPrefill((prev) => ({ key: prev.key + 1, value: reason }));
  }

  const currentCategories = categories[kind];
  const isCharge = kind === "EXPENSE" && method === "CREDIT_CARD";
  const isUsd = isCharge && currency === "USD";

  return (
    <ResponsiveFormDialog
      open={open}
      onOpenChange={handleOpenChange}
      trigger={
        controlled
          ? null
          : (trigger ?? (
              <Button>
                <Plus />
                Agregar movimiento
              </Button>
            ))
      }
      title={copyFrom ? "Duplicar movimiento" : "Nuevo movimiento"}
      description={
        copyFrom ? "Una copia con todos sus valores: cambiá lo que haga falta antes de guardar." : "Registrá un ingreso o un gasto."
      }
      action={formAction}
      formRef={formRef}
      footer={
        // Un consumo con tarjeta no sale de ninguna cuenta: se puede guardar aunque no haya cuentas.
        <Button type="submit" disabled={pending || (accounts.length === 0 && !isCharge)}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
      }
    >
      <input type="hidden" name="kind" value={kind} />

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={kind}
          onValueChange={(value) => {
            setKind(value as MovementKind);
            // Al volver a Gasto el selector se monta de nuevo con el método del filtro (o el de la copia).
            setMethod(initialMethod);
            setCategoryId("");
            setCategoryError(null);
          }}
        >
          <TabsList>
            <TabsTrigger value="EXPENSE">Gasto</TabsTrigger>
            <TabsTrigger value="INCOME">Ingreso</TabsTrigger>
          </TabsList>
        </Tabs>
        <AmountInput id="tx-amount" prefix={isUsd ? "US$" : "S/"} value={amount} onChange={setAmount} />
        {isCharge && <ChargeCurrencyToggle currency={currency} onCurrencyChange={setCurrency} />}
      </div>
      {isCharge && <ChargeCurrencyHint currency={currency} amount={amount} />}

      <div className="grid grid-cols-2 gap-3">
        {kind === "EXPENSE" && (
          <PaymentMethodSelect
            key={methodKey}
            id="tx-payment-method"
            compact
            defaultValue={initialMethod}
            defaultCardId={initialCardId}
            onMethodChange={setMethod}
          />
        )}
        <div className="order-2">
          <CompactDateField id="tx-date" defaultValue={copyFrom?.date ?? toUTCDateInputValue(todayInLima())} />
        </div>
        {!isCharge && (
          <div className={`flex flex-col gap-1.5 ${kind === "EXPENSE" ? "order-3 col-span-2" : "order-1"}`}>
            <Label htmlFor="tx-account" className="text-xs text-muted-foreground">
              Cuenta
            </Label>
            <Select name="accountId" defaultValue={initialAccountId ?? undefined} required>
              <SelectTrigger id="tx-account" className="w-full">
                <SelectValue placeholder="Elegí una cuenta" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    {account.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {accounts.length === 0 && (
              <p className="text-xs text-muted-foreground">Primero creá una cuenta en la sección Cuentas.</p>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="tx-category" className="text-xs text-muted-foreground">
            Categoría
          </Label>
          <input type="hidden" name="categoryId" value={categoryId} />
          <CategoryCombobox
            id="tx-category"
            categories={currentCategories}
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
          id="tx-reason"
          defaultValue={reasonPrefill.value}
          suggestions={reasonSuggestions[categoryId] ?? []}
          canSave={categoryId !== ""}
        />
      </div>

      <MoreDetailsFields
        idPrefix="tx"
        defaultDescription={copyFrom?.description ?? null}
        defaultReceiptUrls={copyFrom?.receiptUrls ?? []}
        descriptionPlaceholder="Ej. Con el equipo por el cumpleaños de Ana"
      />

      {/* Las marcas del original también van en la copia. */}
      {copyFrom && copyFrom.flags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-muted-foreground">Marcas</span>
          {copyFrom.flags.map((flag) => (
            <span key={flag.id}>
              <input type="hidden" name="flagId" value={flag.id} />
              <FlagChip flag={flag} />
            </span>
          ))}
        </div>
      )}

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
    </ResponsiveFormDialog>
  );
}
