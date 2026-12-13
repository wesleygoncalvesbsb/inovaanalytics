import { Suspense } from "react";
import Marca from "@/components/Marca";
import FormLogin from "./FormLogin";

export const metadata = { title: "Entrar" };

export default function Login() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-noite p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/40 blur-3xl" aria-hidden />
        <Marca claro />
        <div className="relative">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-[#8FB0FF]">Inteligência eleitoral</p>
          <h1 className="mb-4 text-4xl font-extrabold leading-tight">Saiba onde estão os seus votos e quem é o seu eleitor.</h1>
          <ul className="grid gap-2 text-white/85">
            <li>• Votos de 2024 por local de votação, bairro e zona</li>
            <li>• Força de cada candidato e partido em cada lugar</li>
            <li>• Perfil do eleitorado: gênero, idade e escolaridade</li>
          </ul>
        </div>
        <p className="relative text-xs text-white/60">Dados oficiais do TSE · Uma ferramenta da Inovação Política</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Marca /></div>
          <Suspense><FormLogin /></Suspense>
        </div>
      </section>
    </main>
  );
}
