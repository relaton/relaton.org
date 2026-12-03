import { handleRequest, type AssetFetcher } from "./handler";

interface Env {
  ASSETS: AssetFetcher;
  CF_VERSION_METADATA?: { id: string };
}

interface WaitUntilContext {
  waitUntil(promise: Promise<unknown>): void;
}

function edgeCache(): Cache | null {
  const storage = (globalThis as { caches?: { default?: Cache } }).caches;
  return storage?.default ?? null;
}

export function edgeCacheKey(request: Request, deployId: string | null): Request {
  const url = new URL(request.url);
  return new Request(`${url.origin}${url.pathname}?deploy=${encodeURIComponent(deployId ?? "unknown")}`);
}

export default {
  async fetch(request: Request, env: Env, context: WaitUntilContext): Promise<Response> {
    const cache = request.method === "GET" ? edgeCache() : null;
    const cacheKey = edgeCacheKey(request, env.CF_VERSION_METADATA?.id ?? null);
    const cached = await cache?.match(cacheKey);
    if (cached) return cached;

    const response = await handleRequest(request, { api: fetch, assets: env.ASSETS });
    const isPublic = response.headers.get("cache-control")?.startsWith("public") ?? false;
    if (cache && isPublic && response.status !== 404) {
      context.waitUntil(cache.put(cacheKey, response.clone()));
    }
    return response;
  },
};
