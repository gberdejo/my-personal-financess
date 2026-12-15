import type { ComponentProps } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChargeStatusChip } from "@/components/finance/cards/charge-status-chip";
import { EditTransactionDialog } from "@/components/finance/transactions/edit-transaction-dialog";
import type { CardCharge } from "@/features/cards/queries";
import { toUTCDateInputValue } from "@/lib/date";
import { formatCurrency, formatRate, formatTransactionDateTime, formatUsd } from "@/lib/format";

type EditProps = ComponentProps<typeof EditTransactionDialog>;

// Datos que el formulario de edición necesita además del consumo.
export type ChargeEditContext = Pick<
  EditProps,
  "accounts" | "categories" | "frequentCategoryIds" | "reasonSuggestions"
>;

// Monto de un consumo: en dólares, con su equivalente en soles (exacto si ya tiene TC).
function ChargeAmount({ charge }: { charge: CardCharge }) {
  if (charge.currency === "USD" && charge.foreignAmount !== null) {
    return (
      <>
        -{formatUsd(charge.foreignAmount)}
        <span className="block text-xs font-normal text-muted-foreground">
          {charge.exchangeRate !== null
            ? `${formatCurrency(charge.amount)} · TC ${formatRate(charge.exchangeRate)}`
            : `≈ ${formatCurrency(charge.amount)} (estimado)`}
        </span>
      </>
    );
  }
  return <>-{formatCurrency(charge.amount)}</>;
}

function ChargeEdit({
  charge,
  context,
  trigger,
}: {
  charge: CardCharge;
  context: ChargeEditContext;
  trigger?: React.ReactNode;
}) {
  return (
    <EditTransactionDialog
      trigger={trigger}
      transactionId={charge.id}
      kind={charge.kind}
      currentDate={toUTCDateInputValue(charge.date)}
      currentAmount={charge.amount}
      currentCurrency={charge.currency}
      currentForeignAmount={charge.foreignAmount}
      currentExchangeRate={charge.exchangeRate}
      amountLock={charge.amountLock}
      currentCategoryId={charge.categoryId}
      currentPaymentMethod={charge.paymentMethod}
      currentCardId={charge.cardId}
      currentAccountId={null}
      currentReason={charge.reason}
      currentDescription={charge.description}
      currentReceiptUrls={charge.receiptUrls}
      {...context}
    />
  );
}

// Consumos del ciclo: tabla en escritorio y lista en el celular. `rowStatus` da el
// estado de cada consumo, o null si el estado es el mismo para todo el ciclo (se muestra
// una sola vez en el encabezado).
export function CardChargesList({
  charges,
  rowStatus,
  context,
}: {
  charges: CardCharge[];
  rowStatus: ((charge: CardCharge) => "PENDING" | "PAID") | null;
  context: ChargeEditContext;
}) {
  const label = (charge: CardCharge) => charge.reason ?? charge.description ?? "—";

  return (
    <>
      <ul className="divide-y border-t md:hidden">
        {/* En el celular la fila entera abre la edición: es un blanco más grande que un lápiz. */}
        {charges.map((charge) => (
          <li key={charge.id}>
            <ChargeEdit
              charge={charge}
              context={context}
              trigger={
                <button
                  type="button"
                  aria-label={`Editar ${label(charge)}`}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60 active:bg-muted/60"
                >
                  {/* Dentro de un botón solo va contenido en línea: spans en bloque, no div ni p. */}
                  <span className="block min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{label(charge)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {charge.categoryName} · {formatTransactionDateTime(charge.date, charge.createdAt)}
                    </span>
                    {rowStatus && <ChargeStatusChip status={rowStatus(charge)} className="mt-1" />}
                  </span>
                  <span className="shrink-0 text-right text-sm font-medium whitespace-nowrap text-expense tabular-nums">
                    <ChargeAmount charge={charge} />
                  </span>
                </button>
              }
            />
          </li>
        ))}
      </ul>

      <Table className="hidden md:table">
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Fecha</TableHead>
            <TableHead>Motivo</TableHead>
            <TableHead>Categoría</TableHead>
            <TableHead className="text-right">Monto</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {charges.map((charge) => (
            <TableRow key={charge.id}>
              <TableCell className="pl-4 whitespace-nowrap">
                {formatTransactionDateTime(charge.date, charge.createdAt)}
              </TableCell>
              <TableCell className="max-w-56">
                <p className="truncate">{label(charge)}</p>
                {rowStatus && <ChargeStatusChip status={rowStatus(charge)} className="mt-1" />}
              </TableCell>
              <TableCell>{charge.categoryName}</TableCell>
              <TableCell className="text-right font-medium whitespace-nowrap text-expense tabular-nums">
                <ChargeAmount charge={charge} />
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end">
                  <ChargeEdit charge={charge} context={context} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
