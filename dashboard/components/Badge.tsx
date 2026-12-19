import type { ReactNode } from "react";
import styles from "./Badge.module.css";

export type Tone = "in" | "pending" | "info" | "muted" | "failure";

export default function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>;
}
