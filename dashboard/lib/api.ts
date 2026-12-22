export const TOKEN_KEY = "token";

// every demo account has this PIN, set in the server's DemoService
export const DEMO_PIN = "1234";

const UNREACHABLE = "Can't reach the server. Check your connection and try again.";

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function hasToken() {
  return localStorage.getItem(TOKEN_KEY) !== null;
}

export function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

// replace() so Back doesn't return to the logged-in page
export function logout(to = "/login") {
  localStorage.removeItem(TOKEN_KEY);
  window.location.replace(to);
}

export function newIdempotencyKey() {
  return crypto.randomUUID();
}

type Options = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
};

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  // a 401 from /auth/ means wrong password, not expired session
  const isAuthCall = path.startsWith("/auth/");
  const method = options.method ?? "GET";

  const headers: Record<string, string> = {};
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && !isAuthCall) headers["Authorization"] = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // a request lost on the way never gets an answer, so give up and let them retry (same idempotency key)
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError(0, UNREACHABLE);
  }

  if (response.status === 401 && !isAuthCall) {
    logout(`/login?expired&next=${encodeURIComponent(window.location.pathname)}`);
    // never resolve so no error flashes before the redirect
    return new Promise<T>(() => {});
  }

  const isJson = response.headers.get("Content-Type")?.includes("json");
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    // a plain-text 5xx means the Next proxy can't reach payments-server
    const proxyFailed = !isJson && response.status >= 500;
    const message = proxyFailed ? UNREACHABLE : (data?.detail ?? `Request failed (HTTP ${response.status})`);
    throw new ApiError(response.status, message, data?.errors);
  }
  if (data === null && response.status !== 204) throw new ApiError(0, UNREACHABLE);

  return data as T;
}
