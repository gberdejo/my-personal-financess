import { UserButton } from "@clerk/nextjs";
import { AppSidebar } from "@/components/layout/app-sidebar";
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
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-4" />
            <div className="ml-auto">
              <UserButton />
            </div>
          </header>
          <main className="flex flex-1 flex-col gap-4 p-4">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </CreditCardsProvider>
  );
}
