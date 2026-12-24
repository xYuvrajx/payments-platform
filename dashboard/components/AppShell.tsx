"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEMO_PIN, forgetRetries, logout } from "@/lib/api";
import { AskButton, useAssistant } from "./AskAssistant";
import { useMe } from "./AuthGuard";
import Icon, { type IconName } from "./Icon";
import Logo from "./Logo";
import styles from "./AppShell.module.css";

export type NavItem = {
  href: string;
  label: string;
  shortLabel?: string;
  icon: IconName;
};

export default function AppShell({ nav, assistant, children }: { nav: NavItem[]; assistant: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const { me } = useMe();
  const { openAssistant, assistant: assistantDialog } = useAssistant();
  const lastPathname = useRef(pathname);
  const wentBack = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      wentBack.current = true;
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => forgetRetries(pathname), [pathname]);

  // Next.js keeps a small scroll, which hides the title under the sticky top bar
  useEffect(() => {
    if (pathname === lastPathname.current) return;
    lastPathname.current = pathname;
    if (!wentBack.current) window.scrollTo(0, 0);
    wentBack.current = false;
  }, [pathname]);

  // /merchant also matches /merchant/payments
  const current = nav
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const blueTopBar = pathname === "/home";
  // a demo account can't be logged in to again
  const leave = () => logout(me.demo ? "/" : "/login");

  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip} onClick={skipToContent}>
        Skip to content
      </a>

      {me.demo && (
        <aside className={styles.demo} aria-label="Demo account">
          <span>
            Demo account, PIN <b>{DEMO_PIN}</b>
          </span>
          <a href="/signup" onClick={signUp}>
            Create your own account
          </a>
        </aside>
      )}

      <aside className={styles.sidebar}>
        <Link href={nav[0].href} className={styles.brand}>
          <Logo />
        </Link>

        <nav aria-label="Main" className={styles.sideNav}>
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className={styles.sideLink} aria-current={item === current ? "page" : undefined}>
              <Icon name={item.icon} />
              {item.label}
            </Link>
          ))}
        </nav>

        {assistant && (
          <AskButton className={`ghost ${styles.ask}`} onClick={openAssistant}>
            Ask AI
          </AskButton>
        )}

        <div className={styles.account}>
          <p className={styles.accountName}>{me.businessName ?? me.name}</p>
          <p className="hint">{me.upiId}</p>
          <button type="button" className={`ghost ${styles.logout}`} onClick={leave}>
            <Icon name="logout" />
            Log out
          </button>
        </div>
      </aside>

      <header className={blueTopBar ? `${styles.topBar} ${styles.blueTopBar}` : styles.topBar}>
        <div className={styles.topBarRow}>
          <Link href={nav[0].href} className={styles.brand}>
            <Logo onBrand={blueTopBar} />
          </Link>
          <div className={styles.topActions}>
            {assistant && (
              <AskButton className={`ghost small ${styles.topButton}`} onClick={openAssistant}>
                <span>Ask AI</span>
              </AskButton>
            )}
            <button type="button" className={`ghost small ${styles.topButton}`} onClick={leave}>
              <Icon name="logout" size={18} />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main" className={styles.main}>
        {children}
      </main>

      <nav aria-label="Main" className={styles.tabBar}>
        {nav.map((item) => (
          <Link key={item.href} href={item.href} className={styles.tab} aria-current={item === current ? "page" : undefined}>
            <Icon name={item.icon} size={22} />
            {item.shortLabel ?? item.label}
          </Link>
        ))}
      </nav>

      {assistant && assistantDialog}
    </div>
  );
}

// /signup sends logged-in people home
function signUp(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  logout("/signup");
}

// a plain #main jump hides the title under the sticky top bar
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const main = document.getElementById("main")!;
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
  main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
}
