import Link from "next/link";
import Icon from "@/components/Icon";
import { formatPaise } from "@/lib/money";
import type { PaymentRequest } from "@/lib/types";
import styles from "./RequestList.module.css";

// Paying happens on the request's own page, the same one a shared payment link opens
export default function RequestList({ requests, now }: { requests: PaymentRequest[]; now: number }) {
  return (
    <ul className={styles.list}>
      {requests.map((request) => {
        const minutes = Math.ceil((Date.parse(request.expiresAt) - now) / 60_000);
        return (
          <li key={request.id}>
            <Link href={`/pay/${request.token}`} className={styles.row}>
              <span className={styles.tile} aria-hidden="true">
                {request.merchantName.charAt(0).toUpperCase()}
              </span>
              <span className={styles.text}>
                <span className={styles.merchant}>{request.merchantName}</span>
                <span className={styles.detail}>Order {request.orderRef}</span>
              </span>
              <span className={styles.right}>
                <span className={styles.amount}>{formatPaise(request.amountPaise)}</span>
                <span className={minutes < 60 ? styles.soon : styles.detail}>{timeLeft(minutes)}</span>
              </span>
              <Icon name="chevron" size={16} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function timeLeft(minutes: number) {
  if (minutes <= 1) return "Expiring now";
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h left`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day left" : `${days} days left`;
}
