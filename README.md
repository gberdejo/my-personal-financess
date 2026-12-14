# Finanzas personales

Aplicación web para llevar las finanzas personales en soles (PEN), pensada para Perú: ingresos y gastos, tarjetas de crédito, préstamos, presupuestos, un calendario de pagos que se puede sincronizar con el celular e importación de movimientos desde Yape o una plantilla CSV/Excel. Mide **flujo de caja**: qué entra y qué sale de las cuentas de ahorro, y qué hay que pagar y cuándo.

- Qué hace cada módulo y sus reglas: [`SPEC.md`](SPEC.md).
- Arquitectura y reglas para trabajar en el repo: [`CLAUDE.md`](CLAUDE.md).
- Sistema de diseño: [`.interface-design/system.md`](.interface-design/system.md).

## Stack

Next.js 16 (App Router, `src/`), React 19, TypeScript, Prisma 7 con `@prisma/adapter-pg` sobre Postgres ([Neon](https://neon.tech)), [Clerk](https://clerk.com) para el login, shadcn/ui + Tailwind 4 y Recharts. No hay framework de tests.

## Requisitos

- Node según [`.nvmrc`](.nvmrc) (`lts/krypton`): `nvm use`.
- pnpm 11 (fijado en `packageManager`): `corepack enable`.
- Una base de datos Postgres (Neon) y una aplicación de Clerk.

## Puesta en marcha

1. Copiar las variables de entorno y completarlas:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | Connection string de Neon |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Claves de la app de Clerk |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-in` y `/sign-up` |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` / `..._SIGN_UP_FALLBACK_REDIRECT_URL` | `/dashboard` |

   `.env.local` no se commitea.

2. Instalar dependencias (también genera el cliente de Prisma en `src/generated/prisma`):

   ```bash
   pnpm install
   ```

3. Crear las tablas y cargar las categorías y motivos predefinidos:

   ```bash
   pnpm db:migrate
   pnpm db:seed
   ```

4. Levantar el servidor de desarrollo y abrir <http://localhost:3000>:

   ```bash
   pnpm dev
   ```

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Servidor de desarrollo |
| `pnpm build` / `pnpm start` | Build de producción y servidor |
| `pnpm lint` | ESLint |
| `pnpm db:migrate` | Crea y aplica una migración en desarrollo (`prisma migrate dev`) |
| `pnpm db:deploy` | Aplica las migraciones pendientes (`prisma migrate deploy`) |
| `pnpm db:push` | Sincroniza el esquema sin migración (`prisma db push`) |
| `pnpm db:seed` | Carga los datos predefinidos (`prisma/seed.ts`) |
| `pnpm db:studio` | Abre Prisma Studio |

## Estructura

```
prisma/                    schema.prisma, seed.ts y migrations/
public/plantillas/         plantillas CSV (movimientos, cronograma de préstamo)
src/proxy.ts               middleware de Clerk: protege /dashboard
src/app/                   rutas (landing, sign-in/up, dashboard/**, api/calendario/[token])
src/features/<feature>/    queries.ts (lecturas) y actions.ts (Server Actions) por módulo
src/components/finance/    componentes cliente por feature (transactions, cards, loans…) y shared/
src/components/ui/         componentes de shadcn
src/components/layout/     sidebar y shell de auth
src/lib/                   reglas puras (fechas, calendario, préstamos, iCal, importadores…)
```
