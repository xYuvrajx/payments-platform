"use client";

import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/api";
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

// A sidebar on wide screens; on phones and tablets a top bar and a tab bar at the bottom
export default function AppShell({ nav, children }: { nav: NavItem[]; children: ReactNode }) {
  const pathname = usePathname();
  const { me } = useMe();

  // The longest matching link wins, so /merchant/payments doesn't also light up /merchant
  const current = nav
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  // Home opens with a blue header, and on phones the top bar turns blue to run into it
  const blueTopBar = pathname === "/home";

  return (
    <div className={styles.shell}>
      <a href="#main" className={styles.skip} onClick={skipToContent}>
        Skip to content
      </a>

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

        <div className={styles.account}>
          <p className={styles.accountName}>{me.businessName ?? me.name}</p>
          <p className="hint">{me.upiId}</p>
          <button type="button" className={`ghost ${styles.logout}`} onClick={() => logout()}>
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
          <button type="button" className={`ghost small ${styles.topLogout}`} onClick={() => logout()}>
            <Icon name="logout" size={18} />
            Log out
          </button>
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
    </div>
  );
}

// Focuses main instead of jumping to #main, which would hide the title under the top bar and add a history entry the router ignores.
// Main can take focus only until focus leaves it, so a later click inside it doesn't send the next Tab back to the top
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const main = document.getElementById("main")!;
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
  main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
}
