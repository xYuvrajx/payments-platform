export const TOKEN_KEY = "token";

// set in the server's DemoService
export const DEMO_PIN = "1234";

const UNREACHABLE = "Can't reach the server. Check your connection and try again.";
const STORAGE_BLOCKED = "This browser is blocking site storage, so you can't stay logged in. Allow it for this site and try again.";
const UNCONFIRMED = "No answer from the server. Try again with the same details and it won't go through twice.";

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

// localStorage throws when the browser blocks site data
function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    throw new ApiError(0, STORAGE_BLOCKED);
  }
}

export function hasToken() {
  try {
    return readToken() !== null;
  } catch {
    return false;
  }
}

export function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

// Back doesn't return to the logged-in page
export function logout(to = "/login") {
  localStorage.removeItem(TOKEN_KEY);
  window.location.replace(to);
}

export function newIdempotencyKey() {
  return crypto.randomUUID();
}

// the same request on the same page keeps its key until it succeeds, even after a refresh
export async function postOnce<T>(path: string, body: unknown, request = body): Promise<T> {
  const slot = `retry:${window.location.pathname} ${path} ${JSON.stringify(request)}`;
  const idempotencyKey = sessionStorage.getItem(slot) ?? newIdempotencyKey();
  sessionStorage.setItem(slot, idempotencyKey);
  const data = await api<T>(path, { method: "POST", body, idempotencyKey });
  sessionStorage.removeItem(slot);
  return data;
}

// coming back to a form later is a new payment, not a retry
export function forgetRetries(pathname: string) {
  for (const slot of Object.keys(sessionStorage)) {
    if (slot.startsWith("retry:") && !slot.startsWith(`retry:${pathname} `)) sessionStorage.removeItem(slot);
  }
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
  const noAnswer = options.idempotencyKey ? UNCONFIRMED : UNREACHABLE;

  const headers: Record<string, string> = {};
  const token = readToken();
  if (token && !isAuthCall) headers["Authorization"] = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // a lost request never gets an answer; the retry has the same idempotency key
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError(0, noAnswer);
  }

  if (response.status === 401 && !isAuthCall) {
    // the server also answers 401 to an address it rejects, like /pay/abc: /me tells if the login is over
    if (path !== "/me") {
      await api("/me");
      throw new ApiError(404, "Not found");
    }
    logout(`/login?expired&next=${encodeURIComponent(window.location.pathname)}`);
    // no error flashes before the redirect
    return new Promise<T>(() => {});
  }

  const isJson = response.headers.get("Content-Type")?.includes("json");
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    // a plain-text 5xx means the Next proxy can't reach payments-server
    const proxyFailed = !isJson && response.status >= 500;
    const message = proxyFailed ? noAnswer : (data?.detail ?? `Request failed (HTTP ${response.status})`);
    throw new ApiError(response.status, message, data?.errors);
  }
  if (data === null && response.status !== 204) throw new ApiError(0, noAnswer);

  return data as T;
}
