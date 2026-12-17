# SPEC — Finanzas personales

Especificación funcional y técnica de la aplicación tal como está hoy (diciembre 2026). Describe qué hace cada módulo, sus reglas de negocio, el modelo de datos y dónde vive cada cosa en el código. Las reglas de trabajo del repo (no correr tests ni el servidor, idioma, comandos) están en `CLAUDE.md`; el sistema de diseño, en `.interface-design/system.md`.

---

## 1. Visión general

Aplicación web para llevar las finanzas personales en soles (PEN), pensada para Perú (zona horaria de Lima, Yape/Plin, TEA de préstamos, tipo de cambio del BCRP). Mide **flujo de caja**: qué entra y qué sale de las cuentas de ahorro, y qué hay que pagar y cuándo. No lleva saldos de deuda como contabilidad: los pagos se planifican y se registran como gastos.

Debe servir para cualquier usuario y cualquier banco: los documentos de un banco en particular son solo ejemplos de entrada, nunca reglas codificadas.

Módulos (`src/lib/nav.ts`; menú lateral en escritorio y barra inferior en el celular, ver §12):

| Menú | Ruta | Para qué |
|---|---|---|
| Resumen | `/dashboard` | Lo que entró y salió de las cuentas y los consumos con tarjeta de un periodo; análisis de gastos |
| Transacciones | `/dashboard/transacciones` | Registro y listado de ingresos, gastos y pagos de tarjeta |
| Importaciones | `/dashboard/importaciones` | Cargar movimientos desde Yape o una plantilla CSV/Excel |
| Calendario | `/dashboard/calendario` | Pagos programados, vencimientos y feed para el celular |
| Tarjetas | `/dashboard/tarjetas` | Tarjetas de crédito, consumos por ciclo, estados de cuenta y pagos |
| Préstamos | `/dashboard/prestamos` | Préstamos con cronograma de cuotas y prepagos |
| Presupuestos | `/dashboard/presupuestos` | Gastos planificados para un evento que se aplican como gastos reales |
| Categorías | `/dashboard/categorias` | Categorías de ingreso/gasto, sus motivos sugeridos y las marcas de transacciones |
| Cuentas | `/dashboard/cuentas` | Cuentas de ahorro y sus saldos |

---

## 2. Stack y estructura

- **Framework**: Next.js 16.3 (App Router, carpeta `src/`), React 19.2, TypeScript 5.
- **Datos**: Prisma 7.10 con `@prisma/adapter-pg` sobre Postgres (Neon). Cliente generado en `src/generated/prisma` (ignorado por git); se importa desde `@/generated/prisma/client`.
- **Auth**: Clerk (`@clerk/nextjs` 7). No hay tabla de usuarios: `userId` es el id de Clerk.
- **UI**: shadcn/ui (estilo `radix-nova`, componentes en `src/components/ui/`), Tailwind 4, `lucide-react`, `sonner` (toasts), `next-themes`, Recharts 3.8 (gráficos).
- **Archivos**: SheetJS (`xlsx` 0.20.3 desde el CDN de SheetJS), solo en el servidor.
- **Gestor de paquetes**: pnpm 11. Node según `.nvmrc`. Sin framework de tests.

```
prisma/                 schema.prisma, seed.ts, migrations/
public/plantillas/      movimientos.csv, cronograma-prestamo.csv
src/proxy.ts            middleware de Clerk (antes middleware.ts)
src/app/                rutas (landing, sign-in/up, dashboard/**, api/calendario/[token])
src/features/<feature>/ queries.ts (lecturas) y actions.ts (Server Actions) por módulo
src/components/finance/ componentes cliente del dominio, en subcarpetas como features/
                        (transactions, dashboard, accounts, categories, budgets, schedule,
                        cards, loans, imports) y shared/ para los de uso común
src/components/layout/  sidebar y shell de auth
src/lib/                reglas puras (fechas, calendario, préstamos, iCal, importadores…)
```

### Variables de entorno (`.env.local`, ver `.env.example`)

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Connection string de Neon |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Claves de Clerk |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `SIGN_UP_URL` | `/sign-in`, `/sign-up` |
| `NEXT_PUBLIC_CLERK_*_FALLBACK_REDIRECT_URL` | `/dashboard` |

### Comandos

`pnpm dev | build | start | lint`, `pnpm db:migrate` (migrate dev), `db:deploy`, `db:push`, `db:seed`, `db:studio`. `pnpm install` ejecuta `prisma generate`.

---

## 3. Arquitectura transversal

### 3.1 Autenticación y aislamiento por usuario
- `src/proxy.ts` protege `/dashboard(.*)` con `clerkMiddleware` + `auth.protect()`. El matcher excluye archivos estáticos (incluidos `.csv`, `.xlsx`, `.docx`, etc.).
- Toda query y acción llama `requireUserId()` (`src/lib/auth.ts`) y filtra por `userId`. Las escrituras verifican propiedad con `findFirst({ where: { id, userId } })`.
- Excepción: la ruta pública del feed de calendario (`/api/calendario/[token]`), que se autentica con el token secreto.

### 3.2 Capa de datos por feature
- `queries.ts`: lecturas para Server Components; convierten `Decimal` a `number`.
- `actions.ts`: Server Actions (`"use server"`) con firma `(prevState, formData) => Promise<{ error?: string } | null>` para `useActionState`. Validan a mano, escriben con Prisma (en `prisma.$transaction` cuando hay varias tablas) y llaman `revalidatePath` en todas las páginas afectadas.
- Las páginas leen `searchParams` y pasan datos a componentes cliente de `src/components/finance/<feature>/` (los compartidos, como `amount-input` o `responsive-form-dialog`, en `shared/`).
- El layout del dashboard carga tarjetas de crédito, el último tipo de cambio pagado y el del BCRP en `CreditCardsProvider` (contexto para los formularios de gasto).

### 3.3 Fechas
- `Transaction.date`, `Budget.date`, vencimientos y fechas de cuotas son **días calendario guardados como medianoche UTC**.
- Helpers: `src/lib/date.ts` (`parseDateOnly`, `monthRange`, `dayRange`, `weekRange`, `shiftDay/Month/Week`, `toUTCDateInputValue`, `todayInLima`, `daysUntil`) y `src/lib/format.ts` (formatters con `timeZone: "UTC"`).
- `createdAt` y `ImportedMovement.occurredAt` son instantes reales y se muestran en hora de Lima (`formatLimaTime`, `formatTransactionDateTime`).
- Periodos predefinidos (`src/lib/period.ts`): Hoy, Ayer, Esta semana, Semana pasada, Este mes, Mes pasado, Últimos 7 días, Últimos 30 días y Rango personalizado. En el servidor se calcula “ahora” con `periodNowInLima()`.

### 3.4 Moneda
- Todo se guarda y se muestra en soles (`formatCurrency`, PEN). Solo las tarjetas de crédito admiten consumos y pagos en dólares (ver §6.4).
- `Transaction.amount` siempre está en soles; en USD además se guarda `foreignAmount` (US$) y `exchangeRate`.

### 3.5 Revalidación
Cada acción revalida las páginas que muestran lo que tocó. Por ejemplo, las acciones de transacciones también revalidan Presupuestos, Calendario, Tarjetas, Préstamos e Importaciones; crear/editar/borrar una tarjeta revalida `/dashboard` como layout.

---

## 4. Modelo de datos (`prisma/schema.prisma`)

### Enums
| Enum | Valores |
|---|---|
| `TransactionKind` | `INCOME`, `EXPENSE`, `CARD_PAYMENT` (pago de tarjeta: resta del saldo pero no es gasto) |
| `Currency` | `PEN`, `USD` |
| `PaymentMethod` | `CREDIT_CARD`, `DEBIT_CARD`, `YAPE`, `PLIN`, `CASH`, `TRANSFER` |
| `ScheduledPaymentType` | `BILL` (servicio/gasto), `CREDIT_CARD`, `LOAN` |
| `ScheduleFrequency` | `ONCE`, `WEEKLY`, `MONTHLY`, `QUARTERLY`, `YEARLY` |
| `OccurrenceStatus` | `PAID`, `SKIPPED`, `PARTIAL` (solo tarjeta: una de las dos monedas resuelta) |
| `BudgetTemplate` | `PARTY`, `EVENT`, `CONSTRUCTION`, `TRIP`, `SHOPPING`, `BLANK` |
| `FlagColor` | `RED`, `ORANGE`, `AMBER`, `GREEN`, `TEAL`, `BLUE`, `VIOLET`, `PINK` (paleta fija de las marcas) |

### Modelos
| Modelo | Qué es | Campos clave / relaciones |
|---|---|---|
| `Account` | Cuenta de ahorro | `name`, `initialBalance`. Borrarla borra sus transacciones (cascade) |
| `Category` | Categoría de ingreso o gasto | `userId` null = predefinida; `kind`; `icon`; único `(userId, name, kind)` |
| `CategoryReason` | Motivo sugerido de una categoría | `userId` null = predefinido; único `(userId, categoryId, name)` |
| `Transaction` | Movimiento real | `accountId?` (null solo en consumos con tarjeta), `categoryId`, `kind`, `amount` (S/), `currency`, `foreignAmount?`, `exchangeRate?`, `reason?`, `description?`, `date`, `paymentMethod?`, `cardId?`, `receiptUrls[]` |
| `Flag` | Marca de transacciones | `userId` null = predefinida; `name`, `color` (`FlagColor`); único `(userId, name)` |
| `TransactionFlag` | Marca puesta en una transacción | PK `(transactionId, flagId)`; cascade con la transacción y con la marca |
| `HiddenFlag` | Marca predefinida que el usuario ocultó | PK `(userId, flagId)` |
| `Budget` | Presupuesto de un evento | `title`, `description?`, `date?`, `template`, `accountId?` (cuenta propuesta) |
| `BudgetItem` | Línea planificada | `description`, `quantity?`, `unitPrice?`, `amount`, `transactionId?` (único, `SetNull`) |
| `ScheduledPayment` | Regla de pago programado / tarjeta / préstamo | `type`, `name`, `categoryId?`, `accountId?`, `paymentMethod?`, `amount?`, `frequency`, `startDate`, `endDate?`, `closingDay?`, `dueDay?`, `active` |
| `ScheduledOccurrence` | Vencimiento ya resuelto | `dueDate`, `status`, `amount?`, `transactionId?` (cascade), `usdTransactionId?`, `estimatedAtPayment?`, `estimatedUsdAtPayment?`, `amountUsd?`, `exchangeRate?`, `penSettled`, `usdSettled`, `penAmount?`; único `(scheduledPaymentId, dueDate)` |
| `CardStatement` | Deuda del estado de cuenta de un vencimiento | `dueDate`, `amount?` (S/), `amountUsd?`; cada moneda en null usa su estimado |
| `CardBillingPeriod` | Mes del cronograma de facturación del banco | `month` (día 1), `closingDate`, `dueDate` |
| `Loan` | Parámetros de un préstamo (1:1 con `ScheduledPayment` LOAN) | `lender?`, `principal`, `tea`, `disbursementDate`, `dayBasis` (360), `lifeInsuranceRate`, `otherCharges`, `fixedInstallment?`, `dateShift` (`NONE`/`SUNDAY`/`WEEKEND`), `installments`, `baseInstallment?` |
| `LoanInstallment` | Cuota del cronograma | `number`, `dueDate`, `principal`, `interest`, `lifeInsurance`, `otherCharges`, `total`, `balance` |
| `LoanPrepayment` | Prepago a capital | `date`, `amount`, `mode` (`TERM`/`INSTALLMENT`), `note?`, `transactionId?` (`SetNull`) |
| `TransactionImport` | Archivo importado | `source`, `fileName`, `accountId?`, `periodStart/End?`, `skippedCount`, `paymentMethod?`, `cardId?` |
| `ImportedMovement` | Fila del archivo | `row`, `occurredAt`, `date`, `kind`, `amount`, `counterparty?`, `message?`, `rawType`, `categoryName?`, `reason?`, `paymentMethod?`, `cardName?`, `receiptUrls[]`, `fingerprint`, `discarded`, `transactionId?`, `createdTransaction` |
| `CalendarFeed` | Link secreto del calendario | `userId` (único), `token` (único) |
| `MarketRate` | Última cotización de una serie del BCRP (global) | `series` (PK), `rate`, `date`, `checkedOn`, `lastAttemptAt?` |

### Datos predefinidos (`prisma/seed.ts`)
Categorías globales (`userId = null`) con ícono y motivos:
- **Ingreso**: Sueldo, Freelance, Inversiones, Otros ingresos.
- **Gasto**: Alimentación, Supermercado, Transporte, Combustible, Auto y repuestos, Entretenimiento, Salud, Servicios, Vivienda, Educación, Ropa, Otros gastos.
- **Marcas** globales (`Flag` con `userId = null`, ids fijos `flag_…`; las crea la migración `transaction_flags` y el seed): Importante (rojo), Revisar (ámbar), Deuda (naranja), Préstamo (violeta), Me deben (verde), Por cobrar (turquesa), Reembolsable (azul), Compartido (rosa).
- La categoría del sistema “Pago de tarjeta” (`CARD_PAYMENT`, global) no viene del seed: la crea `cardPaymentCategoryId` al primer pago de tarjeta.

### Migraciones
26 migraciones en `prisma/migrations/`, desde `init` (agosto 2026) hasta `market_rate` (noviembre 2026). Cuando Prisma generaría DROP + CREATE o hay que mover datos, la migración se escribe a mano en SQL.

---

## 5. Cuentas, categorías y transacciones

### 5.1 Cuentas (`features/accounts`, `/dashboard/cuentas`)
- Toda cuenta es una **cuenta de ahorro** (no hay tipos). Tarjeta, Yape, efectivo, etc. son métodos de pago, no cuentas.
- Crear: nombre y saldo inicial. Borrar: elimina la cuenta y sus transacciones.
- **Saldo** (no se guarda, `getAccountsWithBalance`): `initialBalance + ingresos − (gastos + pagos de tarjeta)`. Los consumos con tarjeta no tienen cuenta y no restan hasta que se paga la tarjeta.

### 5.2 Categorías y motivos (`features/categories`, `/dashboard/categorias`)
- Lista combinada de predefinidas y propias (`OR: [{ userId: null }, { userId }]`), separadas por ingreso/gasto.
- Crear (también al vuelo desde el combobox del formulario, `use-create-category.ts`) y renombrar (solo propias).
- **Motivos** (`CategoryReason`): sugerencias del “para qué” por categoría; se agregan y borran desde `category-reasons-editor`. Al registrar un movimiento con un motivo nuevo se puede guardar como sugerencia (`saveCategoryReason`).
- `getFrequentCategoryIds` ordena primero las categorías más usadas; `getReasonSuggestions` combina motivos guardados y los más usados en transacciones.
- Los motivos se comparan con `normalizeReason` (`src/lib/reason.ts`: minúsculas, sin tildes ni espacios extra).

### 5.3 Transacciones (`features/transactions`, `/dashboard/transacciones`)
**Campos del formulario** (`transaction-form-dialog`, `edit-transaction-dialog`): tipo (ingreso/gasto), monto, fecha, categoría (combobox), motivo (combobox con sugerencias por categoría), método de pago (solo gastos, `PaymentMethodSelect`), cuenta o tarjeta, moneda (solo consumos con tarjeta), descripción libre y links de comprobantes (`more-details-fields`).

**Reglas**:
- `reason` es el “para qué” estructurado y agrupa gastos recurrentes; `description` es nota libre. Si la descripción repite el motivo no se muestra dos veces.
- Método de pago: solo en gastos; `null` en ingresos, pagos de tarjeta y gastos antiguos (filtro “Sin método”, valor `NONE`).
- Con método `CREDIT_CARD` el gasto es un **consumo**: `accountId = null` y `cardId` obligatorio (si hay una sola tarjeta activa, se usa esa). Ver §6.
- Un consumo que pasa a otro método pide cuenta (`readUpdatedSource`); un gasto antiguo con tarjeta y cuenta puede pasarse a consumo con el check `asCharge`.
- **Montos bloqueados** (`src/lib/transaction-lock.ts`): el gasto de un prepago de préstamo tiene el monto fijo (`amountLock = "PREPAYMENT"`); el formulario no lo deja editar y el servidor conserva el actual.
- Editar el monto de una transacción que pagó una cuota del calendario actualiza el `amount` de esa `ScheduledOccurrence`.
- Borrar una transacción: devuelve a pendiente la línea de presupuesto, la cuota del calendario (cascade), el prepago y los movimientos importados enlazados.
- **Duplicar** (botón aparte en cada fila, junto a las marcas; en el celular, en el menú ⋯ de la fila; no en pagos de tarjeta): abre el formulario de nuevo movimiento con una copia de todos sus valores —tipo, monto (en US$ si era un consumo en dólares, con el tipo de cambio estimado de nuevo), fecha, categoría, motivo, método de pago, cuenta o tarjeta, descripción, comprobantes y marcas—, que se pueden cambiar antes de guardar. La hora (`createdAt`) es la del momento en que se guarda. No se copian los vínculos (presupuesto, cuota, importación, prepago ni monto bloqueado). Nada se guarda hasta presionar Guardar.
- Los pagos de tarjeta en dólares se editan con `edit-usd-payment-dialog` (cambia el tipo de cambio y recalcula los consumos del ciclo).

**Listado y filtros** (`searchParams`): `tipo` (`ingresos`/`gastos`), `periodo` (+ `desde`/`hasta` si es personalizado; `month=YYYY-MM` por compatibilidad; por defecto este mes), `method`, `tarjeta` (con `method=CREDIT_CARD`), `account`, `marca` (id de una marca: solo las transacciones que la tienen). Los filtros se aplican en lote con un botón de búsqueda. Muestra totales del periodo, conteo, hora real (`createdAt`), chip de estado del consumo (pendiente/pagado), comprobantes, origen de importación y enlaces al ciclo de la tarjeta.

**En el celular** el listado no es una tabla sino una lista agrupada por día (`transactions-mobile-list`):
- Cada día tiene un encabezado con la fecha y su neto: ingresos − gastos del día. Los pagos de tarjeta no cuentan, igual que en la línea de totales.
- Cada fila muestra el motivo (o la descripción), la categoría y la hora, el método o la cuenta, las marcas, el estado del consumo y el monto. Si es en US$, los soles van debajo.
- Tocar la fila abre Editar. En un pago de tarjeta abre el editor del pago en dólares; si el pago es en soles, lleva al periodo pagado.
- El botón ⋯ de la fila reúne el resto, según corresponda:
  - Marcas: el mismo panel, desde abajo.
  - Duplicar.
  - Comprobantes.
  - Ver ciclo de la tarjeta (consumos) o Ver el periodo pagado (pagos de tarjeta).
  - Ir al presupuesto e Ir a la importación.
  - Eliminar, con confirmación.

### 5.3.1 Marcas (`features/flags`, `src/lib/flags.ts`)
- Etiquetas de color para encontrar y recordar transacciones (Importante, Me deben, Por cobrar…). Son solo etiquetas: no calculan saldos de deudas ni cambian montos.
- Una transacción puede tener **varias** marcas (de cualquier tipo, también los pagos de tarjeta). Cada marca tiene un nombre (1–30 caracteres, único por usuario sin importar mayúsculas ni tildes, contando las predefinidas) y un color de la paleta fija de 8 (`FlagColor`), que se ve igual en modo claro y oscuro.
- **Predefinidas** (`userId = null`): no se editan ni se borran, pero cada usuario puede ocultarlas (`HiddenFlag`); una marca oculta no se ofrece para marcar, pero sigue viéndose en las transacciones que ya la tienen.
- **Propias**: se crean al vuelo al marcar una transacción, al elegir marcas en una importación o en Categorías; se renombran, cambian de color y se borran en Categorías (borrar una la quita de todas sus transacciones).
- **En Transacciones**: cada fila tiene, aparte del lápiz de editar, un botón de bandera (en el celular, "Marcas" en el menú ⋯ de la fila, que abre el panel desde abajo) que abre un panel con las marcas para tildar (se guardan al tocar, sin botón Guardar) y "Nueva marca" (nombre + color, la crea y la pone). Las marcas puestas se ven como chips de color debajo del motivo. El filtro "Marca" de la barra muestra solo las transacciones con esa marca (con sus totales en la línea de resumen).
- **En Categorías** (`/dashboard/categorias`), la sección "Marcas" lista todas: las propias con editar y borrar, las predefinidas con ocultar o mostrar, y "Nueva marca".

### 5.4 Comprobantes (`src/lib/receipts.ts`)
- Solo se guardan **links** (máximo 10 por transacción), validados como URLs `https://`.
- De un link de Google Drive se extrae el ID para la miniatura (`drive.google.com/thumbnail?id=`) y el visor (`/file/d/<id>/preview` en iframe). Solo se ve si el archivo está compartido como “Cualquier persona con el enlace”.
- Se cargan al crear/editar una transacción o desde la columna `comprobantes` de la plantilla genérica. Se ven en `receipts-dialog` / `receipt-gallery`.

---

## 6. Tarjetas de crédito (`features/cards`, `/dashboard/tarjetas`)

### 6.1 Concepto
- Una tarjeta es un `ScheduledPayment` de tipo `CREDIT_CARD` (no hay otra tabla). Se crea, edita y borra solo en Tarjetas (`CardFormDialog`); el calendario muestra sus vencimientos y permite pagarlos.
- Datos: nombre, día de cierre (`closingDay`), día de pago (`dueDay`), cuenta y método propuestos para el pago, activa/inactiva.
- Una tarjeta con consumos no se puede borrar.

### 6.2 Ciclos de facturación (`src/lib/schedule.ts`)
- El **mes de facturación** es el mes del cierre. Cada ciclo va del cierre anterior (exclusivo) al cierre del mes; su vencimiento es la fecha de pago (`billingCycle`, `billingIndexOf`, `cardOccurrences`).
- Las fechas salen del **cronograma** (`CardBillingPeriod`, una fila por mes con cierre y pago exactos del banco) y, para los meses sin fila, de la regla `closingDay`/`dueDay`.
- Cronograma: `/dashboard/tarjetas/[id]/cronograma?year=` — se edita por año o se pega como texto (`parseBillingSchedule` en `src/lib/billing-schedule.ts`, con ayudas para día hábil anterior/siguiente). Al guardar, si cambia la fecha de pago de un mes con datos (pago, estado de cuenta) se mueven con `moveDueDate`, y `freezeRuleMonthsWithData` congela como filas los meses de la regla que ya tienen datos antes de cambiar los días.

### 6.3 Consumos, estimado y estado de cuenta
- Los consumos (`EXPENSE` + `CREDIT_CARD` + sin cuenta) no salen de ninguna cuenta. El **estimado** de un vencimiento es la suma de los consumos de su ciclo.
- La **deuda del estado de cuenta** (`CardStatement`) se corrige por moneda en el mismo modal de pago (`saveCardStatementPart`): cada moneda es independiente (null = se usa su estimado de consumos) y, si las dos quedan vacías, se borra la fila. El calendario usa `statementAmount ?? estimado` por moneda. No hay página aparte: la ruta vieja `/dashboard/tarjetas/[id]/[fecha]` redirige al detalle de la tarjeta en ese vencimiento (`?pago=`), para no romper los links del calendario del celular.
- El estado de cada consumo (pendiente/pagado) no se guarda: lo calcula `chargeStatuses` (`features/cards/charges.ts`) según si el vencimiento de su ciclo está pagado.
- “Pasar N gastos” en el detalle de la tarjeta (`linkCardTransactions`; solo aparece si hay gastos del ciclo para pasar): convierte gastos antiguos con tarjeta y cuenta (ya descontados) en consumos.
- Detalle `/dashboard/tarjetas/[id]?ciclo=YYYY-MM` (mes del cierre) o `?pago=YYYY-MM-DD` (vencimiento; con `&abrir=1` se abre su modal de pago, lo usa el calendario del celular): consumos del ciclo, desglose por moneda (`card-cycle-breakdown`: consumido y pagado en soles y en dólares, y total en soles) y el pago. La lista de tarjetas muestra los consumos de los últimos ciclos.

### 6.3.1 Pantallas de Tarjetas (lo que se ve primero)
El dato principal de una tarjeta es **lo que hay que pagar**, no lo consumido: el monto del vencimiento (deuda del estado de cuenta o, si no hay, el estimado de consumos), su fecha de pago con cuenta regresiva y su estado. Lo consumido en el ciclo es secundario.
- **Lista** (`/dashboard/tarjetas`): una tarjeta **tiene algo por pagar** si su vencimiento a pagar está vencido, pagado en parte o pendiente con el ciclo ya cerrado; si solo tiene el ciclo en curso (todavía abierto) o ya pagó, está **al día**. Arriba, una frase de resumen con el total vencido (si hay), lo que falta pagar de las tarjetas que tienen algo por pagar, en cuántas y cuándo es el próximo pago. Las que tienen algo por pagar van primero como tarjetas grandes (vencidas, luego por fecha de pago): toda la tarjeta abre el detalle (no hay botón "Ver detalle"); muestra el nombre (con el chip "Desactivada" solo si lo está), el bloque "Por pagar" con el botón **Pagar** al lado (abre el mismo modal de pago del calendario sin entrar al detalle), la **línea del ciclo** (inicio → cierre → pago, con hoy marcado) y, si hay ciclo en curso, "Llevás S/ X · cierra el …". Debajo, la sección **Al día** con una fila compacta por tarjeta (estado, nombre, lo consumido en el ciclo en curso y cuándo cierra y paga, o "Pagado" si pagó antes), con las desactivadas al final; cada fila abre el detalle.
- **Detalle** — dos zonas que no se mezclan:
  - **Encabezado**: "← Tarjetas", el nombre (con el chip "Desactivada" solo si lo está) y un menú "⋯" con Editar, Cronograma y Eliminar (Eliminar solo si la tarjeta no tiene consumos).
  - **Pagar ahora** (arriba, siempre): el vencimiento que toca pagar, el mismo de la lista —el más antiguo vencido, pendiente o pagado en parte (aunque ya pasó su fecha) y, si todo está pagado, el próximo—, con el bloque "Por pagar", la línea del ciclo y el botón Pagar. No cambia al revisar otros ciclos.
  - **Historial**: se elige un ciclo (por defecto, el que toca pagar) y se ve su resumen por moneda (consumido y pagado), sus consumos y, si corresponde, su propio pago ("Ver pago" si está pagado; "Pagar este ciclo" si también debe y no es el de arriba). El ciclo en curso es uno más, marcado "En curso". Cada ciclo se nombra por su pago ("Pago del 3 ene."; el abierto es "En curso") y el Historial solo lista ciclos con vencimiento en el calendario (no los anteriores a la tarjeta). En escritorio se eligen en la columna Historial: cada fila muestra su estado, un monto con lo que significa (lo que se debe, lo vencido, lo pagado, lo que falta o, en el ciclo en curso, lo consumido) y una línea de contexto (cuenta regresiva, pagado, lo consumido si hubo consumos, o cierre y pago del ciclo en curso); en el celular, con pestañas deslizables con la fecha de pago. No hay flechas ni avisos para ir y volver.
  - El estado de los consumos se muestra una vez para el ciclo; cada consumo lleva su propio estado solo si el ciclo está *Pagado en parte* (soles y dólares pueden diferir).
  - El resumen por moneda muestra solo las monedas con movimiento (consumos, deuda o pago); si una no tiene nada y el vencimiento todavía se puede pagar, debajo aparece "Agregar deuda en dólares" (o en soles), que abre el modal de pago.
  - En Consumos, "**+ Consumo**" (solo con la tarjeta activa) abre el formulario de gasto con el método tarjeta de crédito y esta tarjeta ya elegidos. "Pasar N gastos a la tarjeta" aparece solo si hay gastos del ciclo para pasar.
- **Celular**: los ciclos del Historial se eligen en una fila deslizable de pestañas (la del ciclo vencido, en rojo); los consumos se ven como lista, no como tabla, y tocar un consumo lo edita; una barra fija abajo muestra el monto, la cuenta regresiva y el botón Pagar mientras el vencimiento esté pendiente, vencido o pagado en parte, pero solo cuando la tarjeta "Pagar ahora" salió de la pantalla al bajar (así hay un solo botón Pagar visible a la vez); el modal de pago se abre como hoja desde abajo (también desde el Calendario).

### 6.4 Dólares y tipo de cambio
- Un consumo en USD guarda `foreignAmount` y un `amount` en soles **estimado** (`exchangeRate = null`) con el tipo de cambio de referencia: el del BCRP del día y, si no hay, el del último pago en dólares (`latestExchangeRate`). El usuario no lo ingresa.
- **BCRP** (`src/lib/exchange-rate.ts`): serie `PD04640PD` (TC Sistema bancario SBS, venta). Se consulta como mucho una vez al día por Lima, con timeout de 3 s y reintento tras 1 h si falla; el resultado se cachea en `MarketRate`. Nunca lanza: si no hay dato, la UI sigue funcionando. No envía datos del usuario.
- Al pagar la parte en dólares, `applyCycleRate` fija el tipo de cambio del pago en todos los consumos USD del ciclo y recalcula sus soles exactos.

### 6.5 Pago de un vencimiento (`features/cards/payments.ts`, `features/schedule/actions.ts`)
- Pagar crea **una** transacción `CARD_PAYMENT` en la cuenta elegida (categoría “Pago de tarjeta”), enlazada por `ScheduledOccurrence.transactionId`. `markOnly` marca sin crear transacción.
- **Modal de pago** (lo único que hace falta para pagar): una fila por moneda (Soles, Dólares) con lo que se debe. Antes de pagar, el monto de cada moneda pendiente se corrige con un lápiz (queda guardado como deuda del estado de cuenta). Mientras no se pague, esa deuda se deshace desde la misma fila: "Volver al estimado" (o "Quitar" si la moneda no tiene consumos, y vuelve a 0). Una moneda sin consumos muestra "Agregar deuda" para cargar un monto; recién con monto aparece Pagar. Si no se agrega nada, al pagar la otra moneda esta se cierra sola. Al pagar (o marcar) una moneda, el modal sigue abierto solo si la otra todavía debe; si no queda nada por pagar, se cierra. Si el vencimiento que muestra el modal cambia mientras está abierto (por ejemplo, "Pagar ahora" pasa al siguiente vencimiento después de pagar), el modal se cierra en lugar de mostrar el otro.
- Con deuda en dos monedas, cada parte (soles/dólares) se paga o marca por separado (`payCardPart` / `undoCardPart`): con una sola resuelta queda `PARTIAL` (“Pagado en parte”), con las dos `PAID`. Una moneda sin deuda se completa sola. El pago en dólares es otra transacción `CARD_PAYMENT` con `currency USD` (`usdTransactionId`).
- Al pagar se guarda el estimado (`estimatedAtPayment`, `estimatedUsdAtPayment`). Si después cambian los consumos del ciclo, el calendario avisa (`cycleChange`) hasta que el usuario lo da por visto (`acknowledgeCardCycleChange`).
- `CARD_PAYMENT` resta del saldo pero **no es gasto**: los análisis cuentan los consumos, no el pago; el Resumen por cuenta lo muestra aparte, en "Pagos de tarjeta" (§11). Borrar el pago devuelve el vencimiento a pendiente.

---

## 7. Calendario de pagos (`features/schedule`, `/dashboard/calendario`)

### 7.1 Pagos programados
- Un `ScheduledPayment` tipo `BILL` es una regla: nombre (también el motivo del gasto), categoría, cuenta y método propuestos, monto estimado, frecuencia, fecha inicial (su día es el día de pago) y fecha final opcional.
- Las cuotas se calculan al vuelo (`occurrencesInRange`, con día ajustado al fin de mes con `clampedDate`). Solo se guarda una `ScheduledOccurrence` al **pagar** u **omitir**.
- Fuentes de fechas (`loadDateSources` en `periods.ts`): regla para servicios, `CardBillingPeriod` + regla para tarjetas, `LoanInstallment` para préstamos. Todo lo que cuelga de un vencimiento se identifica por su `dueDate`.

### 7.2 Acciones sobre un vencimiento
- **Pagar** (`payOccurrence`): un servicio crea un gasto (`EXPENSE`) por el monto pagado; un préstamo crea un gasto con el desglose de la cuota en la descripción; una tarjeta, ver §6.5. `markOnly` marca sin crear gasto.
- **Omitir** (`skipOccurrence`) y **deshacer** (`undoOccurrence`).
- Estados mostrados: Pendiente, Vencido, Pagado en parte, Pagado, Omitido.

### 7.3 Vistas
- Grilla mensual (`calendar-month-grid`, `?month=YYYY-MM`; con `&abrir=<pagoId>:<YYYY-MM-DD>` se abre el modal de ese vencimiento, ver §7.4), “Vencidos y próximos” (próximos 7 días y vencidos sin importar el mes), lista de pagos programados.
- **Sugerencias** (`getScheduleSuggestions`): gastos con el mismo motivo presentes en ≥ 3 de los últimos 6 meses, con ≤ 2 por mes en promedio y que no están programados. Propone nombre, categoría, cuenta, método, monto (el más reciente) y día (mediana). Se muestran hasta 6.

### 7.4 Calendario en el celular (`features/calendar-feed`, `src/lib/ical.ts`)
- Botón “Sincronizar con el celular”: crea, regenera (el link viejo da 404) o desactiva el `CalendarFeed`. Token `randomBytes(24)` en base64url.
- Ruta pública `GET /api/calendario/[token]`: `.ics` de solo lectura, sin sesión de Clerk, `Cache-Control: no-store`.
- Eventos de día completo (fechas UTC) de hoy − 90 a hoy + 400 días: vencimientos, cierres de tarjeta, prepagos y el aviso de vencidos.
- **Título de un vencimiento**, con el estado delante: `✓ Pagado · Luz · S/ 120.00`, `⚠ Vencido · Luz · S/ 120.00`, `◐ Falta S/ 50.00 · Visa` (pagado en parte: lo que falta; si ya venció, con `⚠` en vez de `◐`), `Pendiente · Luz · S/ 120.00` y `Omitido · Luz`. Los grandes por pagar llevan `❗` delante (ver prioridad).
- **Descripción** (una línea por dato): el estado (pagado: el día y la cuenta de salida, o “solo marcado” si no creó gasto; vencido: hace cuántos días), lo pagado frente al estimado si difieren y la categoría. Préstamo: cuota N/M con capital, interés, seguros y saldo después. Tarjeta: cada moneda con movimiento (pagada con día y cuenta, solo marcada o lo que falta), el tipo de cambio del pago en dólares, si la deuda es la del estado de cuenta o el estimado de consumos (con el ciclo abierto, puede subir) y si los consumos cambiaron después de pagarla. Al final, el link (Google no muestra el campo `URL`).
- **Link** (campo `URL` y en la descripción, al dominio público con `publicOrigin`, que respeta proxies): abre el modal del vencimiento. Servicios y préstamos: `/dashboard/calendario?month=YYYY-MM&abrir=<pagoId>:<YYYY-MM-DD>`; tarjetas: `/dashboard/tarjetas/[id]?pago=YYYY-MM-DD&abrir=1`. Al cerrar el modal se quita `abrir` de la URL; si el vencimiento no existe, la página se ve como siempre. Cierres y prepagos llevan link a su tarjeta o préstamo.
- **Aviso de vencidos**: mientras haya vencidos (o pagados en parte ya vencidos), un evento en el día de hoy (hora de Lima): `⚠ 2 pagos vencidos · S/ 300.00`, con la lista en la descripción (nombre, lo que falta y cuándo venció) y link al calendario. Su UID es por día (`vencidos:YYYY-MM-DD`): cada día es un evento nuevo (con su alarma) y el del día anterior sale del feed.
- **Prioridad** (`PRIORITY:1`): los vencidos, el aviso de vencidos y los 3 vencimientos por pagar más grandes de cada mes (solo si ese mes tiene más de 3 por pagar; los dólares se pasan a soles con el último tipo de cambio usado, `latestExchangeRate`, o 1 a 1 si nunca hubo). Como la mayoría de apps no muestra `PRIORITY`, los grandes también llevan `❗` en el título y “Prioridad alta” en la descripción. El resto no lleva prioridad.
- **Alarmas**: los pendientes, vencidos y pagados en parte (y prepagos sin registrar) avisan 1 día antes a las 9:00 (`TRIGGER:-PT15H`); pagados, omitidos y cierres no. El aviso de vencidos avisa el mismo día a las 9:00 (`TRIGGER:PT9H`). El iPhone respeta las alarmas del calendario suscrito; Google Calendar no las usa.
- Cierres de tarjeta: `Cierre · Visa`. Prepagos: `✓ Prepago · Préstamo · S/ 5,000.00` si ya se registró; si no, sin `✓` y con alarma.
- `getEntriesForUser` y `prepaymentsForUser` no piden sesión y solo se usan desde el feed.

---

## 8. Préstamos (`features/loans`, `/dashboard/prestamos`)

### 8.1 Concepto
Un préstamo es un `ScheduledPayment` de tipo `LOAN` con un `Loan` 1:1 (parámetros) y sus `LoanInstallment`. Sus vencimientos son las fechas de las cuotas, así que se pagan desde el calendario como cualquier cuota.

### 8.2 Generador (`src/lib/loan.ts`)
- Cuota fija con periodos de días reales: interés = saldo × ((1 + TEA)^(días/base) − 1); base 360 por defecto.
- Seguro de desgravamen = % mensual sobre el saldo, prorrateado por días/30; otros cargos fijos por mes.
- Cuota fija del banco opcional (`fixedInstallment`); si no, se calcula para cancelar en el plazo.
- Fechas: día base mensual desde la primera cuota; `dateShift` mueve al lunes si cae domingo (`SUNDAY`) o fin de semana (`WEEKEND`), o no mueve (`NONE`).
- **Cuota 0**: una cuota con total 0 (periodo de gracia, el interés se capitaliza) queda en el cronograma pero no es vencimiento, no se paga y no cuenta en “Cuota N/M” (`installmentNumbers`, `isPayableInstallment`).

### 8.3 Prepagos
- `LoanPrepayment` en cualquier fecha, a plazo (`TERM`: misma cuota, menos cuotas) o a cuota (`INSTALLMENT`: mismo plazo, menor cuota). Van íntegros a capital y parten el interés del periodo en dos tramos.
- Planificado o registrado, ya cambia las cuotas siguientes: `rebuildAfter` → `rebuildSchedule`, que parte de `Loan.installments` y `Loan.baseInstallment` (así un prepago a plazo que se borra devuelve las cuotas que había quitado).
- Registrar un prepago (`registerPrepayment`) crea el gasto (con monto bloqueado); borrar ese gasto o `undoPrepayment` lo devuelve a planificado. Estados: Planificado, Por hacer (`DUE`), Hecho.

### 8.4 Pantallas y acciones
- Lista con progreso (`loan-progress`); detalle `/dashboard/prestamos/[id]` con cronograma, prepagos y datos.
- Crear (`createLoan`), editar datos (`updateLoanInfo`), regenerar cronograma (`regenerateLoanSchedule`), editar/borrar una cuota (`saveLoanInstallment`, `deleteLoanInstallment`), borrar préstamo.
- **CSV** (`src/lib/loan-csv.ts`, plantilla `public/plantillas/cronograma-prestamo.csv`, columnas `cuota,fecha,capital,interes,desgravamen,otros_cargos,cuota_total,saldo`; máx. 480 cuotas): crear un préstamo desde CSV (`importLoan`, estima TEA y tasas con `estimateRates`) o reemplazar el cronograma (`importLoanSchedule`). Importar guarda las cuotas tal cual, conserva las pagadas y no recalcula.
- Descarga del cronograma actual en CSV: `/dashboard/prestamos/[id]/cronograma` (route handler sin extensión, porque el proxy excluye las rutas `.csv` de Clerk).

---

## 9. Presupuestos (`features/budgets`, `/dashboard/presupuestos`)

- Un `Budget` planifica gastos de algo que todavía no pasó: título, descripción, fecha (cuenta regresiva), plantilla y cuenta propuesta.
- **Plantillas** (`templates.ts`) con líneas sugeridas: Fiesta, Evento, Construcción, Viaje, Compras (vacía) y En blanco. La categoría de cada línea se busca por nombre; si no existe, “Otros gastos”.
- Líneas (`BudgetItem`): descripción, categoría, monto o cantidad × precio unitario.
- **Aplicar** una línea (`applyBudgetItem`) crea una `Transaction` real en `prisma.$transaction` (se puede cambiar monto, fecha, cuenta y método) y la enlaza; “Aplicar pendientes” lo hace en lote. **Deshacer** (`undoBudgetItem`) borra el gasto. Borrar el gasto desde Transacciones devuelve la línea a pendiente (`SetNull`).
- Barra de progreso aplicado vs. planificado; el planificado tachado si el real difiere.

---

## 10. Importaciones (`features/imports`, `/dashboard/importaciones`)

### 10.1 Formatos (`src/lib/imports/sources.ts`)
| Origen | Archivos | Método de pago | Lector |
|---|---|---|---|
| Plantilla genérica | `.csv`, `.xlsx`, `.xls` | Se elige al importar (cada fila puede traer el suyo) | `generic.ts` |
| Yape | `.xlsx`, `.xls`, `.csv` (reporte de Movimientos) | `YAPE` | `yape.ts` |

- Plantilla genérica (`public/plantillas/movimientos.csv`): `fecha, hora, tipo, monto` obligatorias; opcionales `contraparte, descripcion, categoria` (por nombre), `motivo, metodo_pago, tarjeta` (por nombre de la tarjeta), `comprobantes`.
- Lectura con SheetJS (`readSheet`, solo servidor); cada lector recibe filas de texto y devuelve movimientos y problemas por fila.
- Para sumar un formato: un lector nuevo y una entrada en `IMPORT_SOURCES`.

### 10.2 Flujo
1. Subir archivo eligiendo origen, cuenta por defecto, método y tarjeta por defecto (`createImport`). Se guarda `TransactionImport` con sus `ImportedMovement`.
2. **Duplicados entre importaciones**: se saltan los movimientos cuya `fingerprint` (origen, instante, tipo, monto, contraparte y, en la genérica, descripción) ya existe en otra importación del usuario (`skippedCount`).
3. En el detalle (`/dashboard/importaciones/[id]`) el usuario elige qué hacer con cada movimiento. La pestaña Pendientes se presenta como un estado de cuenta para conciliar:
   - **Cuenta una sola vez**: arriba, "Se aplican en" con la cuenta de la importación (o la que se elija); todos los movimientos la usan salvo los que se cambien en su fila (la fila la resalta si es distinta). Los gastos que serán consumos con tarjeta de crédito no piden cuenta: muestran su tarjeta.
   - **Agrupados por día** (del más nuevo al más viejo), con el neto del día y una casilla para elegir todo el día.
   - **Cada fila en dos niveles**: arriba lo que dice el movimiento —contraparte, hora, monto y la descripción completa (se parte en varias líneas, no se corta), método de pago, comprobantes y avisos—; abajo la decisión: categoría, motivo y cuenta, con el origen de la sugerencia ("del archivo", "como la última vez con …", "por el mensaje").
   - Una marca por fila dice si está lista para aplicar (tiene categoría) o le falta la categoría; arriba se resume cuántos de los elegidos están listos y cuántos no.
   - **Marcas (opcional)**: en la tira de decisión de cada fila se pueden tildar marcas (§5.3.1), y con varios elegidos, agregar una marca a todos desde la barra. También se puede crear una marca nueva ahí mismo. Al aplicar, la transacción queda con esas marcas.
   - **Aplicar** (`applyMovements`; la cuenta solo se exige si el gasto no es un consumo con tarjeta; las marcas elegidas se guardan si son predefinidas o propias): crea la transacción con `createdAt = occurredAt` (hora real), categoría/motivo/método/tarjeta propuestos y comprobantes; `createdTransaction = true`.
   - **Vincular** a una transacción existente (posible duplicado: mismo tipo y monto, ±1 día; `linkMovement`, `createdTransaction = false`).
   - **Quitar** (`unapplyMovement`): borra la transacción si la creó el movimiento, o solo desvincula.
   - **Descartar / restaurar** (`setMovementsDiscarded`).
4. Borrar la transacción devuelve el movimiento a pendiente; varios movimientos pueden apuntar a la misma transacción. Borrar la importación borra sus movimientos.
- Tarjeta: la columna `tarjeta` gana; si no viene, la tarjeta elegida al importar o la única activa.

---

## 11. Resumen (`/dashboard`)

- Filtros: periodo (presets de §3.3, por defecto el mes actual, “Este mes”), **cuenta** y **tarjeta**, independientes y combinables; recarga con una Server Action (`getDashboardSummaryForRangeAction`) sin navegar.
  - Cuenta: "Todas las cuentas" (por defecto), una cuenta o "Ninguna cuenta".
  - Tarjeta: "Ninguna tarjeta" (por defecto), "Todas las tarjetas" o una tarjeta (solo si hay tarjetas).
  - Al menos uno de los dos tiene que elegir algo para buscar.
- **Cuentas: la plata que entró y salió.** Todas las transacciones de las cuentas elegidas: ingresos, gastos y pagos de tarjeta (un pago de tarjeta es un débito de la cuenta en la fecha en que se pagó). Métricas: Balance (= ingresos − gastos − pagos de tarjeta, lo mismo que mueve el saldo), Ingresos, Gastos y Pagos de tarjeta. Los consumos con tarjeta no entran: todavía no salieron de ninguna cuenta.
- **Tarjetas: los consumos.** Los consumos (gastos sin cuenta) de las tarjetas elegidas, por fecha de compra. Métrica "Consumos con tarjeta": total consumido y cuánto de eso está pendiente y cuánto pagado (estado del consumo según el pago de su ciclo, §6.3). Un consumo en dólares pendiente suma su estimado en soles.
- **Análisis** —gastos por categoría (gráfico de torta), por método de pago, gastos más altos (con % del total) y gastos recurrentes (frecuencia por motivo)—: los gastos de las cuentas elegidas más los consumos de las tarjetas elegidas. Los pagos de tarjeta nunca entran (son un débito, no un gasto). Con cuentas y tarjetas a la vez, un consumo ya pagado se ve como consumo y su pago en "Pagos de tarjeta": por eso las métricas de cuentas y de tarjetas van separadas y no se suman entre sí.
- **Aclaraciones para no sumar dos veces** (no cambian ningún cálculo):
  - Con cuentas y tarjetas a la vez, arriba de los análisis: "Gastaste S/ X: S/ A de tus cuentas + S/ B con tarjeta", y si hubo pagos de tarjeta, "Los S/ P de pagos de tarjeta no se suman: pagan consumos que ya se contaron cuando compraste".
  - La métrica "Pagos de tarjeta" dice debajo "salió de la cuenta · no es gasto".
- **Transacciones del periodo**: los movimientos de las cuentas y los consumos elegidos, del más nuevo al más viejo. Un pago de tarjeta se ve en gris con "Pago de tarjeta · no suma en gastos"; un consumo, con su tarjeta y si está pendiente o pagado.

---

## 12. UI y diseño

- Sistema en `.interface-design/system.md`; tokens en `src/app/globals.css`: fondo `#f5f7f6`, `--income` verde petróleo `#0e6e63` (también primario), `--expense` cobre `#b3672e`, `--destructive` `#b3402c`, radio `0.85rem`, bordes rgba.
- Títulos de página `font-heading` itálica; montos `tabular-nums`; sin sombras ni gradientes. El color siempre significa algo (ingreso vs. gasto).
- Layout en escritorio: sidebar colapsable (`app-sidebar`).
- Layout en el celular (< 768 px, `use-mobile`), barra inferior fija (`mobile-bottom-nav`):
  - Pestañas: Resumen, Transacciones, un botón “+” al centro, Calendario y “Más”. “Más” abre el menú lateral con el resto de los módulos.
  - El encabezado muestra el nombre de la app en lugar del botón del menú.
  - El “+” abre “Nuevo movimiento” en la pantalla actual. Al tocarlo carga cuentas, categorías y motivos (`getTransactionFormData` en `features/transactions/form-data.ts`); guardar revalida igual que cualquier alta.
  - Las barras fijas de una página (p. ej. el pago de tarjeta) quedan encima de la barra inferior.
  - La barra se levanta lo que pida el sistema: en los celulares con navegación por gestos (barra de inicio del iPhone, gestos de Android) sube sobre esa zona; con botones, queda casi al borde. Para eso el viewport usa `viewport-fit=cover` (`viewport` en `src/app/layout.tsx`) y la barra usa `env(safe-area-inset-bottom)`, con un mínimo de `0.5rem`.
- Diálogos: en el celular, todo modal de formulario o de detalle se abre como un panel desde abajo:
  - `responsive-form-dialog` para formularios con el pie fijo; `responsive-dialog` para el resto.
  - El cuerpo hace scroll y los botones del pie siempre están a la vista.
  - Las confirmaciones de borrado (`confirm-delete-button`) siguen centradas.
- Selectores de categoría y motivo: en escritorio, un desplegable con buscador. En el celular, un panel desde abajo con:
  - buscador que no abre el teclado solo;
  - filas altas;
  - las categorías frecuentes primero.
- Toasts con `sonner`.
- Carga: al navegar dentro del dashboard, mientras la página trae sus datos se muestra un esqueleto genérico (`src/app/dashboard/loading.tsx`: título, tres tarjetas y filas de lista con `Skeleton`); el sidebar y el encabezado siguen usables.
- Landing en `/`, `sign-in` y `sign-up` de Clerk con `auth-shell`; ícono y Open Graph generados (`icon.tsx`, `opengraph-image.tsx`).
- Idioma: UI, mensajes de error y comentarios en español (es-PE).

---

## 13. Integraciones externas

| Servicio | Uso | Datos enviados |
|---|---|---|
| Clerk | Login y sesión | Los de la cuenta del usuario |
| Neon (Postgres) | Base de datos | Todo |
| BCRP (API de series) | Tipo de cambio de venta | Solo serie y rango de fechas |
| Google Drive | Miniaturas y visor de comprobantes (desde el navegador) | El ID del archivo del link |
| Apps de calendario (iPhone, Google) | Suscripción al `.ics` | Lo que el usuario suscribe con su token |

---

## 14. Fuera de alcance / limitaciones actuales

- Sin tests automatizados.
- Sin almacenamiento de archivos: comprobantes solo como links.
- Importación solo de Yape y la plantilla genérica (no hay lectores de estados de cuenta de bancos).
- Moneda extranjera solo en tarjetas de crédito; cuentas y demás movimientos en soles.
- No se lleva el saldo de deudas (tarjeta o préstamo) como contabilidad: se mide el flujo de caja.
