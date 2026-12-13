import { redirect } from "next/navigation";
import { exigirAcesso, semLogin, type Perfil } from "@/lib/acesso";
import { supabaseServidor } from "@/lib/supabase/server";
import { indice } from "@/lib/dados";
import LinhaAcesso from "./LinhaAcesso";

export const metadata = { title: "Acessos" };

export default async function Admin() {
  const eu = await exigirAcesso();
  if (eu.papel !== "admin") redirect("/");
  const ix = await indice();
  const cidades = Object.entries(ix.cidades).map(([slug, c]) => ({ slug, nome: c.nome }));
  let perfis: Perfil[] = [];
  let usos: Record<string, { n: number; ultimo: string }> = {};
  if (!semLogin()) {
    const sb = await supabaseServidor();
    const { data } = await sb.from("perfis").select("*").order("liberado").order("criado_em", { ascending: false });
    perfis = (data as Perfil[]) ?? [];
    const desde = new Date(Date.now() - 30 * 864e5).toISOString();
    const { data: ac } = await sb.from("acessos").select("usuario, criado_em").gte("criado_em", desde).limit(5000);
    for (const a of ac ?? []) {
      const u = (usos[a.usuario] ??= { n: 0, ultimo: a.criado_em });
      u.n++; if (a.criado_em > u.ultimo) u.ultimo = a.criado_em;
    }
  } else {
    perfis = [eu, { ...eu, id: "exemplo", email: "cliente@campanha.com.br", nome: "Cliente de exemplo", organizacao: "Campanha X", liberado: false, papel: "cliente", cidades: ["salvador"] }];
  }
  const pendentes = perfis.filter((p) => !p.liberado).length;
  return (
    <div>
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">Acessos</h1>
      <p className="mb-6 text-slate-600">{pendentes ? <><strong>{pendentes}</strong> {pendentes === 1 ? "pedido aguarda" : "pedidos aguardam"} liberação.</> : "Nenhum pedido pendente."} Defina as cidades de cada cliente (vazio = todas) e, se quiser, a data de validade.</p>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[60rem] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-600">
            <tr><th className="px-4 py-3">Usuário</th><th className="px-4 py-3">Liberado</th><th className="px-4 py-3">Papel</th><th className="px-4 py-3">Cidades</th><th className="px-4 py-3">Validade</th><th className="px-4 py-3">Uso (30 dias)</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody>
            {perfis.map((p) => <LinhaAcesso key={p.id} p={p} cidades={cidades} uso={usos[p.id]} eu={p.id === eu.id} />)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
