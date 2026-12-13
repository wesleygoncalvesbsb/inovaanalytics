import Link from "next/link";
import { LogOut, ShieldCheck } from "lucide-react";
import Marca from "@/components/Marca";
import { exigirAcesso } from "@/lib/acesso";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const p = await exigirAcesso();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
          <Link href="/" aria-label="InovaAnalytics, início"><Marca /></Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/" className="rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100">Cidades</Link>
            {p.papel === "admin" && <Link href="/admin" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100"><ShieldCheck className="h-4 w-4" /> Acessos</Link>}
            <span className="mx-2 hidden max-w-[14rem] truncate text-slate-500 md:inline" title={p.email}>{p.nome || p.email}</span>
            <form action="/auth/sair" method="post"><button className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100" aria-label="Sair"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Sair</span></button></form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-500">Dados oficiais do Tribunal Superior Eleitoral (Portal de Dados Abertos). InovaAnalytics é uma ferramenta da <a href="https://inovacaopolitica.com.br" className="underline">Inovação Política</a>.</footer>
    </div>
  );
}
