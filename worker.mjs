function isBackendPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/") ||
    pathname === "/lembrete" || pathname.startsWith("/lembrete/") ||
    pathname === "/docs" || pathname.startsWith("/docs/") ||
    pathname === "/redoc" || pathname === "/openapi.json";
}

async function proxyToApi(request, env) {
  const backendOrigin = (env.BACKEND_ORIGIN || "").trim().replace(/\/+$/, "");
  if (!backendOrigin) {
    return Response.json(
      { detail: "A API ainda não foi configurada. Defina BACKEND_ORIGIN no Worker." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let upstream;
  try {
    upstream = new URL(backendOrigin);
    if (upstream.protocol !== "https:") throw new Error("HTTPS obrigatório");
  } catch {
    return Response.json(
      { detail: "BACKEND_ORIGIN precisa ser uma URL HTTPS válida." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const incoming = new URL(request.url);
  upstream.pathname = `${upstream.pathname.replace(/\/$/, "")}${incoming.pathname}`;
  upstream.search = incoming.search;
  return fetch(new Request(upstream, request));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (isBackendPath(url.pathname)) return proxyToApi(request, env);

    // O FastAPI publica os arquivos em /static; o binding do Worker recebe
    // os mesmos arquivos no diretório raiz do pacote estático.
    if (url.pathname.startsWith("/static/")) {
      url.pathname = url.pathname.slice("/static".length);
      return env.ASSETS.fetch(new Request(url, request));
    }

    // Cada link público /{slug} abre o mesmo app cliente de página única.
    if (url.pathname === "/" || /^\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/i.test(url.pathname)) {
      url.pathname = "/";
      return env.ASSETS.fetch(new Request(url, request));
    }

    return env.ASSETS.fetch(request);
  },
};
