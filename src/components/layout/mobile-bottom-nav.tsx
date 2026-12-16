"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, Menu, Plus } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { TransactionFormDialog } from "@/components/finance/transactions/transaction-form-dialog";
import { getTransactionFormData, type TransactionFormData } from "@/features/transactions/form-data";
import { NAV_ITEMS, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

const navItem = (url: string) => NAV_ITEMS.find((item) => item.url === url)!;
const LEFT_TABS = [navItem("/dashboard"), navItem("/dashboard/transacciones")];
const RIGHT_TABS = [navItem("/dashboard/calendario")];

const isActive = (pathname: string, url: string) =>
  url === "/dashboard" ? pathname === url : pathname.startsWith(url);

const CELL_CLASS =
  "flex h-full w-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors outline-none focus-visible:bg-muted";

function Tab({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <li>
      <Link
        href={item.url}
        aria-current={active ? "page" : undefined}
        className={cn(CELL_CLASS, active ? "text-primary" : "text-muted-foreground")}
      >
        <item.icon className="size-5" />
        {item.title}
      </Link>
    </li>
  );
}

// Barra inferior del celular: Resumen, Transacciones, "+" (Nuevo movimiento en la pantalla
// actual), Calendario y "Más" (abre el menú lateral con el resto de los módulos).
export function MobileBottomNav() {
  const pathname = usePathname();
  const { openMobile, setOpenMobile } = useSidebar();
  const [loading, setLoading] = useState(false);
  // `nonce` vuelve a montar el formulario en cada apertura para que arranque limpio.
  const [form, setForm] = useState<{ data: TransactionFormData; open: boolean; nonce: number } | null>(null);
  const setFormOpen = useCallback((open: boolean) => setForm((prev) => prev && { ...prev, open }), []);

  // Pide cuentas, categorías y motivos al tocar (siempre frescos) y recién ahí abre el formulario.
  async function openNewTransaction() {
    if (loading) return;
    setLoading(true);
    try {
      const data = await getTransactionFormData();
      setForm((prev) => ({ data, open: true, nonce: (prev?.nonce ?? 0) + 1 }));
    } catch {
      // Sin conexión o sesión vencida: el botón vuelve a quedar disponible para reintentar.
    } finally {
      setLoading(false);
    }
  }

  const tabActive = [...LEFT_TABS, ...RIGHT_TABS].some((item) => isActive(pathname, item.url));

  return (
    <>
      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid h-14 grid-cols-5">
          {LEFT_TABS.map((item) => (
            <Tab key={item.url} item={item} active={isActive(pathname, item.url)} />
          ))}
          <li className="flex items-center justify-center">
            <button
              type="button"
              onClick={openNewTransaction}
              disabled={loading}
              aria-label="Nuevo movimiento"
              className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 disabled:opacity-80"
            >
              {loading ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-6" />}
            </button>
          </li>
          {RIGHT_TABS.map((item) => (
            <Tab key={item.url} item={item} active={isActive(pathname, item.url)} />
          ))}
          <li>
            {/* Activa en los módulos que no tienen pestaña propia (Tarjetas, Cuentas…). */}
            <button
              type="button"
              onClick={() => setOpenMobile(true)}
              aria-expanded={openMobile}
              className={cn(CELL_CLASS, tabActive ? "text-muted-foreground" : "text-primary")}
            >
              <Menu className="size-5" />
              Más
            </button>
          </li>
        </ul>
      </nav>

      {form && (
        <TransactionFormDialog key={form.nonce} open={form.open} onOpenChange={setFormOpen} {...form.data} />
      )}
    </>
  );
}
