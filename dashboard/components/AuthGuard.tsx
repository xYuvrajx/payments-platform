"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, ApiError, hasToken, logout, TOKEN_KEY } from "@/lib/api";
import type { Me, Role } from "@/lib/types";
import Logo from "./Logo";
import styles from "./AuthGuard.module.css";

type Session = {
  me: Me;
  reloadMe: () => Promise<Me>;
};

const SessionContext = createContext<Session | null>(null);

export function useMe() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useMe() needs an AuthGuard above it");
  return session;
}

export function homeFor(role: Role) {
  return role === "MERCHANT" ? "/merchant" : "/home";
}

export default function AuthGuard({ role, children }: { role: Role; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");

  const lastReload = useRef(0);

  const reloadMe = useCallback(async () => {
    const reload = ++lastReload.current;
    const fresh = await api<Me>("/me");
    // ignore a slow response from an older reload
    if (reload === lastReload.current) setMe(fresh);
    return fresh;
  }, []);

  // pathname left out of deps so /me loads once, not per page
  useEffect(() => {
    if (!hasToken()) {
      // login goes to /home anyway
      router.replace(pathname === "/home" ? "/login" : `/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    api<Me>("/me")
      .then((user) => {
        if (user.role === role) setMe(user);
        else router.replace(homeFor(user.role));
      })
      .catch((e) => {
        if (!(e instanceof ApiError)) throw e;
        setError(e.message);
      });

    // login or logout in another tab
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TOKEN_KEY) return;
      if (event.newValue === null) window.location.replace("/login");
      else window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [router, role]);

  if (error) {
    return (
      <main className={styles.failed}>
        <Logo />
        <p className="notice failure" role="alert">
          {error}
        </p>
        <button type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
        <button type="button" className="link" onClick={() => logout()}>
          Log out
        </button>
      </main>
    );
  }
  if (!me) {
    return (
      <main className={styles.failed} aria-busy="true">
        <div className={`skeleton ${styles.loading}`} />
      </main>
    );
  }

  return <SessionContext value={{ me, reloadMe }}>{children}</SessionContext>;
}
