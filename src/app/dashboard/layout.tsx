import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { Landmark } from "lucide-react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { CreditCardsProvider } from "@/components/finance/cards/credit-cards-context";
import { getCreditCardOptions, getLastExchangeRate } from "@/features/cards/queries";
import { getMarketRate } from "@/lib/exchange-rate";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Para el selector "¿Con qué tarjeta?" de los formularios de gasto.
  const [cards, lastExchangeRate, marketRate] = await Promise.all([
    getCreditCardOptions(),
    getLastExchangeRate(),
    getMarketRate(),
  ]);

  return (
    <CreditCardsProvider cards={cards} lastExchangeRate={lastExchangeRate} marketRate={marketRate}>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            {/* En el celular el menú se abre desde "Más" de la barra inferior: arriba va el nombre. */}
            <SidebarTrigger className="hidden md:inline-flex" />
            <Separator orientation="vertical" className="hidden h-4 md:block" />
            <Link href="/dashboard" className="flex items-center gap-2 md:hidden">
              <Landmark className="size-5 text-primary" />
              <span className="font-heading text-[15px] font-medium italic">Finanzas Personales</span>
            </Link>
            <div className="ml-auto">
              <UserButton />
            </div>
          </header>
          {/* Abajo reserva el alto de la barra inferior del celular. */}
          <main className="flex flex-1 flex-col gap-4 p-4 pb-[calc(var(--mobile-nav-h)+1rem)] md:pb-4">{children}</main>
        </SidebarInset>
        <MobileBottomNav />
      </SidebarProvider>
    </CreditCardsProvider>
  );
}
