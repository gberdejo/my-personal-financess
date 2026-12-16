"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { Check, Copy, CreditCard, Flag, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FlagMenu } from "@/components/finance/flags/flag-menu";
import { FlagPicker } from "@/components/finance/flags/flag-picker";
import type { FlagOption } from "@/features/flags/queries";
import { CategoryCombobox } from "@/components/finance/categories/category-combobox";
import { ReasonCombobox } from "@/components/finance/categories/reason-combobox";
import { ReceiptsDialog } from "@/components/finance/shared/receipts-dialog";
import { useCreateCategory } from "@/components/finance/categories/use-create-category";
import { applyMovements, linkMovement, setMovementsDiscarded } from "@/features/imports/actions";
import type { ReasonSuggestion } from "@/features/categories/queries";
import type { ImportedMovementRow } from "@/features/imports/queries";
import type { TransactionKind } from "@/generated/prisma/client";
import { toUTCDateInputValue } from "@/lib/date";
import { formatCurrency, formatDate, formatLimaTime } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { normalizeReason } from "@/lib/reason";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };
// `saveReason`: el motivo se escribió nuevo; al aplicar se guarda como sugerencia de la categoría.
// `accountId` vacío = la cuenta elegida arriba ("Se aplican en"). `flagIds`: marcas opcionales.
type Draft = { categoryId: string; reason: string; saveReason: boolean; accountId: string; flagIds: string[] };

// "lun. 14 dic.": encabezado de cada día (fechas guardadas como medianoche UTC).
const dayFormatter = new Intl.DateTimeFormat("es-PE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

// Cambiar de categoría deja el motivo vacío: el anterior era de otra categoría.
// Si la categoría se encontró por un motivo, se usa ese.
function withCategory(draft: Draft, categoryId: string, reason?: string): Draft {
  if (reason) return { ...draft, categoryId, reason, saveReason: false };
  if (draft.categoryId && draft.categoryId !== categoryId) {
    return { ...draft, categoryId, reason: "", saveReason: false };
  }
  return { ...draft, categoryId };
}

const signed = (m: ImportedMovementRow) => (m.kind === "INCOME" ? m.amount : -m.amount);

function NetAmount({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("font-medium tabular-nums", value < 0 ? "text-expense" : "text-income", className)}>
      {value < 0 ? "−" : "+"}
      {formatCurrency(Math.abs(value))}
    </span>
  );
}

// Movimientos pendientes de una importación, presentados como un estado de cuenta para
// conciliar: agrupados por día, cada fila con lo que dice el movimiento arriba y la decisión
// (categoría, motivo, cuenta) abajo. La cuenta se elige una vez para todos.
export function ImportedMovementsTable({
  importId,
  movements,
  accounts,
  defaultAccountId,
  incomeCategories,
  expenseCategories,
  frequentCategoryIds,
  reasonSuggestions,
  flags,
}: {
  importId: string;
  movements: ImportedMovementRow[];
  accounts: Option[];
  defaultAccountId: string | null;
  incomeCategories: Option[];
  expenseCategories: Option[];
  frequentCategoryIds: string[];
  reasonSuggestions: Record<string, ReasonSuggestion[]>;
  // Marcas del usuario (predefinidas y propias) para ponerlas al aplicar.
  flags: FlagOption[];
}) {
  const [categories, setCategories] = useState({ INCOME: incomeCategories, EXPENSE: expenseCategories });
  // Cuenta de todos los movimientos que no la cambiaron en su fila.
  const [accountId, setAccountId] = useState(defaultAccountId ?? "");
  // Lo editado en cada fila; las que no se tocaron usan la sugerencia.
  const [edited, setEdited] = useState<Record<string, Draft>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Movimiento al que se le asigna la categoría que se cree desde el buscador (o "bulk").
  const [creatingFor, setCreatingFor] = useState<string | null>(null);
  const [state, formAction, applying] = useActionState(applyMovements.bind(null, importId), null);
  const [discarding, startDiscard] = useTransition();

  const {
    create: createCategory,
    pending: categoryPending,
    error: categoryError,
  } = useCreateCategory((created) => {
    setCategories((prev) => ({ ...prev, [created.kind]: [...prev[created.kind], created] }));
    if (creatingFor === "bulk") assignToSelected(created.id);
    else if (creatingFor) setCategory(creatingFor, created.id);
    // Las demás filas cuyo archivo traía esa misma categoría (que no existía) también la usan.
    const key = normalizeReason(created.name);
    for (const m of movements) {
      if (m.kind === created.kind && m.missingCategory && normalizeReason(m.missingCategory) === key) {
        setCategory(m.id, created.id);
      }
    }
  });

  const suggested = useMemo(
    () =>
      Object.fromEntries(
        movements.map((m): [string, Draft] => [
          m.id,
          {
            categoryId: m.suggestion.categoryId ?? "",
            reason: m.suggestion.reason,
            saveReason: false,
            accountId: "",
            flagIds: [],
          },
        ])
      ),
    [movements]
  );
  const drafts: Record<string, Draft> = { ...suggested, ...edited };

  // Días del más nuevo al más viejo (los movimientos ya vienen ordenados por instante).
  const days = useMemo(() => {
    const byDay = new Map<string, ImportedMovementRow[]>();
    for (const m of movements) {
      const key = toUTCDateInputValue(m.date);
      byDay.set(key, [...(byDay.get(key) ?? []), m]);
    }
    return [...byDay.entries()].map(([key, items]) => ({ key, date: items[0].date, items }));
  }, [movements]);

  // Qué le falta a un movimiento para aplicarse (null si está listo).
  const missingOf = (m: ImportedMovementRow): "category" | "account" | null => {
    const draft = drafts[m.id];
    if (!draft?.categoryId) return "category";
    if (!m.charge && !(draft.accountId || accountId)) return "account";
    return null;
  };

  // Solo los que siguen pendientes (al aplicar, la página se recarga sin ellos).
  const chosen = movements.filter((m) => selected.has(m.id));
  const chosenKinds = new Set(chosen.map((m) => m.kind));
  const bulkKind: TransactionKind | null = chosenKinds.size === 1 ? chosen[0].kind : null;
  const missingCategory = chosen.filter((m) => missingOf(m) === "category").length;
  const missingAccount = chosen.filter((m) => missingOf(m) === "account").length;
  const ready = chosen.length - missingCategory - missingAccount;
  const total = chosen.reduce((sum, m) => sum + signed(m), 0);
  const items = chosen.map((m) => {
    const draft = drafts[m.id];
    return { id: m.id, ...draft, accountId: m.charge ? "" : draft.accountId || accountId };
  });

  function update(id: string, patch: Partial<Draft>) {
    setEdited((prev) => ({ ...prev, [id]: { ...(prev[id] ?? suggested[id]), ...patch } }));
  }

  function setCategory(id: string, categoryId: string, reason?: string) {
    setEdited((prev) => ({ ...prev, [id]: withCategory(prev[id] ?? suggested[id], categoryId, reason) }));
  }

  function assignToSelected(categoryId: string, reason?: string) {
    setEdited((prev) => {
      const next = { ...prev };
      for (const m of chosen) {
        next[m.id] = withCategory(next[m.id] ?? suggested[m.id], categoryId, reason);
      }
      return next;
    });
  }

  // Marca de los elegidos: si todos la tienen se quita a todos; si no, se pone a todos.
  function flagStateOfChosen(flagId: string): boolean | "some" {
    const count = chosen.filter((m) => drafts[m.id].flagIds.includes(flagId)).length;
    return count === 0 ? false : count === chosen.length ? true : "some";
  }

  function toggleFlagOnChosen(flagId: string, forceOn = false) {
    const on = forceOn || flagStateOfChosen(flagId) !== true;
    setEdited((prev) => {
      const next = { ...prev };
      for (const m of chosen) {
        const draft = next[m.id] ?? suggested[m.id];
        const without = draft.flagIds.filter((id) => id !== flagId);
        next[m.id] = { ...draft, flagIds: on ? [...without, flagId] : without };
      }
      return next;
    });
  }

  function toggle(ids: string[], value: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (value) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  const allSelected = movements.length > 0 && chosen.length === movements.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 flex flex-col gap-2 rounded-xl border bg-background p-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label className="flex items-center gap-2 px-1 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={allSelected}
              onChange={(e) => setSelected(e.target.checked ? new Set(movements.map((m) => m.id)) : new Set())}
            />
            {chosen.length > 0 ? `${chosen.length} elegidos` : "Elegir todos"}
          </label>
          {chosen.length > 0 && (
            <span className="flex items-center gap-2 text-sm">
              <NetAmount value={total} />
              <span className="text-xs text-muted-foreground tabular-nums">
                {ready} {ready === 1 ? "listo" : "listos"}
                {missingCategory > 0 && (
                  <span className="text-amber-700 dark:text-amber-400"> · {missingCategory} sin categoría</span>
                )}
                {missingAccount > 0 && (
                  <span className="text-amber-700 dark:text-amber-400"> · {missingAccount} sin cuenta</span>
                )}
              </span>
            </span>
          )}

          <div className="flex items-center gap-2 sm:ml-auto">
            <span className="text-xs text-muted-foreground">Se aplican en</span>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger aria-label="Cuenta de los movimientos" className="w-44">
                <SelectValue placeholder="Elegí la cuenta" />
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
        </div>

        {chosen.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-2">
            {bulkKind ? (
              <div className="w-full sm:w-56">
                <CategoryCombobox
                  id="bulk-category"
                  categories={categories[bulkKind]}
                  value=""
                  frequentIds={frequentCategoryIds}
                  reasonSuggestions={reasonSuggestions}
                  creating={categoryPending && creatingFor === "bulk"}
                  onSelect={(categoryId, reason) => assignToSelected(categoryId, reason)}
                  onCreate={(name) => {
                    setCreatingFor("bulk");
                    createCategory(name, bulkKind);
                  }}
                />
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                Para poner una categoría a todos, elegí solo gastos o solo ingresos.
              </span>
            )}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline">
                  <Flag />
                  Marcar
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-64 p-1.5">
                <FlagMenu
                  options={flags}
                  isOn={flagStateOfChosen}
                  onToggle={(id) => toggleFlagOnChosen(id)}
                  onCreated={(flag) => toggleFlagOnChosen(flag.id, true)}
                />
              </PopoverContent>
            </Popover>
            <div className="ml-auto flex items-center gap-2">
              <Button
                variant="outline"
                disabled={discarding}
                onClick={() =>
                  startDiscard(async () => {
                    await setMovementsDiscarded(
                      importId,
                      chosen.map((m) => m.id),
                      true
                    );
                    setSelected(new Set());
                  })
                }
              >
                Descartar
              </Button>
              <form action={formAction}>
                <input type="hidden" name="items" value={JSON.stringify(items)} />
                <Button type="submit" disabled={ready !== chosen.length || applying}>
                  {applying ? "Aplicando…" : `Aplicar (${chosen.length})`}
                </Button>
              </form>
            </div>
          </div>
        )}

        {(state?.error || categoryError) && (
          <p className="px-1 text-xs text-destructive">{state?.error ?? categoryError}</p>
        )}
      </div>

      {days.map((day) => {
        const ids = day.items.map((m) => m.id);
        const daySelected = ids.every((id) => selected.has(id));
        return (
          <section key={day.key} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 px-3">
              <label className="flex items-center gap-2 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                <input
                  type="checkbox"
                  aria-label={`Elegir los movimientos del ${dayFormatter.format(day.date)}`}
                  className="size-4 accent-primary"
                  checked={daySelected}
                  onChange={(e) => toggle(ids, e.target.checked)}
                />
                {dayFormatter.format(day.date)}
                <span className="font-normal normal-case tracking-normal">
                  · {day.items.length} {day.items.length === 1 ? "movimiento" : "movimientos"}
                </span>
              </label>
              <NetAmount value={day.items.reduce((sum, m) => sum + signed(m), 0)} className="text-xs" />
            </div>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {day.items.map((m) => (
                <MovementRow
                  key={m.id}
                  movement={m}
                  draft={drafts[m.id]}
                  missing={missingOf(m)}
                  defaultAccountId={accountId}
                  selected={selected.has(m.id)}
                  categories={categories[m.kind]}
                  accounts={accounts}
                  flags={flags}
                  frequentCategoryIds={frequentCategoryIds}
                  reasonSuggestions={reasonSuggestions}
                  creatingCategory={categoryPending && creatingFor === m.id}
                  onToggle={(value) => toggle([m.id], value)}
                  onChange={(patch) => update(m.id, patch)}
                  onCategoryChange={(categoryId, reason) => setCategory(m.id, categoryId, reason)}
                  onCreateCategory={(name) => {
                    setCreatingFor(m.id);
                    createCategory(name, m.kind);
                  }}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// Lista para aplicar (borde primario con check) o le falta algo (punteado ámbar).
function ReadyMark({ missing }: { missing: "category" | "account" | null }) {
  return missing ? (
    <span
      title={missing === "category" ? "Falta la categoría" : "Falta la cuenta"}
      className="mt-0.5 size-4 shrink-0 rounded-full border-[1.5px] border-dashed border-amber-500"
    >
      <span className="sr-only">{missing === "category" ? "Falta la categoría" : "Falta la cuenta"}</span>
    </span>
  ) : (
    <span
      title="Lista para aplicar"
      className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px] border-primary text-primary"
    >
      <Check className="size-2.5" strokeWidth={3} />
      <span className="sr-only">Lista para aplicar</span>
    </span>
  );
}

function MovementRow({
  movement,
  draft,
  missing,
  defaultAccountId,
  selected,
  categories,
  accounts,
  flags,
  frequentCategoryIds,
  reasonSuggestions,
  creatingCategory,
  onToggle,
  onChange,
  onCategoryChange,
  onCreateCategory,
}: {
  movement: ImportedMovementRow;
  draft: Draft;
  missing: "category" | "account" | null;
  // La cuenta elegida arriba: la fila la usa si no eligió otra.
  defaultAccountId: string;
  selected: boolean;
  categories: Option[];
  accounts: Option[];
  flags: FlagOption[];
  frequentCategoryIds: string[];
  reasonSuggestions: Record<string, ReasonSuggestion[]>;
  creatingCategory: boolean;
  onToggle: (value: boolean) => void;
  onChange: (patch: Partial<Draft>) => void;
  onCategoryChange: (categoryId: string, reason?: string) => void;
  onCreateCategory: (name: string) => void;
}) {
  const [linking, startLink] = useTransition();
  const income = movement.kind === "INCOME";
  const rowAccount = draft.accountId || defaultAccountId;
  const ownAccount = draft.accountId !== "" && draft.accountId !== defaultAccountId;
  // De dónde sale la categoría propuesta, mientras no se haya cambiado.
  const { suggestion } = movement;
  const sourceHint =
    suggestion.categoryId && draft.categoryId === suggestion.categoryId
      ? suggestion.source === "FILE"
        ? "Del archivo"
        : suggestion.source === "HISTORY"
          ? `Como la última vez con ${movement.counterparty ?? "esta persona"}`
          : suggestion.source === "MESSAGE"
            ? "Por el mensaje"
            : null
      : null;

  return (
    <li className={cn("flex gap-3 px-3 py-3 sm:px-4", selected && "bg-primary/5")}>
      <input
        type="checkbox"
        aria-label="Elegir"
        className="mt-0.5 size-4 shrink-0 accent-primary"
        checked={selected}
        onChange={(e) => onToggle(e.target.checked)}
      />
      <ReadyMark missing={missing} />

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {/* Lo que dice el movimiento, completo. */}
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-sm font-medium break-words">
            {income ? "De " : "A "}
            {movement.counterparty ?? "—"}
            <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">
              {formatLimaTime(movement.occurredAt)}
            </span>
          </p>
          <span
            className={cn(
              "shrink-0 text-sm font-semibold tabular-nums",
              income ? "text-income" : "text-expense"
            )}
          >
            {income ? "+" : "−"}
            {formatCurrency(movement.amount)}
          </span>
        </div>
        {movement.message && (
          <p className="text-sm whitespace-pre-line break-words text-muted-foreground">{movement.message}</p>
        )}
        {(movement.paymentMethod || movement.receiptUrls.length > 0 || movement.alsoImportedAt) && (
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {movement.paymentMethod && (
              <span>
                {PAYMENT_METHOD_LABELS[movement.paymentMethod]}
                {movement.cardName && ` · ${movement.cardName}`}
              </span>
            )}
            {movement.alsoImportedAt && (
              <span className="flex items-center gap-1">
                <Copy className="size-3" />
                Ya importado el {formatDate(movement.alsoImportedAt)}
              </span>
            )}
            <ReceiptsDialog urls={movement.receiptUrls} title={movement.counterparty ?? undefined} />
          </div>
        )}
        {movement.missingCategory && !draft.categoryId && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            La categoría “{movement.missingCategory}” del archivo no existe.{" "}
            <button
              type="button"
              className="font-medium underline-offset-2 hover:underline"
              disabled={creatingCategory}
              onClick={() => onCreateCategory(movement.missingCategory!)}
            >
              Crearla
            </button>
          </p>
        )}

        {/* La decisión: categoría, motivo y cuenta. */}
        <div className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <div className="col-span-2 sm:w-56">
            <CategoryCombobox
              id={`category-${movement.id}`}
              categories={categories}
              value={draft.categoryId}
              frequentIds={frequentCategoryIds}
              reasonSuggestions={reasonSuggestions}
              creating={creatingCategory}
              onSelect={(categoryId, reason) => onCategoryChange(categoryId, reason)}
              onCreate={onCreateCategory}
            />
          </div>
          <div className="min-w-0 sm:w-48">
            <ReasonCombobox
              id={`reason-${movement.id}`}
              suggestions={reasonSuggestions[draft.categoryId] ?? []}
              value={draft.reason}
              onChange={(reason, isNew) => onChange({ reason, saveReason: isNew })}
            />
          </div>
          {movement.charge ? (
            <span className="flex min-w-0 items-center gap-1.5 px-1 text-xs text-muted-foreground sm:w-44">
              <CreditCard className="size-3.5 shrink-0" />
              <span className="truncate">{movement.charge.cardName ?? "Tarjeta de crédito"}</span>
            </span>
          ) : (
            <div className="min-w-0 sm:w-44">
              <Select
                value={rowAccount}
                // Elegir la misma cuenta de arriba vuelve a seguirla.
                onValueChange={(value) => onChange({ accountId: value === defaultAccountId ? "" : value })}
              >
                <SelectTrigger
                  aria-label="Cuenta"
                  className={cn(
                    "w-full",
                    ownAccount ? "font-medium text-foreground" : "text-muted-foreground",
                    missing === "account" && "border-dashed border-amber-500"
                  )}
                >
                  <SelectValue placeholder="Cuenta" />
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
          )}
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <FlagPicker options={flags} value={draft.flagIds} onChange={(flagIds) => onChange({ flagIds })} />
          </div>
          {sourceHint && <span className="col-span-2 px-1 text-xs text-muted-foreground">{sourceHint}</span>}
        </div>

        {movement.duplicates.length > 0 && (
          <div className="mt-2 flex flex-col gap-1 rounded-md bg-amber-500/10 px-2.5 py-2 text-xs">
            <p className="font-medium text-amber-700 dark:text-amber-400">
              Posible duplicado: ya hay {movement.duplicates.length === 1 ? "una transacción" : "transacciones"} con el
              mismo monto
            </p>
            {movement.duplicates.map((duplicate) => (
              <div key={duplicate.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {formatDate(duplicate.date)} · {duplicate.categoryName}
                  {duplicate.reason ? ` · ${duplicate.reason}` : ""} · {duplicate.accountName ?? "consumo con tarjeta"}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={linking}
                  onClick={() => startLink(() => linkMovement(movement.id, duplicate.id))}
                >
                  <Link2 />
                  Es esta: vincular
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}
