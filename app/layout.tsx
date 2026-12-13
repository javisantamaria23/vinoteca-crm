import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Vinoteca El Sarmiento · CRM",
  description: "CRM académico con datos inventados",
};

const NAV = [
  ["/contactos", "Clientes"],
  ["/segmentos", "Segmentos"],
  ["/calidad", "Calidad de datos"],
  ["/identidad", "Regla de identidad"],
  ["/normalizacion", "Normalización"],
  ["/catalogo", "Catálogo"],
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-white text-zinc-900">
        <header className="border-b border-zinc-200 bg-zinc-50">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-8 py-3 text-sm">
            <Link href="/" className="font-semibold text-rose-900">🍷 El Sarmiento · CRM</Link>
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="text-zinc-700 hover:text-zinc-950 hover:underline">{label}</Link>
            ))}
            <span className="ml-auto text-xs text-zinc-500">Datos inventados · proyecto académico</span>
          </nav>
        </header>
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
