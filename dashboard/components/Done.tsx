import type { ReactNode } from "react";
import Icon from "./Icon";
import styles from "./Done.module.css";

type Props = { amount: string; title: string; detail?: string; children: ReactNode };

// What a form turns into once it worked: how much, what happened, and where to go next
export default function Done({ amount, title, detail, children }: Props) {
  return (
    <div className={styles.done} role="status">
      <span className={styles.tick}>
        <Icon name="check" size={28} />
      </span>
      <p className={styles.amount}>{amount}</p>
      <p className={styles.title}>{title}</p>
      {detail && <p className={styles.detail}>{detail}</p>}
      <div className={`button-row ${styles.actions}`}>{children}</div>
    </div>
  );
}
