"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Icon from "./Icon";
import styles from "./Done.module.css";

type Props = { amount: string; title: string; detail?: string; children: ReactNode };

export default function Done({ amount, title, detail, children }: Props) {
  const block = useRef<HTMLDivElement>(null);

  // the submit button that had focus is gone
  useEffect(() => block.current?.focus({ preventScroll: true }), []);

  return (
    <div ref={block} className={styles.done} role="status" tabIndex={-1}>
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
