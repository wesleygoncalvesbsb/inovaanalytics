import Link from "next/link";
export default function NaoEncontrado() {
  return <main className="grid min-h-[60vh] place-items-center p-6 text-center"><div><h1 className="mb-2 text-2xl font-bold">Página não encontrada</h1><p className="mb-4 text-slate-600">A cidade não existe ou não está no seu acesso.</p><Link href="/" className="font-semibold text-primary">Voltar às cidades</Link></div></main>;
}
