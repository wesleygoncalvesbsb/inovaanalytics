import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "InovaAnalytics · Inteligência eleitoral", template: "%s · InovaAnalytics" },
  description: "Mapa de votos por local, bairro e zona e perfil do eleitorado, com dados oficiais do TSE. Uma ferramenta da Inovação Política.",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
