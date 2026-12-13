"use client";
// Mapa de pontos (locais de votação, bairros ou zonas) com MapLibre e base OpenFreeMap.
// Cada ponto recebe raio e cor já calculados; o mapa só desenha, mostra dica ao passar o mouse e avisa o clique.
import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MLMap, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export interface Ponto { chave: string; lat: number; lon: number; raio: number; cor: string; dica: string; destaque?: boolean }

const ESTILO = "https://tiles.openfreemap.org/styles/positron";
// Sem acesso ao mapa de fundo (rede bloqueada), os pontos continuam aparecendo sobre um fundo liso.
const LISO = { version: 8 as const, sources: {}, layers: [{ id: "fundo", type: "background" as const, paint: { "background-color": "#eef2f6" } }] };
async function estilo() {
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 6000);
    const r = await fetch(ESTILO, { signal: c.signal });
    clearTimeout(t);
    if (r.ok) return await r.json();
  } catch { /* usa o fundo liso */ }
  return LISO;
}

export default function Mapa({ pontos, enquadrar, focar, selecionado, onSelecionar, legenda }: {
  pontos: Ponto[];
  /** muda quando o mapa deve reenquadrar (ex.: troca de cidade ou de nível) */
  enquadrar: string;
  /** chaves dos pontos para enquadrar (padrão: todos) */
  focar?: string[];
  selecionado?: string | null;
  onSelecionar?: (chave: string) => void;
  legenda?: React.ReactNode;
}) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<MLMap | null>(null);
  const pronto = useRef(false);
  const cb = useRef(onSelecionar);
  cb.current = onSelecionar;
  const ultimoEnq = useRef("");
  const pendente = useRef<(() => void) | null>(null);
  const enquadre = useRef<maplibregl.LngLatBounds | null>(null);

  const geo = (): GeoJSON.FeatureCollection => ({
    type: "FeatureCollection",
    features: pontos.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
      properties: { chave: p.chave, raio: p.raio, cor: p.cor, dica: p.dica, sel: p.chave === selecionado ? 1 : 0 },
    })),
  });

  useEffect(() => {
    if (!div.current) return;
    let vivo = true, limpar = () => {};
    estilo().then((st) => {
    if (!vivo || !div.current) return;
    const m = new maplibregl.Map({ container: div.current, style: st, center: [-47.9, -15.8], zoom: 3, attributionControl: { compact: true } });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, maxWidth: "280px" });
    m.on("load", () => {
      m.addSource("pts", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({
        id: "pts", type: "circle", source: "pts",
        paint: {
          "circle-radius": ["get", "raio"],
          "circle-color": ["get", "cor"],
          "circle-opacity": 0.85,
          "circle-stroke-color": ["case", ["==", ["get", "sel"], 1], "#050D1F", "#ffffff"],
          "circle-stroke-width": ["case", ["==", ["get", "sel"], 1], 3, 1.5],
        },
      });
      m.on("mousemove", "pts", (e: MapLayerMouseEvent) => {
        m.getCanvas().style.cursor = "pointer";
        const f = e.features?.[0];
        if (f) pop.setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).setHTML(String(f.properties.dica)).addTo(m);
      });
      m.on("mouseleave", "pts", () => { m.getCanvas().style.cursor = ""; pop.remove(); });
      m.on("click", "pts", (e: MapLayerMouseEvent) => { const f = e.features?.[0]; if (f) cb.current?.(String(f.properties.chave)); });
      pronto.current = true;
      pendente.current?.();
      pendente.current = null;
    });
    mapa.current = m;
    // reenquadra quando o tamanho muda (o mapa pode nascer antes do layout final)
    const ro = new ResizeObserver(() => { m.resize(); if (enquadre.current) m.fitBounds(enquadre.current, { padding: 40, duration: 0, maxZoom: 15 }); });
    ro.observe(div.current);
    limpar = () => { ro.disconnect(); m.remove(); };
    });
    return () => { vivo = false; limpar(); mapa.current = null; pronto.current = false; };
  }, []);

  useEffect(() => {
    const aplicar = () => {
      const m = mapa.current;
      if (!m) return;
      (m.getSource("pts") as GeoJSONSource | undefined)?.setData(geo());
      if (ultimoEnq.current !== enquadrar && pontos.length) {
        ultimoEnq.current = enquadrar;
        const b = new maplibregl.LngLatBounds();
        const alvo = focar?.length ? pontos.filter((p) => focar.includes(p.chave)) : pontos;
        (alvo.length ? alvo : pontos).forEach((p) => b.extend([p.lon, p.lat]));
        enquadre.current = b;
        m.fitBounds(b, { padding: 40, duration: 400, maxZoom: 15 });
      }
    };
    if (pronto.current) aplicar();
    else pendente.current = aplicar;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pontos, enquadrar, selecionado]);

  return (
    <div className="relative h-full min-h-[22rem] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
      <div className="absolute inset-0"><div ref={div} className="h-full w-full" role="region" aria-label="Mapa dos locais de votação" /></div>
      {legenda && <div className="absolute bottom-3 left-3 rounded-xl bg-white/95 px-3 py-2 text-xs text-slate-700 shadow">{legenda}</div>}
    </div>
  );
}
