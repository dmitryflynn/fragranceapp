// Shared HTTP helpers for Supabase Edge Functions. No platform secret is ever
// returned to a client, and personalized responses are not cacheable.

export type CorsResult =
  | { ok: true; headers: Record<string, string> }
  | { ok: false };

const DEFAULT_ORIGINS = ['http://localhost:8087', 'http://127.0.0.1:8087'];

export function cors(request: Request, configured: string | undefined): CorsResult {
  const origin = request.headers.get('Origin');
  const allowed = (configured ?? DEFAULT_ORIGINS.join(','))
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (origin && !allowed.includes(origin)) return { ok: false };

  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return { ok: true, headers };
}

export function json(
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export async function readJson(request: Request, maxBytes = 65536): Promise<any> {
  const declared = Number(request.headers.get('Content-Length') ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new HttpError(413, 'Request body is too large');
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new HttpError(413, 'Request body is too large');
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Request body must be JSON');
  }
}

export function errorResponse(error: unknown, headers: Record<string, string>): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status, headers);
  console.error(JSON.stringify({
    level: 'error',
    event: 'unhandled_error',
    message: error instanceof Error ? error.message : String(error),
  }));
  return json({ error: 'Internal server error' }, 500, headers);
}

export function log(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level: 'info', event, ...fields }));
}

export function preflight(headers: Record<string, string>): Response {
  return new Response(null, { status: 204, headers });
}

export function timingSafeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}
