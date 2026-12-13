import { NextResponse } from "next/server";
import { exigirAcessoApi } from "@/lib/acesso-api";
import { arquivo, TIPOS, type TipoDado } from "@/lib/dados";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; tipo: string }> }) {
  const { slug, tipo } = await params;
  if (!TIPOS.includes(tipo as TipoDado)) return NextResponse.json({ erro: "tipo inválido" }, { status: 400 });
  const r = await exigirAcessoApi(slug, tipo);
  if (r) return r;
  const txt = await arquivo(slug, tipo as TipoDado);
  if (!txt) return NextResponse.json({ erro: "sem dados" }, { status: 404 });
  return new NextResponse(txt, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=3600" } });
}
