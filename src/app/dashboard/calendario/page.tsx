import { headers } from "next/headers";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CalendarFeedDialog } from "@/components/finance/schedule/calendar-feed-dialog";
import { CalendarMonthGrid } from "@/components/finance/schedule/calendar-month-grid";
import { MonthNav } from "@/components/finance/schedule/month-nav";
import { OccurrenceDeepLink } from "@/components/finance/schedule/occurrence-deep-link";
import { OccurrenceRow } from "@/components/finance/schedule/occurrence-row";
import { ScheduleSuggestions } from "@/components/finance/schedule/schedule-suggestions";
import { ScheduledPaymentFormDialog } from "@/components/finance/schedule/scheduled-payment-form-dialog";
import { ScheduledPaymentsList } from "@/components/finance/schedule/scheduled-payments-list";
import { getAccounts } from "@/features/accounts/queries";
import { getCalendarFeed } from "@/features/calendar-feed/queries";
import { getCategories } from "@/features/categories/queries";
import { getPrepaymentsForRange } from "@/features/loans/queries";
import {
  getCalendarEntry,
  getCalendarMonth,
  getScheduledPayments,
  getScheduleSuggestions,
  getUpcomingAndOverdue,
  type CalendarEntry,
} from "@/features/schedule/queries";
import { daysUntil, monthKey, monthLabel, monthRange, parseMonthParam } from "@/lib/date";
import { formatMixed } from "@/lib/format";
import { publicOrigin } from "@/lib/origin";
import { cn } from "@/lib/utils";

// Pendientes y vencidos: `amount` de una tarjeta es solo su parte en soles; los dólares van aparte.
function total(entries: CalendarEntry[]) {
  return {
    pen: entries.reduce((sum, entry) => sum + entry.amount, 0),
    usd: entries.reduce((sum, entry) => sum + entry.amountUsd, 0),
  };
}

function dueLabel(entry: CalendarEntry) {
  const days = daysUntil(entry.dueDate);
  if (days < -1) return `Venció hace ${-days} días`;
  if (days === -1) return "Venció ayer";
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Vence mañana";
  return `Vence en ${days} días`;
}

function countLabel(count: number, singular: string, plural: string) {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
}

export default async function CalendarioPage({
  searchParams,
}: {
  // `abrir`: "<pagoId>:<YYYY-MM-DD>" de un vencimiento cuyo modal se abre al entrar (link del
  // calendario del celular).
  searchParams: Promise<{ month?: string; abrir?: string }>;
}) {
  const { month: monthParam, abrir } = await searchParams;
  const { year, month } = parseMonthParam(monthParam);
  const range = monthRange(year, month);
  const [openPaymentId, openDueDate] = abrir?.split(":") ?? [];

  const [entries, prepayments, { overdue, upcoming }, payments, suggestions, accounts, categories, feed, openEntry] =
    await Promise.all([
      getCalendarMonth(year, month),
      getPrepaymentsForRange(range.start, range.end),
      getUpcomingAndOverdue(),
      getScheduledPayments(),
      getScheduleSuggestions(),
      getAccounts(),
      getCategories("EXPENSE"),
      getCalendarFeed(),
      openPaymentId && openDueDate ? getCalendarEntry(openPaymentId, openDueDate) : null,
    ]);

  const site = publicOrigin(await headers());
  const feedPath = feed && site ? `//${site.host}/api/calendario/${feed.token}` : null;
  const httpsUrl = feedPath && site ? `${site.protocol}:${feedPath}` : null;
  const webcalUrl = feedPath ? `webcal:${feedPath}` : null;

  const pendingInMonth = entries.filter((e) => e.status === "PENDING" || e.status === "OVERDUE" || e.status === "PARTIAL");
  // Los prepagos planificados del mes también son plata que va a salir.
  const pendingPrepayments = prepayments.filter((p) => p.status !== "DONE");
  const pendingPrepaymentsTotal = pendingPrepayments.reduce((sum, p) => sum + p.amount, 0);
  const pendingTotal = total(pendingInMonth);
  const attention = [...overdue, ...upcoming];

  return (
    <div className="flex flex-col gap-4">
      {/* En el celular: título y acciones arriba, el mes en una fila propia de ancho completo. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
        <h1 className="mr-auto font-heading text-2xl font-medium italic md:text-3xl">Calendario</h1>
        <MonthNav year={year} month={month} className="order-last w-full sm:order-none sm:w-auto" />
        <CalendarFeedDialog httpsUrl={httpsUrl} webcalUrl={webcalUrl} />
        <ScheduledPaymentFormDialog accounts={accounts} categories={categories} />
      </div>

      {openEntry && (
        <OccurrenceDeepLink
          entry={openEntry}
          accounts={accounts}
          closeHref={`/dashboard/calendario?month=${monthKey(year, month)}`}
        />
      )}

      {payments.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Sin pagos programados todavía</CardTitle>
            <CardDescription>
              Agregá tus servicios (luz, agua, internet) y gastos fijos con su fecha de pago. El calendario te muestra
              qué vence cada mes y, al pagarlos, se registran como gastos. Las tarjetas se agregan en Tarjetas y los
              préstamos en Préstamos: sus pagos aparecen acá.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader>
                <CardDescription>Por pagar en {monthLabel(year, month).toLowerCase()}</CardDescription>
                <CardTitle className="font-sans text-2xl not-italic font-semibold tabular-nums">
                  {formatMixed(pendingTotal.pen + pendingPrepaymentsTotal, pendingTotal.usd)}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {countLabel(pendingInMonth.length + pendingPrepayments.length, "pago pendiente", "pagos pendientes")}
                </p>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Vencidos</CardDescription>
                <CardTitle
                  className={cn(
                    "font-sans text-2xl not-italic font-semibold tabular-nums",
                    overdue.length > 0 && "text-destructive"
                  )}
                >
                  {formatMixed(total(overdue).pen, total(overdue).usd)}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {overdue.length === 0 ? "Estás al día" : `${overdue.length} sin pagar`}
                </p>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Próximos 7 días</CardDescription>
                <CardTitle className="font-sans text-2xl not-italic font-semibold tabular-nums text-expense">
                  {formatMixed(total(upcoming).pen, total(upcoming).usd)}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {countLabel(upcoming.length, "pago por vencer", "pagos por vencer")}
                </p>
              </CardHeader>
            </Card>
          </div>

          <CalendarMonthGrid
            year={year}
            month={month}
            entries={entries}
            prepayments={prepayments}
            accounts={accounts}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="pb-0">
              <CardHeader>
                <CardTitle>Vencidos y próximos</CardTitle>
                <CardDescription>Lo que hay que pagar ya, sin importar el mes que estés viendo.</CardDescription>
              </CardHeader>
              <CardContent className="px-0">
                {attention.length === 0 ? (
                  <p className="border-t px-4 py-4 text-sm text-muted-foreground">
                    No hay pagos vencidos ni por vencer esta semana.
                  </p>
                ) : (
                  <ul className="[&>li]:border-t">
                    {attention.map((entry) => (
                      <OccurrenceRow
                        key={entry.key}
                        entry={entry}
                        accounts={accounts}
                        detail={dueLabel(entry)}
                      />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <ScheduledPaymentsList payments={payments} accounts={accounts} categories={categories} />
          </div>
        </>
      )}

      <ScheduleSuggestions suggestions={suggestions} accounts={accounts} categories={categories} />
    </div>
  );
}
