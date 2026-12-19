"use client";

import { useEffect, useState, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { homeFor } from "@/components/AuthGuard";
import Badge from "@/components/Badge";
import FieldError from "@/components/FieldError";
import Logo from "@/components/Logo";
import PinInput from "@/components/PinInput";
import { api, ApiError, hasToken, saveToken } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import type { Me } from "@/lib/types";
import PasswordInput from "./PasswordInput";
import styles from "./page.module.css";

type Mode = "login" | "signup";
type Kind = "personal" | "business";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [kind, setKind] = useState<Kind>("personal");
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [upiHandle, setUpiHandle] = useState("");
  const [pin, setPin] = useState("");
  const [next, setNext] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const isLogin = mode === "login";
  const isBusiness = !isLogin && kind === "business";
  const payLink = next?.startsWith("/pay/") ?? false;
  const message = notice || (payLink ? (isLogin ? "Log in to pay this request." : "Create a wallet to pay this request.") : "");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Only a path on this site: an outside address here would make the login page an open redirect.
    // Kept only if the URL parser gives it back unchanged: "/\evil.com" and "/.//evil.com" both end up on another site
    const wanted = params.get("next");
    const target = wanted && URL.canParse(wanted, window.location.origin) ? new URL(wanted, window.location.origin) : null;
    const safeNext = target?.pathname === wanted ? wanted : null;

    if (hasToken()) {
      router.replace(safeNext ?? "/home");
      return;
    }
    setNext(safeNext);
    if (params.has("expired")) setNotice("Your session has ended. Please log in again.");
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    setFieldErrors({});

    // On success busy stays on until the next page replaces this one, so a second click can't send it again
    try {
      const { path, body } = authCall();
      const response = await api<{ token: string }>(path, { method: "POST", body });
      saveToken(response.token);
      const me = await api<Me>("/me");
      router.replace(next ?? homeFor(me.role));
    } catch (e) {
      setBusy(false);
      if (!(e instanceof ApiError)) throw e;
      setFieldErrors(e.fieldErrors);
      setError(Object.keys(e.fieldErrors).length > 0 ? "" : e.message);
    }
  }

  function authCall() {
    if (isLogin) return { path: "/auth/login", body: { email, password } };
    if (isBusiness) return { path: "/auth/signup/merchant", body: { name, businessName, email, password, upiHandle } };
    return { path: "/auth/signup", body: { name, email, password, upiHandle, pin } };
  }

  // The second click of a double-click would switch straight back
  function switchMode(event: MouseEvent) {
    if (busy || event.detail > 1) return;
    setMode(isLogin ? "signup" : "login");
    setNotice("");
    setError("");
    setFieldErrors({});
  }

  return (
    <main className={styles.page}>
      <section className={styles.brand}>
        <Logo onBrand />

        <div className={styles.pitch}>
          <p className={styles.tagline}>Pay anyone with a UPI ID.</p>
          <p className={styles.sub}>Approve shop payments with your 4-digit PIN, and see every rupee in your passbook.</p>

          {/* On a pay link the sample request would read as the real one */}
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
              <div className={styles.entries}>
                <div className={styles.entry}>
                  <span>Aman Verma</span>
                  <b>+₹250.00</b>
                </div>
                <div className={styles.entry}>
                  <span>Corner Books</span>
                  <b>−₹499.00</b>
                </div>
              </div>
            </div>
          )}
        </div>

        <p className={styles.note}>Demo money for trying the app: no bank account is charged.</p>
      </section>

      <section className={styles.formSide}>
        <form className={styles.form} onSubmit={handleSubmit} onKeyDown={ignoreHeldEnter}>
          <div className={styles.heading}>
            <h1>{isLogin ? "Log in" : isBusiness ? "Create a business account" : "Create your wallet"}</h1>
            {/* Up here, not under the button: switching to sign-up grows the form, which would move the submit button under the pointer */}
            <p className={styles.switch}>
              {isLogin ? "New here? " : "Already have an account? "}
              <button type="button" className="link" aria-disabled={busy} onClick={switchMode}>
                {isLogin ? "Create an account" : "Log in"}
              </button>
            </p>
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
                <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={100} aria-invalid={!!fieldErrors.name} />
                <FieldError message={fieldErrors.name} />
              </label>
              {isBusiness ? (
                <label>
                  Business name
                  <input autoComplete="organization" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required maxLength={100} aria-invalid={!!fieldErrors.businessName} />
                  <FieldError message={fieldErrors.businessName} />
                </label>
              ) : (
                <EmailField email={email} setEmail={setEmail} error={fieldErrors.email} />
              )}
            </div>
          )}

          {isLogin && <EmailField email={email} setEmail={setEmail} error={fieldErrors.email} autoFocus />}

          <div className={isBusiness ? `${styles.pair} ${styles.stacksOnPhone}` : undefined}>
            {isBusiness && <EmailField email={email} setEmail={setEmail} error={fieldErrors.email} />}
            <label>
              Password
              <PasswordInput
                autoComplete={isLogin ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={isLogin ? undefined : 8}
                maxLength={isLogin ? undefined : 72}
                required
                aria-invalid={!!fieldErrors.password}
              />
              <FieldError message={fieldErrors.password} />
              {!isLogin && !fieldErrors.password && <span className="hint">At least 8 characters</span>}
            </label>
          </div>

          {!isLogin && (
            <div className={isBusiness ? undefined : styles.pair}>
              <label>
                {isBusiness ? "Shop UPI ID" : "UPI ID"}
                <span className={styles.upi}>
                  <input
                    value={upiHandle}
                    onChange={(e) => setUpiHandle(e.target.value.toLowerCase())}
                    required
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    pattern="[a-z0-9.]{3,30}"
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
                  <PinInput value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} required aria-invalid={!!fieldErrors.pin} />
                  <FieldError message={fieldErrors.pin} />
                  {!fieldErrors.pin && <span className="hint">Needed to send or pay</span>}
                </label>
              )}
            </div>
          )}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" aria-disabled={busy}>
            {isLogin ? "Log in" : isBusiness ? "Create business account" : "Create wallet"}
          </button>
        </form>
      </section>
    </main>
  );
}

type EmailFieldProps = {
  email: string;
  setEmail: (email: string) => void;
  error?: string;
  autoFocus?: boolean;
};

function EmailField({ email, setEmail, error, autoFocus }: EmailFieldProps) {
  return (
    <label>
      Email
      <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={autoFocus} aria-invalid={!!error} />
      <FieldError message={error} />
    </label>
  );
}
