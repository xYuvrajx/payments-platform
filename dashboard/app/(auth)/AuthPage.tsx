"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import EarlyPress from "@/app/(landing)/EarlyPress";
import Badge from "@/components/Badge";
import DemoButton from "@/components/DemoButton";
import FieldError from "@/components/FieldError";
import LedgerSheet from "@/components/LedgerSheet";
import Logo from "@/components/Logo";
import PinInput from "@/components/PinInput";
import { api, ApiError, hasToken, saveToken } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import PasswordInput from "./PasswordInput";
import styles from "./AuthPage.module.css";

type Mode = "login" | "signup";
type Kind = "personal" | "business";

type Props = {
  mode: Mode;
  wanted?: string | string[];
  expired: boolean;
};

export default function AuthPage({ mode, wanted, expired }: Props) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("personal");
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [typedHandle, setTypedHandle] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [showExpired, setShowExpired] = useState(expired);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const isLogin = mode === "login";
  const isBusiness = !isLogin && kind === "business";
  // follows the name until they type their own
  const upiHandle = typedHandle ?? suggestHandle(isBusiness ? businessName : name);
  const next = safePath(wanted);
  const payLink = next?.startsWith("/pay/") ?? false;
  const ended = payLink ? "Your session has ended. Log in again to pay this request." : "Your session has ended. Log in again, or start a new demo.";
  const message = showExpired ? ended : payLink ? (isLogin ? "Log in with a personal account to pay this request." : "Create a wallet to pay this request.") : "";
  const otherPage = (isLogin ? "/signup" : "/login") + (next ? `?next=${encodeURIComponent(next)}` : "");

  useEffect(() => {
    if (hasToken()) router.replace(next ?? "/home");
  }, [router, next]);

  // the fields can be filled in before React is ready
  useEffect(() => {
    const typed = Array.from(form.current?.querySelectorAll<HTMLInputElement>("input:not([type=radio])") ?? [], (input) => input.value);
    if (!isLogin) setName(typed.shift() ?? "");
    const [email = "", password = "", handle, pin = ""] = typed;
    setEmail(email);
    setPassword(password);
    setTypedHandle(handle?.toLowerCase() || null);
    setPin(pin.replace(/\D/g, ""));
  }, [isLogin]);

  // on touch screens this would open the keyboard over the page
  useEffect(() => {
    const typing = document.activeElement instanceof HTMLInputElement;
    if (!typing && matchMedia("(pointer: fine)").matches) form.current?.querySelector<HTMLInputElement>("input:not([type=radio])")?.focus();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setShowExpired(false);
    setError("");
    setFieldErrors({});

    // stay busy on success so it can't be sent twice
    try {
      const { path, body } = authCall();
      const response = await api<{ token: string }>(path, { method: "POST", body });
      saveToken(response.token);
      // a shop that logs in is sent on from /home
      router.replace(next ?? (isBusiness ? "/merchant" : "/home"));
    } catch (e) {
      setBusy(false);
      if (!(e instanceof ApiError)) throw e;
      setFieldErrors(e.fieldErrors);
      const reason = e.status === 429 ? "Too many tries. Wait a few seconds and try again." : e.message;
      setError(Object.keys(e.fieldErrors).length > 0 ? "" : reason);
    }
  }

  function authCall() {
    if (isLogin) return { path: "/auth/login", body: { email, password } };
    if (isBusiness) return { path: "/auth/signup/merchant", body: { name, businessName, email, password, upiHandle } };
    return { path: "/auth/signup", body: { name, email, password, upiHandle, pin } };
  }

  return (
    <main className={styles.page} data-mode={mode}>
      <EarlyPress />
      <section className={styles.brand}>
        <Link href="/" className={styles.logo}>
          <Logo onBrand />
        </Link>

        <div className={styles.pitch}>
          <p className={styles.tagline}>Pay anyone with a UPI ID.</p>
          <p className={styles.sub}>Approve shop payments with your 4-digit PIN, and see every rupee in your passbook.</p>

          {!payLink && (
            <div className={styles.preview} aria-hidden="true">
              <div className={styles.request}>
                <p>
                  <Badge tone="pending">Payment request</Badge>
                </p>
                <div className={styles.requestLine}>
                  <span>Corner Books</span>
                  <b>₹499.00</b>
                </div>
                <p className={styles.meta}>Order #1042 · approve with your PIN</p>
              </div>
              <div className={styles.ledger}>
                <LedgerSheet
                  title="In the ledger"
                  rows={[
                    { name: "You", paise: -49_900 },
                    { name: "Corner Books", paise: 48_902 },
                    { name: "Platform fee", paise: 998 },
                  ]}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <section className={styles.formSide}>
        <form ref={form} className={styles.form} onSubmit={handleSubmit} onKeyDown={ignoreHeldEnter}>
          <div className={styles.heading}>
            <h1>{isLogin ? "Log in" : isBusiness ? "Create a business account" : "Create your wallet"}</h1>
            {!isLogin && (
              <p className={styles.switch}>
                Already have an account? <Link href={otherPage}>Log in</Link>
              </p>
            )}
          </div>

          {message && (
            <p className="notice info" role="status">
              {message}
            </p>
          )}

          {!isLogin && !payLink && (
            <fieldset className={styles.kind}>
              <legend className="sr-only">Account type</legend>
              <label>
                <input type="radio" name="kind" checked={kind === "personal"} onChange={() => setKind("personal")} />
                Personal
              </label>
              <label>
                <input type="radio" name="kind" checked={kind === "business"} onChange={() => setKind("business")} />
                Business
              </label>
            </fieldset>
          )}

          {!isLogin && (
            <div className={`${styles.pair} ${styles.stacksOnPhone}`}>
              <label>
                Your name
                <input autoComplete="name" value={name} autoCapitalize="words" onChange={(e) => setName(e.target.value)} required maxLength={100} aria-invalid={!!fieldErrors.name} />
                <FieldError message={fieldErrors.name} />
              </label>
              {isBusiness ? (
                <label>
                  Business name
                  <input autoComplete="organization" value={businessName} autoCapitalize="words" onChange={(e) => setBusinessName(e.target.value)} required maxLength={100} aria-invalid={!!fieldErrors.businessName} />
                  <FieldError message={fieldErrors.businessName} />
                </label>
              ) : (
                <EmailField email={email} setEmail={setEmail} error={fieldErrors.email} />
              )}
            </div>
          )}

          {isLogin && <EmailField email={email} setEmail={setEmail} error={fieldErrors.email} />}

          <div className={isBusiness ? `${styles.pair} ${styles.stacksOnPhone}` : undefined}>
            {isBusiness && <EmailField email={email} setEmail={setEmail} error={fieldErrors.email} />}
            <label>
              Password
              <PasswordInput
                autoComplete={isLogin ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={isLogin ? undefined : 8}
                required
                aria-invalid={!!fieldErrors.password}
              />
              <FieldError message={fieldErrors.password} />
              {!isLogin && !fieldErrors.password && <span className="hint">At least 8 characters</span>}
            </label>
          </div>

          {!isLogin && (
            <div className={isBusiness ? undefined : `${styles.pair} ${styles.stacksOnPhone}`}>
              <label>
                {isBusiness ? "Shop UPI ID" : "UPI ID"}
                <span className={styles.upi}>
                  <input
                    value={upiHandle}
                    onChange={(e) => setTypedHandle(e.target.value.toLowerCase())}
                    required
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    pattern="[a-z0-9.]{3,30}"
                    title="3 to 30 letters, digits or dots"
                    aria-invalid={!!fieldErrors.upiHandle}
                  />
                  <span className={styles.suffix}>@pay</span>
                </span>
                <FieldError message={fieldErrors.upiHandle} />
                {!fieldErrors.upiHandle && <span className="hint">3 to 30 letters, digits or dots</span>}
              </label>

              {!isBusiness && (
                <label>
                  4-digit PIN
                  <PinInput
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                    onPaste={(e) => {
                      // maxLength would cut "12 34" before the space is removed
                      e.preventDefault();
                      setPin(e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4));
                    }}
                    required
                    title="4 digits"
                    aria-invalid={!!fieldErrors.pin}
                  />
                  <FieldError message={fieldErrors.pin} />
                  {!fieldErrors.pin && <span className="hint">Needed to send or pay</span>}
                </label>
              )}
            </div>
          )}

          {error && (
            <p className="notice failure" role="alert">
              {error}
            </p>
          )}

          <button type="submit" aria-disabled={busy}>
            {isLogin ? (busy ? "Logging in…" : "Log in") : busy ? "Creating…" : isBusiness ? "Create business account" : "Create wallet"}
          </button>

          {isLogin && (
            <div className={styles.newHere}>
              <p>New here?</p>
              <Link href={otherPage} className="button-link secondary">
                Create account
              </Link>
              {!payLink && <DemoButton className="secondary" />}
            </div>
          )}
        </form>
      </section>

      <p className={styles.note}>Demo money for trying the app: no bank account is charged.</p>
    </main>
  );
}

type EmailFieldProps = {
  email: string;
  setEmail: (email: string) => void;
  error?: string;
};

function EmailField({ email, setEmail, error }: EmailFieldProps) {
  return (
    <label>
      Email
      <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required aria-invalid={!!error} />
      <FieldError message={error} />
    </label>
  );
}

// blocks open redirects, including tricks like /\evil.com
function safePath(wanted?: string | string[]) {
  const base = "http://localhost";
  if (typeof wanted !== "string" || !URL.canParse(wanted, base)) return null;
  return new URL(wanted, base).pathname === wanted ? wanted : null;
}

// "Riya Sharma" -> riya.sharma
function suggestHandle(name: string) {
  const handle = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .slice(0, 30)
    .replace(/^\.|\.$/g, "");
  return handle.length < 3 ? "" : handle;
}
