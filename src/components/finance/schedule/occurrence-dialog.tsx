"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Pencil, Plus, TriangleAlert, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SheetContent } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLastExchangeRate, useMarketRate } from "@/components/finance/cards/credit-cards-context";
import { AmountInput } from "@/components/finance/shared/amount-input";
import { OccurrenceStatusMark, occurrenceAmountClass } from "@/components/finance/schedule/occurrence-row";
import { PaymentMethodSelect } from "@/components/finance/shared/payment-method-select";
import { useIsMobile } from "@/hooks/use-mobile";
import { useControllableOpen } from "@/hooks/use-controllable-open";
import {
  acknowledgeCardCycleChange,
  payOccurrence,
  skipOccurrence,
  undoOccurrence,
} from "@/features/schedule/actions";
import { payCardPart, undoCardPart } from "@/features/cards/payments";
import { saveCardStatementPart } from "@/features/cards/actions";
import type { CalendarEntry, OccurrenceStatusView, PartView } from "@/features/schedule/queries";
import { parseDateOnly, shiftDay, todayInLima, toUTCDateInputValue } from "@/lib/date";
import { toSoles } from "@/lib/currency";
import { cn } from "@/lib/utils";
import {
  formatCurrency,
  formatDate,
  formatDayMonth,
  formatRate,
  formatEntryAmount,
  formatMixed,
  formatTransactionDate,
  formatUsd,
} from "@/lib/format";

type AccountOption = { id: string; name: string };

const STATUS_LABELS: Record<CalendarEntry["status"], string> = {
  PENDING: "Pendiente",
  OVERDUE: "Vencido",
  PARTIAL: "Pagado en parte",
  PAID: "Pagado",
  SKIPPED: "Omitido",
};

// Contenedor del modal: diálogo centrado en escritorio y hoja inferior en el celular.
// Sheet y Dialog comparten la misma raíz de Radix, así que el resto no cambia.
function OccurrenceContent({ mobile, children }: { mobile: boolean; children: React.ReactNode }) {
  if (mobile) {
    return (
      <SheetContent
        side="bottom"
        className="max-h-[90dvh] gap-4 overflow-y-auto rounded-t-xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {children}
      </SheetContent>
    );
  }
  return <DialogContent className="max-h-[90dvh] overflow-y-auto">{children}</DialogContent>;
}

type OccurrenceDialogProps = {
  entry: CalendarEntry;
  accounts: AccountOption[];
  // Disparador. Sin él, el padre controla la apertura con `open`/`onOpenChange`
  // (p. ej. al entrar desde el link de un evento del calendario del celular).
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

// Detalle de una cuota del calendario. Se monta de nuevo si
// cambia el vencimiento (p. ej. "Pagar ahora" pasa al siguiente después de pagar): así el
// modal abierto se cierra en vez de quedar mostrando otro vencimiento.
export function OccurrenceDialog(props: OccurrenceDialogProps) {
  return <OccurrenceDialogBody key={props.entry.key} {...props} />;
}

function OccurrenceDialogBody({ entry, accounts, children, open: openProp, onOpenChange }: OccurrenceDialogProps) {
  const [open, setOpen] = useControllableOpen(openProp, onOpenChange);
  const today = toUTCDateInputValue(todayInLima());
  const [accountId, setAccountId] = useState(entry.accountId ?? "");
  // Ya está en Transacciones: solo se marca, sin crear otro gasto (servicios y préstamos).
  const [markOnly, setMarkOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(
    payOccurrence.bind(null, entry.scheduledPaymentId, entry.dueDateValue),
    null
  );
  const [otherPending, startTransition] = useTransition();
  const wasPending = useRef(false);
  // En el celular se abre como hoja desde abajo, como los demás formularios.
  const isMobile = useIsMobile();

  useEffect(() => {
    if (wasPending.current && !pending && !state?.error) {
      setOpen(false);
    }
    wasPending.current = pending;
  }, [pending, state, setOpen]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setError(null);
      setMarkOnly(false);
      setAccountId(entry.accountId ?? "");
      setOpenPart(null);
    }
  }

  function skip() {
    startTransition(async () => {
      const result = await skipOccurrence(entry.scheduledPaymentId, entry.dueDateValue);
      if (result?.error) setError(result.error);
      else setOpen(false);
    });
  }

  function undo() {
    startTransition(async () => {
      await undoOccurrence(entry.scheduledPaymentId, entry.dueDateValue);
      setOpen(false);
    });
  }

  function acknowledge() {
    startTransition(async () => {
      await acknowledgeCardCycleChange(entry.scheduledPaymentId, entry.dueDateValue);
    });
  }

  const isCard = entry.type === "CREDIT_CARD";
  // Tarjeta: se resuelve por partes; solo "omitida" usa el texto de resuelto.
  const resolved = isCard ? entry.status === "SKIPPED" : entry.status === "PAID" || entry.status === "SKIPPED";
  const parts = entry.parts;
  const anySettled = !!parts && (parts.pen.settled || parts.usd.settled);
  // Tarjeta: un solo formulario abierto a la vez: pagar o corregir la deuda de una moneda.
  const [openPart, setOpenPart] = useState<{ part: "PEN" | "USD"; mode: PartMode } | null>(null);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <OccurrenceContent mobile={isMobile}>
        {isCard ? (
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pr-6">
              <DialogTitle>{entry.name}</DialogTitle>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <OccurrenceStatusMark status={entry.status} className="size-3.5" />
                {STATUS_LABELS[entry.status]}
              </span>
            </div>
            <DialogDescription>
              Vence el {formatTransactionDate(entry.dueDate)}
              {entry.cycle && (
                <>
                  {" · "}consumos del {formatDayMonth(entry.cycle.start)} al{" "}
                  {formatDayMonth(shiftDay(entry.cycle.end, -1))}
                  {entry.cycle.open && " (ciclo en curso)"}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{entry.name}</DialogTitle>
              <DialogDescription>
                Vence el {formatTransactionDate(entry.dueDate)} · {STATUS_LABELS[entry.status]}
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-start justify-between gap-4 rounded-lg bg-muted/60 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{entry.categoryName ?? "Tarjeta de crédito"}</p>
                {entry.statementAmount !== null ? (
                  <p className="text-xs text-muted-foreground">Deuda del estado de cuenta</p>
                ) : entry.cycle && (
                  <p className="text-xs text-muted-foreground">
                    Consumos del {formatDate(entry.cycle.start)} al {formatDate(shiftDay(entry.cycle.end, -1))}
                    {entry.cycle.open && " · ciclo en curso"}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <span className="text-lg font-semibold text-expense tabular-nums">{formatEntryAmount(entry)}</span>
                {entry.status === "PAID" && (entry.amountPen !== entry.estimated || entry.amountUsd !== entry.estimatedUsd) && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    estimado {formatMixed(entry.estimated, entry.estimatedUsd)}
                  </span>
                )}
              </div>
            </div>
          </>
        )}

        {entry.installment && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground tabular-nums">
              Cuota {entry.installment.number}/{entry.installment.count} · capital{" "}
              {formatCurrency(entry.installment.principal)} · interés {formatCurrency(entry.installment.interest)}
              {entry.installment.insurance > 0 && ` · seguros ${formatCurrency(entry.installment.insurance)}`}
            </span>
            <Link
              href={`/dashboard/prestamos/${entry.scheduledPaymentId}`}
              className="flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Ver préstamo
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        )}

        {resolved ? (
          <div className="flex flex-col gap-4">
            {entry.cycleChange && (
              <CycleChangeNotice change={entry.cycleChange} pending={otherPending} onAcknowledge={acknowledge} />
            )}
            <p className="text-sm text-muted-foreground">
              {entry.status === "SKIPPED"
                ? "Esta cuota se omitió. Al deshacer vuelve a quedar pendiente."
                  : entry.transactionId
                    ? "Se registró como gasto en Transacciones. Al deshacer se borra ese gasto y la cuota vuelve a quedar pendiente."
                    : "Marcada como pagada. Al deshacer vuelve a quedar pendiente."}
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={undo} disabled={otherPending}>
                {otherPending ? "Deshaciendo…" : "Deshacer"}
              </Button>
            </DialogFooter>
          </div>
        ) : isCard && parts ? (
          <div className="flex flex-col gap-4">
            {entry.cycleChange && (
              <CycleChangeNotice change={entry.cycleChange} pending={otherPending} onAcknowledge={acknowledge} />
            )}
            <div className="flex flex-col gap-2">
              <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                {entry.status === "PAID" ? "Lo que pagaste" : "Lo que debes"}
              </p>
              <div className="divide-y rounded-xl border">
                {(["PEN", "USD"] as const).map((part) => (
                  <CardPartRow
                    key={part}
                    entry={entry}
                    part={part}
                    view={part === "PEN" ? parts.pen : parts.usd}
                    accounts={accounts}
                    mode={openPart?.part === part ? openPart.mode : null}
                    onModeChange={(mode) => setOpenPart(mode ? { part, mode } : null)}
                    onPaid={() => {
                      // Si la otra moneda ya no debe nada, no queda nada por hacer acá.
                      const other = part === "PEN" ? parts.usd : parts.pen;
                      if (other.settled || other.pending < 0.005) setOpen(false);
                      else setOpenPart(null);
                    }}
                  />
                ))}
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter className="gap-2">
              {anySettled ? (
                <Button variant="outline" onClick={undo} disabled={otherPending}>
                  {otherPending ? "Deshaciendo…" : "Deshacer todo"}
                </Button>
              ) : (
                <Button variant="ghost" onClick={skip} disabled={otherPending}>
                  Omitir esta vez
                </Button>
              )}
            </DialogFooter>
          </div>
        ) : (
          <form action={formAction} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor={`pay-amount-${entry.key}`}>Monto real (S/)</Label>
              <Input
                id={`pay-amount-${entry.key}`}
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                defaultValue={entry.amount > 0 ? entry.amount.toFixed(2) : undefined}
                required
              />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="markOnly"
                checked={markOnly}
                onChange={(e) => setMarkOnly(e.target.checked)}
                className="size-4 accent-primary"
              />
              Ya está en Transacciones: solo marcar como pagada
            </label>

            {markOnly ? (
              <p className="text-xs text-muted-foreground">
                No se crea otro gasto. Usalo para cuotas que pagaste antes de cargarlas acá.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`pay-account-${entry.key}`}>Cuenta</Label>
                    <Select name="accountId" value={accountId} onValueChange={setAccountId} required>
                      <SelectTrigger id={`pay-account-${entry.key}`} className="w-full">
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
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`pay-date-${entry.key}`}>Fecha de pago</Label>
                    <Input id={`pay-date-${entry.key}`} name="date" type="date" defaultValue={today} required />
                  </div>
                </div>
                <PaymentMethodSelect id={`pay-method-${entry.key}`} defaultValue={entry.paymentMethod} />
              </>
            )}

            {(state?.error || error) && <p className="text-sm text-destructive">{state?.error ?? error}</p>}

            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" onClick={skip} disabled={otherPending || pending}>
                Omitir esta vez
              </Button>
              <Button type="submit" disabled={pending || otherPending || (!markOnly && accounts.length === 0)}>
                {pending ? "Registrando…" : markOnly ? "Marcar como pagada" : "Registrar pago"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </OccurrenceContent>
    </Dialog>
  );
}

// Una moneda (soles o dólares) del vencimiento de una tarjeta, como una línea de un estado
// de cuenta: marca de estado, monto y una sola acción. Se paga, se marca o se deshace sin
// tocar la otra; el formulario se abre debajo de la fila.
// Qué hay abierto debajo de la fila de una moneda: el pago o el editor de la deuda.
type PartMode = "pay" | "debt";

function CardPartRow({
  entry,
  part,
  view,
  accounts,
  mode,
  onModeChange,
  onPaid,
}: {
  entry: CalendarEntry;
  part: "PEN" | "USD";
  view: PartView;
  accounts: AccountOption[];
  mode: PartMode | null;
  onModeChange: (mode: PartMode | null) => void;
  // Se pagó o marcó esta moneda.
  onPaid: () => void;
}) {
  const isUsd = part === "USD";
  const money = isUsd ? formatUsd : formatCurrency;
  const title = isUsd ? "Dólares" : "Soles";
  const noDebt = view.settled ? view.amount <= 0 : view.pending <= 0;
  const [undoing, startTransition] = useTransition();
  const [clearing, startClearing] = useTransition();
  const [clearError, setClearError] = useState<string | null>(null);

  function undo() {
    startTransition(async () => {
      await undoCardPart(entry.scheduledPaymentId, entry.dueDateValue, part);
      onModeChange(null);
    });
  }

  // Deshace la deuda ingresada: la moneda vuelve al estimado (0 si no tiene consumos).
  function clearDebt() {
    setClearError(null);
    startClearing(async () => {
      const result = await saveCardStatementPart(entry.scheduledPaymentId, entry.dueDateValue, part, null, new FormData());
      if (result?.error) setClearError(result.error);
      else onModeChange(null);
    });
  }

  // La marca reutiliza la del calendario: pagada, pendiente o vencida.
  const mark: OccurrenceStatusView = view.settled ? "PAID" : entry.status === "OVERDUE" ? "OVERDUE" : "PENDING";
  const fromStatement = isUsd ? entry.statementAmountUsd !== null : entry.statementAmount !== null;
  const estimate = isUsd ? entry.estimatedUsd : entry.estimated;
  // La deuda se corrige mientras la moneda no esté resuelta.
  const editable = !view.settled;
  // Deshacer la deuda ingresada: vuelve al estimado o, sin consumos, a 0.
  const clearLabel = estimate > 0 ? "Volver al estimado" : "Quitar";

  let detail: string;
  // Dólares pagados: el TC y lo que salió en soles, en su propia línea.
  const conversion =
    isUsd && view.settled && !noDebt && entry.exchangeRate !== null
      ? `TC ${formatRate(entry.exchangeRate)} = ${formatCurrency(toSoles(view.amount, entry.exchangeRate))}`
      : null;
  if (noDebt) {
    detail = view.settled ? "Sin deuda en esta moneda" : "Sin consumos en esta moneda";
  } else if (view.settled) {
    if (view.markOnly) detail = "Marcado como pagado";
    else {
      detail = "Pagado";
      if (view.paidOn) detail += ` el ${formatDayMonth(view.paidOn)}`;
      if (view.accountName) detail += ` desde ${view.accountName}`;
    }

  } else {
    detail = `${entry.status === "OVERDUE" ? "Vencido" : "Pendiente"} · ${
      fromStatement ? "según el estado de cuenta" : "estimado de consumos"
    }`;
    if (!isUsd && entry.cycle?.open) detail += " (puede subir)";
  }

  return (
    <section className="flex flex-col gap-3 p-3">
      <div className="flex items-center gap-3">
        <OccurrenceStatusMark status={noDebt ? "SKIPPED" : mark} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium">{title}</p>
            {editable && !noDebt ? (
              <button
                type="button"
                onClick={() => onModeChange(mode === "debt" ? null : "debt")}
                aria-expanded={mode === "debt"}
                title={`Corregir lo que debés en ${title.toLowerCase()}`}
                className={cn(
                  "-mx-1.5 flex items-center gap-1.5 rounded-md px-1.5 text-base font-semibold transition-colors hover:bg-muted",
                  occurrenceAmountClass(mark)
                )}
              >
                {money(view.pending)}
                <Pencil className="size-3 text-muted-foreground" />
                <span className="sr-only">Corregir lo que debés en {title.toLowerCase()}</span>
              </button>
            ) : (
              <p
                className={cn(
                  "text-base font-semibold",
                  noDebt ? "text-muted-foreground tabular-nums" : occurrenceAmountClass(mark)
                )}
              >
                {money(view.settled ? view.amount : view.pending)}
              </p>
            )}
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {detail}
            {editable && fromStatement && mode !== "debt" && (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={clearDebt}
                  disabled={clearing}
                  className="font-medium text-primary hover:underline disabled:opacity-50"
                >
                  {clearing ? "Deshaciendo…" : clearLabel}
                </button>
              </>
            )}
          </p>
          {conversion && <p className="text-xs text-muted-foreground tabular-nums">{conversion}</p>}
          {clearError && <p className="text-xs text-destructive">{clearError}</p>}
        </div>
        {view.settled && !noDebt ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={undo}
            disabled={undoing}
            className="text-muted-foreground hover:text-foreground"
            title={`Deshacer el pago en ${title.toLowerCase()}`}
          >
            <Undo2 className="size-4" />
            <span className="sr-only">Deshacer el pago en {title.toLowerCase()}</span>
          </Button>
        ) : editable && noDebt ? (
          mode !== "debt" && (
            <Button type="button" size="sm" variant="outline" onClick={() => onModeChange("debt")}>
              <Plus />
              Agregar deuda
            </Button>
          )
        ) : (
          editable &&
          mode !== "pay" && (
            <Button type="button" size="sm" onClick={() => onModeChange("pay")}>
              Pagar
            </Button>
          )
        )}
      </div>

      {editable && mode === "debt" && (
        <CardDebtForm
          entry={entry}
          part={part}
          current={view.pending}
          estimate={estimate}
          fromStatement={fromStatement}
          onDone={() => onModeChange(null)}
        />
      )}
      {editable && !noDebt && mode === "pay" && (
        <CardPartForm
          entry={entry}
          part={part}
          pending={view.pending}
          accounts={accounts}
          onCancel={() => onModeChange(null)}
          onPaid={onPaid}
        />
      )}
    </section>
  );
}

// Corrige lo que se debe en una moneda (deuda del estado de cuenta), abierto debajo de su
// fila. "Volver al estimado" (o "Quitar deuda" sin consumos) la borra y la moneda vuelve
// a la suma de sus consumos, que puede ser 0.
function CardDebtForm({
  entry,
  part,
  current,
  estimate,
  fromStatement,
  onDone,
}: {
  entry: CalendarEntry;
  part: "PEN" | "USD";
  current: number;
  estimate: number;
  fromStatement: boolean;
  onDone: () => void;
}) {
  const isUsd = part === "USD";
  const money = isUsd ? formatUsd : formatCurrency;
  const [amount, setAmount] = useState(current > 0 ? current.toFixed(2) : "");
  const [state, formAction, pending] = useActionState(
    saveCardStatementPart.bind(null, entry.scheduledPaymentId, entry.dueDateValue, part),
    null
  );
  const [, startTransition] = useTransition();
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && !state?.error) onDone();
    wasPending.current = pending;
  }, [pending, state, onDone]);

  // Sin monto: la moneda vuelve al estimado de consumos.
  function resetToEstimate() {
    startTransition(() => formAction(new FormData()));
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg bg-muted/50 p-3">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-medium">Lo que dice tu estado de cuenta</p>
        <AmountInput id={`debt-${entry.key}-${part}`} prefix={isUsd ? "US$" : "S/"} value={amount} onChange={setAmount} />
        <p className="text-xs text-muted-foreground tabular-nums">
          {estimate > 0 ? `Tus consumos suman ${money(estimate)}.` : "No hay consumos registrados en esta moneda."}
        </p>
      </div>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {fromStatement && (
          <Button type="button" variant="link" size="sm" onClick={resetToEstimate} disabled={pending} className="mr-auto px-0">
            {estimate > 0 ? `Volver al estimado (${money(estimate)})` : "Quitar deuda"}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}

// Formulario de pago de una moneda, abierto debajo de su fila.
function CardPartForm({
  entry,
  part,
  pending: amountDue,
  accounts,
  onCancel,
  onPaid,
}: {
  entry: CalendarEntry;
  part: "PEN" | "USD";
  pending: number;
  accounts: AccountOption[];
  onCancel: () => void;
  onPaid: () => void;
}) {
  const isUsd = part === "USD";
  const prefix = isUsd ? "US$" : "S/";
  const id = `${entry.key}-${part}`;
  const today = toUTCDateInputValue(todayInLima());
  const [amount, setAmount] = useState(amountDue > 0 ? amountDue.toFixed(2) : "");
  const [markOnly, setMarkOnly] = useState(false);
  const [accountId, setAccountId] = useState(entry.accountId ?? "");
  // TC controlado: arranca con el del BCRP (o tu último pago) y los botones lo cambian.
  const market = useMarketRate();
  const lastRate = useLastExchangeRate();
  const [rate, setRate] = useState(String(market?.rate ?? lastRate ?? ""));
  const marketDate = market ? parseDateOnly(market.date) : null;
  const [state, formAction, pending] = useActionState(
    payCardPart.bind(null, entry.scheduledPaymentId, entry.dueDateValue, part),
    null
  );
  const wasPending = useRef(false);

  // Pagada esta moneda: el modal decide si se cierra o sigue con la otra.
  useEffect(() => {
    if (wasPending.current && !pending && !state?.error) onPaid();
    wasPending.current = pending;
  }, [pending, state, onPaid]);

  const usd = Number(amount);
  const rateValue = Number(rate);
  const soles = isUsd && usd > 0 && rateValue > 0 ? toSoles(usd, rateValue) : null;
  const rateOptions = [
    market && marketDate ? { label: `BCRP ${formatDayMonth(marketDate)}`, value: market.rate } : null,
    lastRate !== null ? { label: "Tu último pago", value: lastRate } : null,
  ].filter((option): option is { label: string; value: number } => option !== null);

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg bg-muted/50 p-3">
      <div className={isUsd ? "grid grid-cols-[1fr_7rem] gap-2" : "flex"}>
        <AmountInput id={`pay-amount-${id}`} prefix={prefix} value={amount} onChange={setAmount} />
        {isUsd && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`pay-rate-${id}`} className="sr-only">
              Tipo de cambio de tu banco
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs font-medium text-muted-foreground">
                TC
              </span>
              <Input
                id={`pay-rate-${id}`}
                name="exchangeRate"
                type="number"
                step="0.0001"
                min="0.0001"
                inputMode="decimal"
                value={rate}
                onChange={(event) => setRate(event.target.value)}
                className="h-11 pl-8 text-base tabular-nums"
                required
              />
            </div>
          </div>
        )}
      </div>

      {isUsd && (
        <div className="flex flex-col gap-1.5">
          {rateOptions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {rateOptions.map((option) => {
                const active = Number(rate) === option.value;
                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setRate(String(option.value))}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs tabular-nums transition-colors",
                      active
                        ? "border-primary/40 bg-primary/10 font-medium text-primary"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {option.label} {formatRate(option.value)}
                  </button>
                );
              })}
            </div>
          )}
          <p className="text-xs text-muted-foreground tabular-nums">
            {soles !== null ? (
              <>
                = <span className="font-medium text-foreground">{formatCurrency(soles)}</span>{" "}
                {markOnly ? "con el TC de tu banco" : "salen de tu cuenta"}
              </>
            ) : (
              "Poné el tipo de cambio que te cobró tu banco."
            )}
          </p>
        </div>
      )}

      {!markOnly && (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`pay-account-${id}`} className="text-xs text-muted-foreground">
              Desde la cuenta
            </Label>
            <Select name="accountId" value={accountId} onValueChange={setAccountId} required>
              <SelectTrigger id={`pay-account-${id}`} className="w-full bg-background">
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
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`pay-date-${id}`} className="text-xs text-muted-foreground">
              Fecha de pago
            </Label>
            <Input id={`pay-date-${id}`} name="date" type="date" defaultValue={today} className="bg-background" required />
          </div>
        </div>
      )}

      <label className="flex items-start gap-2 text-xs text-muted-foreground">
        <input
          type="checkbox"
          name="markOnly"
          checked={markOnly}
          onChange={(event) => setMarkOnly(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span>
          Solo marcar como pagado: ya está en Transacciones y no se crea otro pago.
          {isUsd && markOnly && " El TC se guarda igual: los consumos en dólares del ciclo quedan con él."}
        </span>
      </label>

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={pending || (!markOnly && accounts.length === 0)}>
          {pending
            ? "Registrando…"
            : markOnly
              ? "Marcar como pagado"
              : `Pagar ${usd > 0 ? (isUsd ? formatUsd(usd) : formatCurrency(usd)) : prefix}`}
        </Button>
      </div>
    </form>
  );
}

// La tarjeta se marcó como pagada y después cambiaron los gastos de su ciclo
// (se editó, agregó o borró un gasto con tarjeta).
function CycleChangeNotice({
  change,
  pending,
  onAcknowledge,
}: {
  change: NonNullable<CalendarEntry["cycleChange"]>;
  pending: boolean;
  onAcknowledge: () => void;
}) {
  // Qué cambió en cada moneda (con signo).
  const diffs = [
    { value: change.after - change.before, format: formatCurrency },
    { value: change.afterUsd - change.beforeUsd, format: formatUsd },
  ]
    .filter((d) => Math.abs(d.value) >= 0.005)
    .map((d) => `${d.value > 0 ? "+" : "−"}${d.format(Math.abs(d.value))}`)
    .join(" ");
  return (
    <div className="flex flex-col gap-2 rounded-md bg-amber-500/10 px-3 py-2.5 text-sm">
      <p className="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
        <TriangleAlert className="size-4 shrink-0" />
        Los gastos del ciclo cambiaron después de marcarla
      </p>
      <p className="text-xs text-muted-foreground tabular-nums">
        Al marcarla sumaban {formatMixed(change.before, change.beforeUsd)}; ahora suman{" "}
        {formatMixed(change.after, change.afterUsd)} ({diffs}). Revisá si lo que pagaste cubre la deuda; si no, deshacé y volvé a marcarla
        con el monto correcto.
      </p>
      <Button variant="outline" size="sm" className="self-end" onClick={onAcknowledge} disabled={pending}>
        Entendido
      </Button>
    </div>
  );
}
