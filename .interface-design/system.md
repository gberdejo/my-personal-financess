# Sistema de diseño — Finanzas personales

## Dirección y sensación

Calmo y reflexivo: una persona revisando su mes y preguntándose en qué se le fue el dinero. Interfaz sobria, verde petróleo frío con un acento cobre cálido para gastos. Nada decorativo: el color siempre significa algo (ingreso vs. gasto).

## Tokens (src/app/globals.css)

- Fondo `--background` #f5f7f6, tarjetas `--card` blanco, sidebar igual al fondo (separado por borde).
- Texto: `--foreground` #1c2624, secundario `--muted-foreground` #5c6b67.
- Semánticos: `--income` #0e6e63 (verde petróleo, también `--primary`), `--expense` #b3672e (cobre), `--destructive` #b3402c.
- Bordes: rgba `rgb(28 38 36 / 10%)`, nunca hex sólido.
- Gráficos: `--chart-1..5` en ese orden; las categorías toman color por índice.
- Radio base `--radius` 0.85rem.

## Profundidad

Solo bordes + superficie `Card` (shadcn). Sin sombras dramáticas ni gradientes.

## Tipografía

- Títulos de página: `font-heading` (serif) itálica, `text-2xl md:text-3xl font-medium`.
- Cifras: `font-sans font-semibold tabular-nums`; montos siempre con `tabular-nums`.
- Etiquetas pequeñas: `text-xs text-muted-foreground`; mini-etiquetas en mayúsculas `text-[10px] tracking-wide uppercase`.
- Números de ranking: `font-heading italic text-muted-foreground` (eco del título).

## Espaciado

Base 4px (escala Tailwind). `gap-4` entre tarjetas y secciones; `gap-3` entre filas de listas; `gap-1.5` dentro de una fila.

## Patrones de componentes

### Tarjeta de métrica (Resumen)
`Card` > `CardHeader` con `CardDescription` (etiqueta) + `CardTitle` (`font-sans text-2xl not-italic font-semibold tabular-nums`), coloreado con `text-income` / `text-expense`.

### Fila de transacción
Descripción (o categoría si no hay) en `text-sm font-medium truncate`; debajo `categoría · fecha` en `text-xs text-muted-foreground`. Monto a la derecha con signo `+`/`-` y color income/expense. Fechas con `formatTransactionDate` (UTC).

### Celular (< 768 px)
- **Barra inferior** (`mobile-bottom-nav.tsx`, `md:hidden`):
  - `fixed inset-x-0 bottom-0 z-40 border-t bg-background` sólida, sin blur, con `pb-(--mobile-nav-pb)`.
  - `--mobile-nav-pb` = `max(0.5rem, env(safe-area-inset-bottom))`: con navegación por gestos sube sobre la barra de inicio; con botones deja `0.5rem`. Solo funciona porque el viewport es `viewport-fit=cover` (`src/app/layout.tsx`); sin eso, `env()` vale 0.
  - 5 celdas `h-14` con ícono `size-5` y etiqueta `text-[10px]`. La activa va en `text-primary`; las demás, en `text-muted-foreground`.
  - Al centro, el “+” es un círculo `size-12 rounded-full bg-primary text-primary-foreground`, que muestra un spinner mientras carga los datos.
  - Altura en la variable `--mobile-nav-h` (`3.5rem` + `--mobile-nav-pb`, en `globals.css`). `main` reserva ese espacio y las barras fijas de una página usan `bottom-[var(--mobile-nav-h)]`.
- **Diálogos** (`responsive-dialog.tsx`): `ResponsiveDialogContent` reemplaza a `DialogContent`.
  - En el celular es un `Sheet side="bottom"` `max-h-[90dvh] rounded-t-xl` con el cuerpo con scroll.
  - El `DialogFooter` queda pegado abajo (`sticky bottom-0 bg-popover` con safe-area).
  - Los `AlertDialog` de confirmación siguen centrados.
- **Selector en panel** (categoría y motivo):
  - `Sheet side="bottom"` `h-[85dvh]`.
  - Buscador `h-11 text-base` que no abre el teclado solo.
  - Opciones `min-h-11 text-base`, con las frecuentes primero.
- **Lista de Transacciones** (`transactions-mobile-list.tsx`):
  - **Encabezado de día:** mini-etiqueta con la fecha y el neto del día a la derecha (`tabular-nums`, coloreado).
  - **Contenedor:** cada día es una Card con filas `divide-y`.
  - **Fila:** patrón "Fila de transacción" (`py-3`). La fila entera es el botón que abre Editar; a la derecha va un botón `⋯` ghost `size-9` con `DropdownMenu` (`modal={false}`, ítems `py-2`), cuyos modales se abren controlados y de a uno.

### Lista con proporción (ej. Gastos más altos, `top-expenses-list.tsx`)
Número de puesto en serif itálica + barra fina `h-1 rounded-full bg-muted` con relleno `bg-expense/70` que muestra el % del total del periodo, % en `text-xs` a la derecha. Pie con `border-t pt-3 text-xs` que resume en una frase lo que significan los datos (cifras clave en `text-foreground font-medium`).

### Marcas de conteo (frecuencia)
Para "cuántas veces", una marca `h-2.5 w-[3px] rounded-full bg-expense/70` por ocurrencia (gap 3px, máximo 12 y luego `+n`), con la frecuencia `N×` en serif itálica a la izquierda (ej. `recurring-expenses-list.tsx`).

### Estados vacíos
Texto simple `text-sm text-muted-foreground` dentro del `CardContent` ("No hay … en este periodo.").

### Layout del Resumen
Métricas de cuentas: `grid sm:grid-cols-2 lg:grid-cols-4` (Balance, Ingresos, Gastos, Pagos de tarjeta; los pagos en `text-foreground`, no son gasto). Consumos con tarjeta en una fila propia: monto en `text-expense` a la izquierda y, a la derecha, pendiente/pagado con una barra fina `h-1 bg-muted` cuyo relleno `bg-primary` es lo pagado. Con cuentas y tarjetas a la vez, una frase de resumen (`text-sm text-muted-foreground`, cifras en `text-foreground font-medium`) arriba de los análisis aclara qué se suma y que los pagos de tarjeta no. En la lista, un pago de tarjeta va con el monto en `text-muted-foreground` y "no suma en gastos"; un consumo, con "tarjeta · Pendiente/Pagado" en la línea secundaria. Detalle: `grid lg:grid-cols-2` en 2×2 (categorías, gastos más altos, gastos recurrentes, transacciones); mantener un número par de tarjetas para que ninguna quede sola. Recarga por periodo con `opacity-60` mientras `isPending`.

### Planificado → aplicado (Presupuestos)
Una línea de presupuesto tiene dos estados. Pendiente: círculo `size-5` con borde punteado `border-dashed border-muted-foreground/50`. Aplicado: círculo relleno `bg-expense text-background` con un check; el monto pasa a `text-expense` y, si difiere del planificado, el planificado se muestra tachado debajo. La barra `BudgetProgress` (aplicado vs. planificado, relleno `bg-expense`) se usa en la lista y en el detalle. Las acciones masivas que generan gastos usan el botón cobre `bg-expense text-background`.

### Chip de tipo
`rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary` (p. ej. la plantilla de un presupuesto).

### Cuenta regresiva
`font-heading italic` con `formatCountdown(daysUntil(date))` ("faltan 43 días"); en `text-muted-foreground` si ya pasó o no hay fecha.

### Calendario de pagos
Grilla lunes–domingo en `md:` (`min-h-28`, días fuera del mes en `bg-muted/30`, hoy en círculo `bg-primary`); en móvil se reemplaza por agenda agrupada por día. Cada cuota usa la marca de Planificado → aplicado (`OccurrenceStatusMark`): pendiente punteada, pagada `bg-expense` con check, vencida punteada `border-destructive` con monto `text-destructive`, omitida `bg-muted` con guion y monto tachado.

### Cronograma de tarjeta
Tabla de 12 filas (en móvil, cada fila apila sus campos): mes, consumos (`formatDayMonth`), cierre y pago con `input type="date"` y el día de la semana debajo (`formatWeekdayDayMonth`). Los meses que todavía salen de la regla llevan la mini-etiqueta "Según la regla" y el texto de los inputs en `text-muted-foreground`; los editados, "Sin guardar" en `text-primary`. El estado de cada vencimiento reutiliza `OccurrenceStatusMark` y enlaza al detalle de la tarjeta en ese vencimiento (`?pago=`).

### Tarjetas
El foco es **lo que hay que pagar**; lo consumido es secundario.
- **Bloque "Por pagar"** (`card-due-summary.tsx`, lista y detalle): mini-etiqueta en mayúsculas ("Por pagar", "Vencido" en `text-destructive`, "Pagado en parte", "Pagado"); monto `font-sans text-2xl font-semibold tabular-nums` con `occurrenceAmountClass`; debajo `text-xs` "según estado de cuenta" o "estimado de consumos"; luego `OccurrenceStatusMark` chica + "paga el …" + cuenta regresiva en serif itálica, y `CycleChangeMark` si cambiaron los consumos.
- **Línea del ciclo** (`card-cycle-line.tsx`, firma de Tarjetas): pista `h-1 rounded-full bg-muted` del inicio del ciclo a la fecha de pago; tramo consumido (inicio → hoy, o → cierre si ya cerró) en `bg-expense/70`; marcas `h-2.5 w-px bg-foreground/30` en cierre y pago (pago en `bg-destructive` si venció); hoy como punto `size-2 rounded-full bg-primary ring-2 ring-card`. Debajo `text-[10px]` "cierra … · paga …".
- **Frase de resumen** de la lista: `text-sm text-muted-foreground tabular-nums`, cifras en `font-medium text-foreground`, vencido en `text-destructive`. Reemplaza a las métricas en tarjetas.
- **Tarjeta de la lista** (con algo por pagar): toda la Card es clickeable con un link estirado (`after:absolute after:inset-0` en el nombre, `has-[a:focus-visible]:ring-2` en la Card); el nombre lleva `ChevronRight` como pista y el botón Pagar va `relative z-10` a la derecha del bloque "Por pagar" (sin pie ni "Ver detalle"). Chip de tipo solo para "Desactivada".
- **Sección "Al día"** de la lista: mini-etiqueta + una Card con filas `divide-y` (link entero, `py-3 px-4`, `hover:bg-muted/60`): `OccurrenceStatusMark` · nombre `text-sm font-medium` con contexto `text-xs` ("cierra … · paga …" o "Pagado · próximo …") · lo consumido `text-sm font-semibold text-expense tabular-nums` con mini-etiqueta "consumido" · `ChevronRight`. Las desactivadas al final con `opacity-60`.
- **Encabezado del detalle**: link "← Tarjetas" con blanco de 40 px (`h-10 -ml-2 px-2`), nombre en `font-heading` y un solo botón `⋯` (`MoreHorizontal`, outline `size-9`) con Editar / Cronograma / Eliminar en un `DropdownMenu` (`modal={false}`; los modales se abren controlados desde afuera del menú). Eliminar en `variant="destructive"`.
- **Detalle en dos zonas**: arriba la tarjeta **Pagar ahora** (bloque "Por pagar" + línea del ciclo + Pagar; siempre el vencimiento que toca pagar). Debajo el **Historial**: en `lg:` grilla `lg:grid-cols-3` con la tarjeta del ciclo elegido (`lg:col-span-2`) y la columna Historial; por debajo de `lg:`, pestañas arriba de la tarjeta del ciclo. Sin flechas ni avisos de "volver".
- **Tarjeta del ciclo elegido**: título = "Pago del 3 ene." (o "Ciclo en curso") con `OccurrenceStatusMark`, descripción con los consumos y el cierre: "Consumos desde el … · cierra el … · paga el …" o "Consumos del … al … · cerró el …" (+ "· el que toca pagar"); acción a la derecha solo si aplica ("Ver pago" outline o "Pagar este ciclo"). Cuerpo: desglose por moneda y aviso de gastos con cuenta; luego, separado con `border-t`, la sección Consumos (título + chip de estado; a la derecha "Pasar N gastos" outline solo si hay candidatos y "+ Consumo" outline) y la lista/tabla. El desglose oculta la moneda sin movimiento y, si se puede pagar, debajo va "+ Agregar deuda en dólares" como texto `text-xs text-primary` que abre el modal.
- **Columna Historial** (`lg:`): del más nuevo al más viejo, solo ciclos con vencimiento (no los anteriores a la tarjeta). Fila: marca de estado · título "Pago del 3 ene." ("En curso" el abierto) con línea de contexto `text-xs text-muted-foreground` (cuenta regresiva en serif itálica si está por pagar, "Pagado"/"Omitido", "consumiste S/ X" si hubo consumos, o "cierra … · paga …" en curso) · a la derecha **un solo monto** `text-sm font-semibold tabular-nums` con su mini-etiqueta debajo (`text-[10px] uppercase tracking-wide text-muted-foreground`): "debés" (`text-foreground`), "vencido" (`text-destructive`), "pagaste" (`text-expense`), "falta" o "consumido" (`text-expense`); "—" si no hay monto.
- **Pestañas de ciclo** (`card-cycle-pills.tsx`, por debajo de `lg:`): mismo patrón que las pastillas de TC, `h-10 rounded-full border px-3 text-xs` con `OccurrenceStatusMark size-3.5` + fecha de pago "3 ene." ("En curso" para el ciclo abierto); activa `border-primary/20 bg-primary/10 text-primary`; vencida sin elegir `border-destructive/40 text-destructive`; fila `overflow-x-auto` que centra la activa.
- **Consumos en móvil** (`card-charges-list.tsx`): patrón "Fila de transacción" en `divide-y`, filas `py-3`; la fila entera es el botón que abre la edición (sin lápiz; en la tabla de escritorio el lápiz sigue). El estado va una vez en el encabezado (`ChargeStatusChip`); por fila solo si el ciclo está pagado en parte.
- **Barra fija de pago** (`card-pay-bar.tsx`, `md:hidden`): `fixed inset-x-0 bottom-[var(--mobile-nav-h)] border-t bg-background` sólida (sin blur), apoyada sobre la barra inferior; monto `text-base font-semibold` + cuenta regresiva en serif itálica a la izquierda, botón Pagar a la derecha. Aparece (desliza desde abajo, `translate-y-full` → `translate-y-0`, 200 ms) solo cuando la tarjeta "Pagar ahora" sale de la pantalla (IntersectionObserver), así hay un único botón Pagar visible; oculta queda `inert`. La página reserva `pb-24`.
- **Modal de pago** (`occurrence-dialog.tsx`): en móvil es `Sheet side="bottom"` `max-h-[90dvh] rounded-t-xl` con scroll, como los formularios de `ResponsiveFormDialog`.

### Movimientos importados (conciliar)
Pendientes de una importación como un estado de cuenta que se tilda (`imported-movements-table.tsx`).
- **Barra fija** arriba (`sticky top-0 rounded-xl border bg-background`, sin blur): "Se aplican en" + Select de cuenta; a la derecha el resumen de lo elegido (cantidad, neto coloreado, "N listos · M sin categoría" con el faltante en `text-amber-700`), categoría para todos, Descartar y Aplicar (N).
- **Encabezado de día**: mini-etiqueta `text-[10px] uppercase tracking-wide text-muted-foreground` con casilla para elegir el día y el neto del día a la derecha (`tabular-nums`, coloreado). Cada día es una Card con filas `divide-y`.
- **Fila en dos niveles**: casilla · marca de estado · contenido · monto. Nivel 1: "A/De contraparte" `text-sm font-medium` + hora `text-xs tabular-nums`; descripción completa `text-sm text-muted-foreground whitespace-pre-line break-words`; meta en `text-xs` (método/tarjeta, comprobantes, "Ya importado", categoría del archivo que falta). Nivel 2 (tira de decisión, `mt-2 flex flex-wrap gap-2`): categoría `sm:w-56`, motivo `sm:w-48`, cuenta `sm:w-44` (texto apagado si es la de arriba, `font-medium` si es otra; en consumos, "Tarjeta X" en vez del Select) y el origen de la sugerencia en `text-xs text-muted-foreground`.
- **Marca de estado de la fila**: círculo `size-4` — lista para aplicar: borde `primary` con `Check` chico; falta categoría: borde punteado `amber-500`. Fila elegida en `bg-primary/5`.
- Posible duplicado: caja `bg-amber-500/10` debajo de la tira, con "Es esta: vincular".
- **Marcas en la tira**: botón outline `h-8` con `Flag` + "Marcas" si no tiene, o los chips de las elegidas si tiene; abre el mismo panel de marcas de Transacciones (lista con check + "Nueva marca"), pero solo cambia el borrador hasta Aplicar. En la barra, con elegidos, "Marcar" (mismo panel) agrega o quita la marca a todos.

### Marcas de transacciones
- **Paleta** (`FLAG_COLORS` en `src/lib/flags.ts`): 8 tonos fijos de Tailwind (red, orange, amber, green, teal, blue, violet, pink). Punto `size-2 rounded-full bg-{c}-500`; chip `bg-{c}-500/10 text-{c}-700 dark:text-{c}-300`. Son etiquetas del usuario, no semántica de la app: no reemplazan a `--income`/`--expense`/`destructive`.
- **Chip** (`FlagChip`): `inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium` con el punto de color. En la fila de Transacciones van debajo del motivo, en una fila `flex flex-wrap gap-1`.
- **Botón de marcas**: icono `Flag` ghost `size-icon` junto al lápiz; si la transacción tiene marcas, el icono va en `text-foreground` (si no, `text-muted-foreground`). Abre un `Popover` `w-64`: mini-etiqueta "Marcas", filas `h-9 rounded-md px-2 hover:bg-muted` con punto + nombre + `Check` a la derecha si está puesta (se guarda al tocar); separador y "Nueva marca" que despliega nombre + **muestras de color** (8 círculos `size-6 rounded-full`, la elegida con `ring-2 ring-offset-2 ring-ring`) y "Crear y marcar".
- **Duplicar**: icono `Copy` ghost `size-icon` en `text-muted-foreground`, entre la bandera y el lápiz; abre el mismo formulario de "Nuevo movimiento" titulado "Duplicar movimiento", con todos los valores del original (las marcas copiadas se ven como chips arriba del pie).
- **Sección Marcas** en Categorías: Card con filas `divide-y` (chip + "Predefinida" en `text-xs` o acciones editar/borrar; ocultas con `opacity-60` y "Mostrar").

### Préstamos
Tarjeta por préstamo como la de Presupuestos (chip con la entidad, próxima cuota en serif itálica con la cuenta regresiva, "Cancelado" en `text-income`). La barra `LoanProgress` muestra el capital devuelto en `bg-income` (es deuda que baja, no un gasto). El cronograma se agrupa por año con `<details>` (año actual y siguiente abiertos); cada cuota reutiliza `OccurrenceStatusMark` y un capital negativo (periodo de gracia) va en `text-destructive`.

### Filtro de tipo (segmentado)
`MovementKindFilter` (`movement-kind-filter.tsx`): `Todos | Ingresos | Gastos` como `role="radiogroup"` sobre `bg-muted p-0.5 rounded-lg h-9`; la opción activa en `bg-background font-medium ring-1 ring-foreground/10`, las demás `text-muted-foreground`. Ingresos y Gastos llevan un punto `size-1.5 rounded-full` en `bg-income` / `bg-expense` (el color del monto en la lista). En móvil ocupa todo el ancho (`grid-cols-3`).

### Barra de consulta (Transacciones)
Encabezado con el título a la izquierda y las acciones de crear a la derecha (Importar outline, solo ícono en móvil; Agregar primario). Debajo, una sola barra `rounded-xl border bg-card p-2`: primero el tipo segmentado, separador `h-6 w-px bg-border`, luego los filtros secundarios (periodo, cuenta, método; en móvil fila con scroll horizontal) y Buscar al final (`sm:ml-auto`, ancho completo en móvil). Los filtros son borradores que se aplican juntos con Buscar. Debajo, una línea de resumen `text-sm text-muted-foreground tabular-nums` con conteo y totales coloreados (`text-income` / `text-expense`) y "Limpiar filtros" (`text-primary`) a la derecha.

### Pago de tarjeta por moneda (modal del calendario)
Encabezado: nombre + `OccurrenceStatusMark` chica con el estado ("Pagado en parte"), y debajo "Vence el … · consumos del … al …". Sección "Lo que debes" (mini-etiqueta en mayúsculas) con una lista `divide-y rounded-xl border`: una fila por moneda (Soles, Dólares) con la marca de Planificado → aplicado, el monto `text-base font-semibold` con `occurrenceAmountClass`, el detalle en `text-xs` (pendiente/vencido y si sale del estado de cuenta o del estimado; pagado con fecha, cuenta y TC) y una sola acción: "Pagar" o deshacer (ícono `Undo2`). Pendiente: el monto es un botón con lápiz (`Pencil size-3`, `hover:bg-muted rounded-md`) que abre debajo un editor de deuda (`rounded-lg bg-muted/50 p-3`: input con prefijo S/ o US$, "Guardar" y, si hay deuda ingresada, "Volver al estimado (S/ X)" en `text-primary`). Con deuda ingresada, la línea de detalle de la fila suma una acción de texto `text-primary` para deshacerla sin abrir el editor: "Volver al estimado", o "Quitar" si la moneda no tiene consumos (vuelve a 0 y a "Agregar deuda"). Sin consumos en esa moneda: marca `SKIPPED`, monto en `text-muted-foreground` y botón outline "Agregar deuda" que abre el mismo editor. Solo un editor o formulario abierto a la vez. El formulario se abre debajo de su fila (`rounded-lg bg-muted/50 p-3`), uno a la vez; en dólares, los TC sugeridos son pastillas `rounded-full border text-xs` (la activa en `bg-primary/10 text-primary`) y se muestra al momento "= S/ X salen de tu cuenta". El botón de envío dice el monto ("Pagar US$ 45.00").
