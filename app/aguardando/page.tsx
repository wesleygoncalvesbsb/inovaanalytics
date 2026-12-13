import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import Marca from "@/components/Marca";
import { perfilAtual, vencido } from "@/lib/acesso";

export const metadata = { title: "Acesso em análise" };
export const dynamic = "force-dynamic";

export default async function Aguardando() {
  const p = await perfilAtual();
  if (!p) redirect("/login");
  const expirou = p.liberado && vencido(p);
  if (p.liberado && !expirou) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mb-6 flex justify-center"><Marca /></div>
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-amber-100 text-amber-700"><Clock className="h-6 w-6" /></span>
        <h1 className="mb-2 text-xl font-bold">{expirou ? "O seu acesso expirou" : "Acesso em análise"}</h1>
        <p className="mb-6 text-sm text-slate-600">
          {expirou ? "O período do seu acesso terminou. Fale com a Inovação Política para renovar." : <>Recebemos o cadastro de <strong>{p.email}</strong>. A nossa equipe libera o acesso em breve.</>}
        </p>
        <div className="grid gap-2">
          <a href={`https://wa.me/5561992050028?text=${encodeURIComponent(`Olá! Quero ${expirou ? "renovar" : "liberar"} o meu acesso ao InovaAnalytics (${p.email}).`)}`} className="rounded-xl bg-primary px-4 py-3 font-semibold text-white hover:bg-primary-700">Falar com a equipe no WhatsApp</a>
          <form action="/auth/sair" method="post"><button className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Sair</button></form>
        </div>
      </div>
    </main>
  );
}
