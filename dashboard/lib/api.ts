export const TOKEN_KEY = "token";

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

// replace() keeps the logged-in page out of history, so Back doesn't bounce off the login page.
// After an expired session, logging in again brings the person back to the page they were on
export function logout(reason?: "expired") {
  localStorage.removeItem(TOKEN_KEY);
  const next = encodeURIComponent(window.location.pathname);
  window.location.replace(reason ? `/login?expired&next=${next}` : "/login");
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
  // Login answers 401 for a wrong password; that must show as an error, not log you out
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
    });
  } catch {
    throw new ApiError(0, UNREACHABLE);
  }

  if (response.status === 401 && !isAuthCall) {
    logout("expired");
    // The browser is already leaving for the login page; an error here would only flash on this one
    return new Promise<T>(() => {});
  }

  const isJson = response.headers.get("Content-Type")?.includes("json");
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    // A plain-text 5xx comes from the dashboard's proxy when payments-server is down
    const proxyFailed = !isJson && response.status >= 500;
    const message = proxyFailed ? UNREACHABLE : (data?.detail ?? `Request failed (HTTP ${response.status})`);
    throw new ApiError(response.status, message, data?.errors);
  }
  if (data === null && response.status !== 204) throw new ApiError(0, UNREACHABLE);

  return data as T;
}
