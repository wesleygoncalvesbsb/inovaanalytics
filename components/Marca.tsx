export default function Marca({ claro = false }: { claro?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden><rect width="64" height="64" rx="14" fill="#0049db" /><circle cx="22" cy="40" r="6" fill="#fff" /><circle cx="34" cy="26" r="8" fill="#a9c2ff" /><circle cx="46" cy="42" r="5" fill="#fff" /><path d="M22 40 34 26 46 42" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>
      <span className={`text-lg font-extrabold tracking-tight ${claro ? "text-white" : "text-noite"}`}>Inova<span className="text-primary">Analytics</span></span>
    </span>
  );
}
