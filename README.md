# InovaAnalytics

Inteligência eleitoral da Inovação Política, com dados oficiais do TSE:

- **Mapa de votos**: onde cada candidato ou partido teve votos em 2024, por local de votação, bairro ou zona eleitoral. Mostra a votação e a *força* (parte dos votos válidos do lugar), quem foi mais votado em cada lugar e exporta CSV.
- **Perfil do eleitorado**: gênero, faixa etária, escolaridade e raça/cor (quando o TSE divulga) da cidade, de uma zona ou de um bairro, com mapa por local de votação e comparação com a média da cidade.

O acesso exige login e **liberação manual**: quem se cadastra fica em análise até um administrador liberar, escolhendo as cidades e, se quiser, a validade.

Stack: Next.js 15 (App Router) · Supabase (Auth + Postgres) · Vercel · MapLibre GL com base OpenFreeMap · Tailwind.

## 1. Dados do TSE (GitHub Actions)

`pipeline/extract.py` baixa do Portal de Dados Abertos do TSE, para as cidades de `pipeline/cidades.csv`:

| Arquivo do TSE | Uso |
|---|---|
| `votacao_secao_2024_<UF>.zip` | votos por seção (vereador e prefeito, 1º e 2º turno) |
| `eleitorado_local_votacao_<ano>.zip` | locais de votação, bairro e coordenadas |
| `perfil_eleitor_secao_<ATUAL ou ano>_<UF>.zip` | perfil do eleitorado por seção |
| `votacao_candidato_munzona_2024.zip` | nome de urna, partido e situação |

A ação **Dados do TSE** (`.github/workflows/dados-tse.yml`) roda quando o script ou a lista de cidades mudam, sob demanda (Actions → Dados do TSE → Run workflow, com opção de cidades e de parte) e todo dia 10 (só o perfil, que o TSE atualiza). O resultado vai para `data/` e é commitado pela própria ação. A primeira execução completa leva de 1 a 3 horas, por causa dos arquivos de São Paulo e do Rio.

Os arquivos de `data/` **não são públicos**: só saem pela rota `/api/dados/<cidade>/<tipo>`, que confere login, liberação e cidades do usuário.

Para incluir cidades, acrescente linhas em `pipeline/cidades.csv` (`slug,cd_municipio_tse,municipio,uf`; o código é o do TSE, não o do IBGE).

## 2. Supabase

1. Crie um projeto em supabase.com.
2. SQL Editor → cole e rode `supabase/schema.sql`.
3. Authentication → URL Configuration: *Site URL* = URL do app na Vercel; em *Redirect URLs* inclua `https://SEU-APP/auth/callback`.
4. Crie a sua conta pela tela "Pedir acesso" do app e, no SQL Editor, torne-se administrador:
   ```sql
   update public.perfis set papel = 'admin', liberado = true where email = 'seu@email.com';
   ```

## 3. Vercel

1. New Project → importe este repositório.
2. Variáveis de ambiente (ver `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`.
3. Deploy. Cada commit da ação de dados gera um novo deploy com os dados atualizados.

## Desenvolvimento local

```bash
npm install
cp .env.example .env.local   # preencha o Supabase, ou use o modo sem login abaixo
INOVAANALYTICS_DEV_SEM_LOGIN=1 npm run dev
```

`INOVAANALYTICS_DEV_SEM_LOGIN=1` só funciona fora de produção e entra como administrador, sem Supabase. `DATA_DIR` aponta para outra pasta de dados.

## Gestão de acessos

Em **Acessos** (só administradores): liberar ou bloquear, tornar administrador, limitar cidades (vazio = todas), definir validade e ver o uso dos últimos 30 dias. Um cliente não consegue alterar o próprio acesso (garantido no banco, por gatilho e RLS).
