"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, ApiError, hasToken, TOKEN_KEY } from "@/lib/api";
import type { Me, Role } from "@/lib/types";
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

// Lets a page in only with a token for the right kind of account; a merchant on /home goes to /merchant
export default function AuthGuard({ role, children }: { role: Role; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");

  const lastReload = useRef(0);

  const reloadMe = useCallback(async () => {
    const reload = ++lastReload.current;
    const fresh = await api<Me>("/me");
    // Only the latest reload sets it, so a slow older answer can't bring back an old balance
    if (reload === lastReload.current) setMe(fresh);
    return fresh;
  }, []);

  // Once per area, not per page: moving between pages inside it doesn't need /me again, so pathname isn't a dependency
  useEffect(() => {
    if (!hasToken()) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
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

    // Another tab changed the token this one uses: removed means logged out there, so here too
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
        <p className="notice failure" role="alert">
          {error}
        </p>
        <button type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      </main>
    );
  }
  if (!me) return null;

  return <SessionContext value={{ me, reloadMe }}>{children}</SessionContext>;
}
