import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import styles from "./not-found.module.css";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <main className={styles.page}>
      <Link href="/" className={styles.logo}>
        <Logo />
      </Link>
      <h1>Page not found</h1>
      <p className={styles.text}>The link may be mistyped, or the page has moved.</p>
      <Link href="/home" className="button-link">
        Go to your account
      </Link>
    </main>
  );
}
