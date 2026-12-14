"""InovaAnalytics: extrai do Portal de Dados Abertos do TSE os dados das cidades de pipeline/cidades.csv.

Saída em data/ (lida pelo app só depois do login, nunca servida como arquivo público):
  data/cidades.json                      índice das cidades e metadados da extração
  data/cidades/<slug>/votos-vereador.json  votos de 2024 por local de votação (candidatos e legendas)
  data/cidades/<slug>/votos-prefeito.json  idem, prefeito, 1º e 2º turno
  data/cidades/<slug>/perfil.json          perfil do eleitorado por local de votação (gênero, idade, escolaridade...)

Arquivos do TSE usados (um zip por UF, lidos em blocos e filtrados pelo município):
  votacao_secao_2024_<UF>.zip            votos por seção
  eleitorado_local_votacao_<ANO>.zip      seções, locais, bairro e coordenadas
  perfil_eleitor_secao_<ANO>_<UF>.zip     perfil do eleitorado por seção
  votacao_candidato_munzona_2024.zip      nome de urna, partido e situação dos candidatos

Uso: python pipeline/extract.py --cache /tmp/tse [--cidades salvador,recife] [--perfil ATUAL]
Formato compacto: listas posicionais (o app documenta cada posição em lib/tipos.ts).
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
import time
import traceback
import unicodedata
import urllib.request
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data"
BASE = "https://cdn.tse.jus.br/estatistica/sead/odsele"
CHUNK = 400_000
ERROS: list[str] = []


def log(*a):
    print(*a, flush=True)


def norm(s) -> str:
    s = unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", s).strip().upper()


def titulo(s: str) -> str:
    s = str(s or "").strip().title()
    for p in ("Da", "De", "Do", "Das", "Dos", "E"):
        s = re.sub(rf"(?<=\s){p}(?=\s)", p.lower(), s)
    return s


def situacao(s: str) -> str:
    s = str(s or "").strip().capitalize()
    return s.replace(" qp", " QP").replace(" média", " média").replace("#nulo#", "").replace("#ne#", "")


def download(url: str, dest: Path) -> Path | None:
    if dest.exists() and dest.stat().st_size > 0:
        log(f"[cache] {dest.name}")
        return dest
    for tentativa in range(1, 5):
        try:
            log(f"[download] {url} (tentativa {tentativa})")
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (InovaAnalytics pipeline)"})
            with urllib.request.urlopen(req, timeout=600) as r, open(dest, "wb") as f:
                while chunk := r.read(1 << 20):
                    f.write(chunk)
            log(f"[ok] {dest.name}: {dest.stat().st_size / 1e6:.1f} MB")
            return dest
        except urllib.error.HTTPError as e:  # noqa: PERF203
            log(f"[erro] {url}: HTTP {e.code}")
            dest.unlink(missing_ok=True)
            if e.code == 404:
                return None
        except Exception as e:  # noqa: BLE001
            log(f"[erro] {url}: {e}")
            dest.unlink(missing_ok=True)
        time.sleep(10 * tentativa)
    return None


def primeiro(cols, *nomes):
    for n in nomes:
        if n in cols:
            return n
    return None


def csv_do_zip(z: zipfile.ZipFile, uf: str | None = None) -> str | None:
    csvs = [n for n in z.namelist() if n.lower().endswith(".csv")]
    if uf:
        da_uf = [n for n in csvs if re.search(rf"_{uf}\.csv$", n, re.I)]
        if da_uf:
            return da_uf[0]
    br = [n for n in csvs if re.search(r"_BRASIL\.csv$", n, re.I)]
    if br:
        return br[0]
    return csvs[0] if len(csvs) == 1 else (csvs[0] if csvs else None)


def ler_filtrado(zpath: Path, uf: str | None, cds: set[str], usar: list[list[str]], extra_filtro=None) -> pd.DataFrame:
    """Lê o CSV do zip em blocos, mantendo só as linhas dos municípios pedidos.
    usar: lista de alternativas de nome por coluna desejada (fica a primeira que existir)."""
    with zipfile.ZipFile(zpath) as z:
        nome = csv_do_zip(z, uf)
        if not nome:
            raise RuntimeError(f"{zpath.name}: CSV não encontrado ({z.namelist()[:5]})")
        with z.open(nome) as f:
            cab = pd.read_csv(f, sep=";", encoding="latin-1", nrows=0).columns.tolist()
        cols = [c for alts in usar for c in [primeiro(cab, *alts)] if c]
        if "CD_MUNICIPIO" not in cols:
            cols.append("CD_MUNICIPIO")
        log(f"  {nome}: colunas usadas {cols}")
        partes = []
        with z.open(nome) as f:
            for bloco in pd.read_csv(f, sep=";", encoding="latin-1", dtype=str, keep_default_na=False,
                                     usecols=lambda c: c in cols, chunksize=CHUNK):
                # o cadastro de locais completa o código com zeros à esquerda (03018); os outros arquivos não (3018)
                bloco["CD_MUNICIPIO"] = bloco["CD_MUNICIPIO"].str.strip().str.lstrip("0")
                bloco = bloco[bloco["CD_MUNICIPIO"].isin({c.lstrip("0") for c in cds})]
                if extra_filtro is not None and not bloco.empty:
                    bloco = extra_filtro(bloco)
                if not bloco.empty:
                    partes.append(bloco)
    return pd.concat(partes, ignore_index=True) if partes else pd.DataFrame(columns=cols)


def num(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s.astype(str).str.replace(",", ".", regex=False), errors="coerce").fillna(0)


def coord(v) -> float | None:
    try:
        x = float(str(v).replace(",", "."))
    except ValueError:
        return None
    return None if x in (-1, 0) or abs(x) > 180 else round(x, 6)


# ---------------------------------------------------------------- locais de votação
def locais_da_uf(lz: Path, uf: str, cds: set[str]) -> pd.DataFrame:
    df = ler_filtrado(lz, uf, cds, [
        ["SG_UF"], ["NR_ZONA"], ["NR_SECAO"], ["NR_LOCAL_VOTACAO"], ["NM_LOCAL_VOTACAO"],
        ["DS_ENDERECO", "DS_ENDERECO_LOCAL_VOTACAO"], ["NM_BAIRRO", "NM_BAIRRO_LOCAL_VOTACAO"],
        ["NR_LATITUDE"], ["NR_LONGITUDE"], ["QT_ELEITOR_SECAO", "QT_ELEITOR", "QT_ELEITORES"], ["NR_TURNO"],
    ], extra_filtro=lambda b: b[b["SG_UF"] == uf] if "SG_UF" in b.columns else b)
    if "NR_TURNO" in df.columns:  # o arquivo de 2024 repete as seções no 2º turno
        df = df[df["NR_TURNO"].isin(["1", ""])]
    qt = primeiro(df.columns, "QT_ELEITOR_SECAO", "QT_ELEITOR", "QT_ELEITORES")
    df["Q"] = num(df[qt]) if qt else 0
    ren = {primeiro(df.columns, "DS_ENDERECO", "DS_ENDERECO_LOCAL_VOTACAO"): "END",
           primeiro(df.columns, "NM_BAIRRO", "NM_BAIRRO_LOCAL_VOTACAO"): "BAIRRO"}
    df = df.rename(columns={k: v for k, v in ren.items() if k})
    for c in ("END", "BAIRRO", "NR_LATITUDE", "NR_LONGITUDE", "NM_LOCAL_VOTACAO"):
        if c not in df.columns:
            df[c] = ""
    return df.drop_duplicates(["CD_MUNICIPIO", "NR_ZONA", "NR_SECAO"])


def tabela_locais(lm: pd.DataFrame) -> tuple[list, dict, dict]:
    """Uma linha por local (zona + número do local). Devolve (lista, índice por (zona, local), índice por (zona, seção))."""
    g = lm.groupby(["NR_ZONA", "NR_LOCAL_VOTACAO"], as_index=False).agg(
        nome=("NM_LOCAL_VOTACAO", "first"), end=("END", "first"), bairro=("BAIRRO", "first"),
        lat=("NR_LATITUDE", "first"), lon=("NR_LONGITUDE", "first"), eleitores=("Q", "sum"), secoes=("NR_SECAO", "nunique"))
    g = g.sort_values(["NR_ZONA", "NR_LOCAL_VOTACAO"], key=lambda s: pd.to_numeric(s, errors="coerce"))
    lista, idx = [], {}
    for i, r in enumerate(g.itertuples(index=False)):
        idx[(int(r.NR_ZONA), int(r.NR_LOCAL_VOTACAO))] = i
        bairro = titulo(r.bairro) if norm(r.bairro) not in ("", "#NULO#", "#NE#", "NAO INFORMADO") else ""
        # [zona, nº do local, nome, endereço, bairro, lat, lon, eleitores, seções]
        lista.append([int(r.NR_ZONA), int(r.NR_LOCAL_VOTACAO), titulo(r.nome), titulo(r.end), bairro,
                      coord(r.lat), coord(r.lon), int(r.eleitores), int(r.secoes)])
    sec = {(int(z), int(s)): idx[(int(z), int(l))] for z, s, l in lm[["NR_ZONA", "NR_SECAO", "NR_LOCAL_VOTACAO"]].itertuples(index=False)}
    return lista, idx, sec


# ---------------------------------------------------------------- votos por seção
def candidatos_munzona(mz: Path, cds: set[str]) -> pd.DataFrame:
    df = ler_filtrado(mz, None, cds, [
        ["NR_TURNO"], ["DS_CARGO"], ["NR_CANDIDATO"], ["NM_URNA_CANDIDATO"], ["SG_PARTIDO"], ["NR_PARTIDO"],
        ["DS_SIT_TOT_TURNO"], ["QT_VOTOS_NOMINAIS_VALIDOS", "QT_VOTOS_NOMINAIS"], ["SQ_CANDIDATO"],
    ])
    v = primeiro(df.columns, "QT_VOTOS_NOMINAIS_VALIDOS", "QT_VOTOS_NOMINAIS")
    df["V"] = num(df[v])
    return df


def votos_cargo(vs: pd.DataFrame, cand: pd.DataFrame, cd: str, cargo: str, sec_idx: dict, loc_idx: dict, n_locais: int) -> dict | None:
    cargo_n = "VEREADOR" if cargo == "vereador" else "PREFEITO"
    out = {"turnos": {}}
    vm = vs[(vs["CD_MUNICIPIO"] == cd) & (vs["CARGO"] == cargo_n)]
    cm = cand[(cand["CD_MUNICIPIO"] == cd) & (cand["DS_CARGO"].map(norm) == cargo_n)]
    partido_por_nr = {str(r.NR_PARTIDO): r.SG_PARTIDO for r in cm[["NR_PARTIDO", "SG_PARTIDO"]].drop_duplicates().itertuples(index=False)}
    sem_local = 0
    for turno, vt in vm.groupby("NR_TURNO"):
        ct = cm[cm["NR_TURNO"] == turno]
        info = (ct.groupby("NR_CANDIDATO", as_index=False)
                .agg(nome=("NM_URNA_CANDIDATO", "first"), partido=("SG_PARTIDO", "first"), sit=("DS_SIT_TOT_TURNO", "first"), v=("V", "sum")))
        info_nr = {str(r.NR_CANDIDATO): r for r in info.itertuples(index=False)}

        def local_de(z, s, l):
            i = sec_idx.get((z, s))
            if i is None:
                i = loc_idx.get((z, l))
            return i

        vt = vt.copy()
        vt["L"] = [local_de(int(z), int(s), int(l or 0)) for z, s, l in vt[["NR_ZONA", "NR_SECAO", "NR_LOCAL_VOTACAO"]].itertuples(index=False)]
        sem_local += int(vt["L"].isna().sum())
        vt = vt.dropna(subset=["L"])
        vt["L"] = vt["L"].astype(int)
        g = vt.groupby(["NR_VOTAVEL", "L"])["Q"].sum().reset_index()
        cands, legendas, especiais = {}, {}, defaultdict(lambda: [0] * n_locais)
        tot_local = [0] * n_locais
        for nr, sub in g.groupby("NR_VOTAVEL"):
            pares = [[int(l), int(q)] for l, q in sub[["L", "Q"]].itertuples(index=False) if q > 0]
            if nr in ("95", "96", "97"):  # branco, nulo, anulado
                for l, q in pares:
                    especiais["brancos" if nr == "95" else "nulos"][l] += q
                continue
            for l, q in pares:
                tot_local[l] += q
            if nr not in info_nr and len(nr) == 2:  # voto de legenda (só existe em vereador)
                legendas[partido_por_nr.get(nr, nr)] = pares
            else:
                cands[nr] = pares
        lista = []
        for nr, pares in cands.items():
            r = info_nr.get(nr)
            tot = sum(q for _, q in pares)
            sit = situacao(r.sit) if r is not None else ""
            # votos dados a candidatura indeferida ou cassada: aparecem na seção, mas não entram nos válidos
            if r is not None and tot > 0 and float(r.v) == 0:
                for l, q in pares:
                    tot_local[l] -= q
                sit = (sit + " · " if sit else "") + "votos anulados"
            # [número, nome de urna, partido, votos, situação, [[local, votos], ...]]
            lista.append([int(nr), titulo(r.nome) if r is not None else f"Candidato {nr}", r.partido if r is not None else "",
                          tot, sit, pares])
        lista.sort(key=lambda x: -x[3])
        out["turnos"][str(turno)] = {
            "candidatos": lista,
            "legendas": [[p, sum(q for _, q in v), v] for p, v in sorted(legendas.items(), key=lambda kv: -sum(q for _, q in kv[1]))],
            "validos_local": tot_local,
            "brancos_local": especiais["brancos"],
            "nulos_local": especiais["nulos"],
        }
    if sem_local:
        ERROS.append(f"{cd} {cargo}: {sem_local} linhas sem local de votação")
    return out if out["turnos"] else None


def votacao_secao_uf(vz: Path, uf: str, cds: set[str]) -> pd.DataFrame:
    def filtro(b):
        cargo = b[primeiro(b.columns, "DS_CARGO")].map(norm)
        return b[cargo.isin(["VEREADOR", "PREFEITO"])]
    df = ler_filtrado(vz, uf, cds, [["NR_TURNO"], ["DS_CARGO"], ["NR_ZONA"], ["NR_SECAO"], ["NR_LOCAL_VOTACAO"],
                                    ["NR_VOTAVEL"], ["QT_VOTOS"]], extra_filtro=filtro)
    df["CARGO"] = df["DS_CARGO"].map(norm)
    df["Q"] = num(df["QT_VOTOS"]).astype(int)
    df["NR_VOTAVEL"] = df["NR_VOTAVEL"].astype(str).str.strip()
    if "NR_LOCAL_VOTACAO" not in df.columns:
        df["NR_LOCAL_VOTACAO"] = "0"
    return df.drop(columns=["DS_CARGO", "QT_VOTOS"])


# ---------------------------------------------------------------- perfil do eleitorado
IDADE = ["16 a 17", "18 a 24", "25 a 34", "35 a 44", "45 a 59", "60 a 69", "70 ou mais"]
ESCOLA = ["Até fundamental incompleto", "Fundamental completo", "Médio completo", "Superior (completo ou não)", "Não informado"]
GENERO = ["Feminino", "Masculino", "Não informado"]


def faixa_idade(s: str) -> int | None:
    m = re.match(r"\s*(\d+)", str(s))
    if not m:
        return None
    a = int(m.group(1))
    return 0 if a < 18 else 1 if a < 25 else 2 if a < 35 else 3 if a < 45 else 4 if a < 60 else 5 if a < 70 else 6


def grupo_escola(s: str) -> int:
    n = norm(s)
    if "SUPERIOR" in n:
        return 3
    if "MEDIO COMPLETO" in n:
        return 2
    if "FUNDAMENTAL COMPLETO" in n or "MEDIO INCOMPLETO" in n:
        return 1
    if "ANALFABETO" in n or "LE E ESCREVE" in n or "FUNDAMENTAL INCOMPLETO" in n:
        return 0
    return 4


def grupo_genero(s: str) -> int:
    n = norm(s)
    return 0 if n.startswith("FEM") else 1 if n.startswith("MASC") else 2


def perfil_uf(pz: Path, uf: str, cds: set[str]) -> tuple[pd.DataFrame, list[str]]:
    df = ler_filtrado(pz, uf, cds, [["NR_ZONA"], ["NR_SECAO"], ["DS_GENERO"], ["DS_FAIXA_ETARIA"], ["DS_GRAU_ESCOLARIDADE"],
                                    ["DS_RACA_COR"], ["QT_ELEITORES_PERFIL", "QT_ELEITORES"], ["QT_ELEITORES_DEFICIENCIA"]])
    qc = primeiro(df.columns, "QT_ELEITORES_PERFIL", "QT_ELEITORES")
    df["Q"] = num(df[qc]).astype(int)
    df["G"] = df["DS_GENERO"].map(grupo_genero) if "DS_GENERO" in df.columns else 2
    df["I"] = df["DS_FAIXA_ETARIA"].map(faixa_idade) if "DS_FAIXA_ETARIA" in df.columns else None
    df["E"] = df["DS_GRAU_ESCOLARIDADE"].map(grupo_escola) if "DS_GRAU_ESCOLARIDADE" in df.columns else 4
    racas: list[str] = []
    if "DS_RACA_COR" in df.columns:
        df["R0"] = df["DS_RACA_COR"].map(lambda s: titulo(s) if norm(s) not in ("", "#NULO#", "#NE#", "NAO INFORMADO", "NAO DIVULGAVEL") else "Não informado")
        racas = sorted(df["R0"].unique().tolist(), key=lambda s: (s == "Não informado", s))
        df["R"] = df["R0"].map({r: i for i, r in enumerate(racas)})
    df["D"] = num(df["QT_ELEITORES_DEFICIENCIA"]).astype(int) if "QT_ELEITORES_DEFICIENCIA" in df.columns else 0
    return df, racas


def perfil_cidade(pm: pd.DataFrame, racas: list[str], sec_idx: dict, n: int) -> dict:
    pm = pm.copy()
    pm["L"] = [sec_idx.get((int(z), int(s))) for z, s in pm[["NR_ZONA", "NR_SECAO"]].itertuples(index=False)]
    sem = int(pm["L"].isna().sum())
    pm = pm.dropna(subset=["L"])
    pm["L"] = pm["L"].astype(int)
    vazio = lambda k: [[0] * k for _ in range(n)]  # noqa: E731
    g, i, e, r = vazio(3), vazio(len(IDADE)), vazio(len(ESCOLA)), vazio(len(racas))
    d = [0] * n
    for col, alvo in (("G", g), ("E", e)):
        for (l, k), q in pm.groupby(["L", col])["Q"].sum().items():
            alvo[int(l)][int(k)] += int(q)
    for (l, k), q in pm.dropna(subset=["I"]).groupby(["L", "I"])["Q"].sum().items():
        i[int(l)][int(k)] += int(q)
    if racas:
        for (l, k), q in pm.groupby(["L", "R"])["Q"].sum().items():
            r[int(l)][int(k)] += int(q)
    for l, q in pm.groupby("L")["D"].sum().items():
        d[int(l)] = int(q)
    # por local: [gênero[], idade[], escolaridade[], raça/cor[], eleitores com deficiência]
    return {"dims": {"genero": GENERO, "idade": IDADE, "escolaridade": ESCOLA, "raca": racas},
            "local": [[g[k], i[k], e[k], r[k] if racas else [], d[k]] for k in range(n)], "sem_local": sem}


# ---------------------------------------------------------------- principal
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="/tmp/tse")
    ap.add_argument("--cidades", default="")
    ap.add_argument("--perfil", default="ATUAL", help="ATUAL ou um ano (ex.: 2024)")
    ap.add_argument("--so", default="", help="votos, perfil ou vazio para os dois")
    a = ap.parse_args()
    cache = Path(a.cache)
    cache.mkdir(parents=True, exist_ok=True)

    with open(ROOT / "pipeline" / "cidades.csv", encoding="utf-8") as f:
        cidades = [r for r in csv.DictReader(f)]
    if a.cidades:
        pedidas = set(a.cidades.split(","))
        cidades = [c for c in cidades if c["slug"] in pedidas]
    por_uf: dict[str, list[dict]] = defaultdict(list)
    for c in cidades:
        por_uf[c["uf"]].append(c)

    indice_path = OUT / "cidades.json"
    indice = json.loads(indice_path.read_text("utf-8")) if indice_path.exists() else {"cidades": {}}
    indice.setdefault("cidades", {})
    fazer_votos = a.so in ("", "votos")
    fazer_perfil = a.so in ("", "perfil")

    mz = download(f"{BASE}/votacao_candidato_munzona/votacao_candidato_munzona_2024.zip", cache / "munzona_2024.zip") if fazer_votos else None
    lz24 = download(f"{BASE}/eleitorado_locais_votacao/eleitorado_local_votacao_2024.zip", cache / "locais_2024.zip")
    lzp = lz24
    ref_perfil = "2024"
    if fazer_perfil and a.perfil != "2024":
        lzp = download(f"{BASE}/eleitorado_locais_votacao/eleitorado_local_votacao_{a.perfil}.zip", cache / f"locais_{a.perfil}.zip") or lz24
        ref_perfil = a.perfil if lzp is not lz24 else "2024"
    cand = candidatos_munzona(mz, {c["cd_municipio_tse"].lstrip("0") for c in cidades}) if mz else None

    for uf, cs in sorted(por_uf.items()):
        cds = {c["cd_municipio_tse"].lstrip("0") for c in cs}
        log(f"=== {uf}: {', '.join(c['slug'] for c in cs)}")
        try:
            loc24 = locais_da_uf(lz24, uf, cds) if lz24 else None
            vs = None
            if fazer_votos and loc24 is not None:
                vz = download(f"{BASE}/votacao_secao/votacao_secao_2024_{uf}.zip", cache / f"votacao_secao_2024_{uf}.zip")
                vs = votacao_secao_uf(vz, uf, cds) if vz else None
                if vz:
                    vz.unlink(missing_ok=True)  # libera disco: os arquivos por seção são grandes
            pf = racas = locp = None
            if fazer_perfil:
                pz = download(f"{BASE}/perfil_eleitor_secao/perfil_eleitor_secao_{ref_perfil}_{uf}.zip",
                              cache / f"perfil_secao_{ref_perfil}_{uf}.zip")
                if pz is None and ref_perfil != "2024":
                    ERROS.append(f"{uf}: perfil {ref_perfil} indisponível, usando 2024")
                    pz = download(f"{BASE}/perfil_eleitor_secao/perfil_eleitor_secao_2024_{uf}.zip", cache / f"perfil_secao_2024_{uf}.zip")
                    locp = loc24
                if pz:
                    pf, racas = perfil_uf(pz, uf, cds)
                    pz.unlink(missing_ok=True)
                    if locp is None:
                        locp = locais_da_uf(lzp, uf, cds) if lzp is not lz24 else loc24

            for c in cs:
                slug, cd = c["slug"], c["cd_municipio_tse"].lstrip("0")
                pasta = OUT / "cidades" / slug
                pasta.mkdir(parents=True, exist_ok=True)
                meta = indice["cidades"].get(slug, {})
                meta.update({"nome": c["municipio"], "uf": uf, "cd_tse": cd})
                if vs is not None and cand is not None:
                    lm = loc24[loc24["CD_MUNICIPIO"] == cd]
                    locais, li, si = tabela_locais(lm)
                    for cargo in ("vereador", "prefeito"):
                        v = votos_cargo(vs, cand, cd, cargo, si, li, len(locais))
                        if v:
                            doc = {"cidade": slug, "cargo": cargo, "ano": 2024, "locais": locais, **v}
                            (pasta / f"votos-{cargo}.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), "utf-8")
                    meta["votos"] = {"ano": 2024, "locais": len(locais), "eleitores_2024": sum(x[7] for x in locais),
                                     "com_coordenadas": sum(1 for x in locais if x[5] is not None)}
                    log(f"  {slug}: votos ok ({len(locais)} locais)")
                if pf is not None and locp is not None:
                    lm = locp[locp["CD_MUNICIPIO"] == cd]
                    locais, li, si = tabela_locais(lm)
                    p = perfil_cidade(pf[pf["CD_MUNICIPIO"] == cd], racas or [], si, len(locais))
                    if p.pop("sem_local"):
                        ERROS.append(f"{slug} perfil: seções sem local")
                    doc = {"cidade": slug, "referencia": ref_perfil, "locais": locais, **p}
                    (pasta / "perfil.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), "utf-8")
                    meta["perfil"] = {"referencia": ref_perfil, "eleitores": sum(sum(x[0]) for x in p["local"]), "locais": len(locais)}
                    log(f"  {slug}: perfil ok ({meta['perfil']['eleitores']} eleitores)")
                indice["cidades"][slug] = meta
            del vs, pf
        except Exception:  # noqa: BLE001
            ERROS.append(f"{uf}: {traceback.format_exc(limit=2)}")
            log(ERROS[-1])

    indice["gerado_em"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    indice["fonte"] = "Tribunal Superior Eleitoral — Portal de Dados Abertos"
    indice["erros"] = ERROS
    indice["cidades"] = dict(sorted(indice["cidades"].items(), key=lambda kv: norm(kv[1].get("nome", kv[0]))))
    indice_path.write_text(json.dumps(indice, ensure_ascii=False, indent=1), "utf-8")
    log(f"fim: {len(indice['cidades'])} cidades, {len(ERROS)} avisos")
    for e in ERROS:
        log(" -", e)


if __name__ == "__main__":
    sys.exit(main())
