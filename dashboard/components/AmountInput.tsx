import type { ComponentProps } from "react";
import styles from "./AmountInput.module.css";

// Rupees as the person types them ("499.50"); the page turns them into paise with parseRupees
export default function AmountInput(props: Omit<ComponentProps<"input">, "type" | "inputMode">) {
  return (
    <span className={styles.box}>
      <span className={styles.rupee} aria-hidden="true">
        ₹
      </span>
      <input {...props} inputMode="decimal" autoComplete="off" placeholder="0" className={styles.input} />
    </span>
  );
}
