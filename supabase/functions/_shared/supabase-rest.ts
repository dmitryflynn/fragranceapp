// Minimal PostgREST + Auth client used by the edge functions.
//
// The hosted edge runtime starts workers with --no-remote, so importing
// @supabase/supabase-js from esm.sh fails at boot. This module implements the
// small surface the functions use, on top of fetch, and is bundled in at
// deploy time. It is deliberately dependency-free and typed loosely.

// deno-lint-ignore-file no-explicit-any

export type ClientOptions = {
  global?: { headers?: Record<string, string> };
  auth?: { persistSession?: boolean; autoRefreshToken?: boolean };
};

export type QueryResult<T = any> = {
  data: T | null;
  error: { message: string; code?: string; details?: string; hint?: string } | null;
  count?: number | null;
  status?: number;
};

function parseError(status: number, body: string) {
  try {
    const parsed = JSON.parse(body);
    return {
      message: typeof parsed.message === 'string' ? parsed.message : `Request failed with ${status}`,
      code: typeof parsed.code === 'string' ? parsed.code : undefined,
      details: typeof parsed.details === 'string' ? parsed.details : undefined,
      hint: typeof parsed.hint === 'string' ? parsed.hint : undefined,
    };
  } catch {
    return { message: body.slice(0, 200) || `Request failed with ${status}` };
  }
}

function countFromContentRange(value: string | null): number | null {
  if (!value) return null;
  const match = /\/(\d+)$/.exec(value);
  return match ? Number(match[1]) : null;
}

class QueryBuilder implements PromiseLike<QueryResult> {
  private method = 'GET';
  private params = new URLSearchParams();
  private body: unknown;
  private prefer: string[] = [];
  private accept: string | null = null;
  private head = false;
  private maybe = false;

  constructor(private client: RestClient, private table: string) {}

  select(columns = '*', options: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean } = {}) {
    this.params.set('select', columns);
    if (options.count) this.prefer.push(`count=${options.count}`);
    if (options.head) this.head = true;
    return this;
  }

  eq(column: string, value: unknown) {
    this.params.append(column, `eq.${String(value)}`);
    return this;
  }

  is(column: string, value: null | boolean) {
    this.params.append(column, `is.${value === null ? 'null' : String(value)}`);
    return this;
  }

  limit(count: number) {
    this.params.set('limit', String(count));
    return this;
  }

  insert(values: unknown) {
    this.method = 'POST';
    this.body = values;
    this.prefer.push('return=representation');
    return this;
  }

  update(values: unknown) {
    this.method = 'PATCH';
    this.body = values;
    this.prefer.push('return=representation');
    return this;
  }

  delete() {
    this.method = 'DELETE';
    this.prefer.push('return=representation');
    return this;
  }

  upsert(values: unknown, options: { onConflict?: string } = {}) {
    this.method = 'POST';
    this.body = values;
    this.prefer.push('return=representation', 'resolution=merge-duplicates');
    if (options.onConflict) this.params.set('on_conflict', options.onConflict);
    return this;
  }

  single() {
    this.accept = 'application/vnd.pgrst.object+json';
    if (!this.prefer.includes('return=representation')) this.prefer.push('return=representation');
    return this;
  }

  maybeSingle() {
    this.maybe = true;
    return this.single();
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<QueryResult> {
    const url = new URL(`${this.client.restUrl}/${this.table}`);
    this.params.forEach((value, key) => url.searchParams.append(key, value));

    const headers: Record<string, string> = { ...this.client.headers };
    if (this.method !== 'GET') headers['Content-Type'] = 'application/json';
    if (this.prefer.length) headers.Prefer = this.prefer.join(',');
    if (this.accept) headers.Accept = this.accept;

    try {
      const response = await fetch(url.toString(), {
        method: this.head ? 'HEAD' : this.method,
        headers,
        body: this.body === undefined ? undefined : JSON.stringify(this.body),
      });
      const count = countFromContentRange(response.headers.get('content-range'));
      if (response.status === 204) return { data: null, error: null, count, status: 204 };
      const text = await response.text();
      if (!response.ok) {
        if (this.accept && response.status === 406 && this.maybe) {
          return { data: null, error: null, count, status: 406 };
        }
        return { data: null, error: parseError(response.status, text), count, status: response.status };
      }
      return {
        data: text ? JSON.parse(text) : null,
        error: null,
        count,
        status: response.status,
      };
    } catch (error) {
      return {
        data: null,
        error: { message: error instanceof Error ? error.message : 'Network request failed' },
        count: null,
      };
    }
  }
}

class RestClient {
  readonly restUrl: string;
  readonly authUrl: string;
  readonly headers: Record<string, string>;

  constructor(private baseUrl: string, apiKey: string, options: ClientOptions = {}) {
    this.restUrl = `${baseUrl}/rest/v1`;
    this.authUrl = `${baseUrl}/auth/v1`;
    this.headers = {
      apikey: apiKey,
      Authorization: `Bearer ${apiKey}`,
      ...(options.global?.headers ?? {}),
    };
  }

  from(table: string) {
    return new QueryBuilder(this, table);
  }

  async rpc(name: string, args: Record<string, unknown> = {}): Promise<QueryResult> {
    try {
      const response = await fetch(`${this.restUrl}/rpc/${name}`, {
        method: 'POST',
        headers: { ...this.headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
      const text = await response.text();
      if (!response.ok) {
        return { data: null, error: parseError(response.status, text), status: response.status };
      }
      return { data: text ? JSON.parse(text) : null, error: null, status: response.status };
    } catch (error) {
      return {
        data: null,
        error: { message: error instanceof Error ? error.message : 'Network request failed' },
      };
    }
  }

  readonly auth = {
    getUser: async (): Promise<QueryResult<{ user: any }>> => {
      try {
        const response = await fetch(`${this.authUrl}/user`, { headers: this.headers });
        const text = await response.text();
        if (!response.ok) {
          return { data: null, error: parseError(response.status, text), status: response.status };
        }
        return { data: { user: JSON.parse(text) }, error: null, status: response.status };
      } catch (error) {
        return {
          data: null,
          error: { message: error instanceof Error ? error.message : 'Network request failed' },
        };
      }
    },
    admin: {
      deleteUser: async (id: string): Promise<QueryResult> => {
        try {
          const response = await fetch(`${this.authUrl}/admin/users/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: this.headers,
          });
          const text = await response.text();
          if (!response.ok) {
            return { data: null, error: parseError(response.status, text), status: response.status };
          }
          return { data: text ? JSON.parse(text) : null, error: null, status: response.status };
        } catch (error) {
          return {
            data: null,
            error: { message: error instanceof Error ? error.message : 'Network request failed' },
          };
        }
      },
    },
  };
}

export function createClient(url: string, apiKey: string, options: ClientOptions = {}) {
  return new RestClient(url.replace(/\/+$/, ''), apiKey, options);
}
