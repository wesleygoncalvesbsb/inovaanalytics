import type { NextConfig } from "next";

const config: NextConfig = {
  // Os dados do TSE ficam em data/ e só saem pela rota /api/dados, depois do login.
  outputFileTracingIncludes: { "/api/dados/[slug]/[tipo]": ["./data/**/*"] },
  poweredByHeader: false,
};
export default config;
