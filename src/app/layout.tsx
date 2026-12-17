import type { Metadata, Viewport } from "next";
import { Karla, Newsreader, Roboto_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const karla = Karla({
  variable: "--font-sans",
  subsets: ["latin"],
});

// Fuente variable: sin `weight` cubre todos los pesos. Pedir pesos fijos hace
// que Google devuelva URLs que Turbopack no sabe resolver.
const newsreader = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const robotoMono = Roboto_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://my-personal-financess-production.up.railway.app"),
  title: "Finanzas Personales",
  description: "Gestión de finanzas personales",
};

// `cover` deja que la página llegue hasta el borde y hace que env(safe-area-inset-*) informe
// la barra de gestos del sistema; así la barra inferior del celular se levanta solo donde hace falta.
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider
      afterSignOutUrl="/sign-in"
      appearance={{
        variables: {
          colorPrimary: "#0e6e63",
          borderRadius: "0.85rem",
        },
      }}
    >
      <html
        lang="es"
        className={`${karla.variable} ${newsreader.variable} ${robotoMono.variable} h-full antialiased`}
      >
        <body className="min-h-full flex flex-col">
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
