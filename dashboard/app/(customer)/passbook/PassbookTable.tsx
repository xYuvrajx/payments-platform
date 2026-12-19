import Icon from "@/components/Icon";
import { formatDay, formatPaise, formatSigned, formatTime } from "@/lib/money";
import type { PassbookEntry } from "@/lib/types";
import styles from "./PassbookTable.module.css";

type Props = { entries: PassbookEntry[]; show?: (entry: PassbookEntry) => boolean; showBalance?: boolean };

// Entries come newest first, so a day's first entry holds its closing balance.
// Days come from every entry, not just the shown ones, so that stays true under a filter
export default function PassbookTable({ entries, show = () => true, showBalance = false }: Props) {
  return (
    <table className={`table ${styles.table}`}>
      <thead>
        <tr>
          <th>Details</th>
          <th className={`num ${styles.money}`}>Amount</th>
          {showBalance && <th className={`num ${styles.money}`}>Balance</th>}
        </tr>
      </thead>
      {byDay(entries).map(({ day, entries: dayEntries }) => {
        const rows = dayEntries.filter(show);
        if (rows.length === 0) return null;
        return (
          <tbody key={dayEntries[0].id}>
            <tr className={styles.day}>
              <th colSpan={showBalance ? 3 : 2} scope="rowgroup">
                {day}
                {showBalance && <span className={styles.dayBalance}>Balance {formatPaise(dayEntries[0].balanceAfter)}</span>}
              </th>
            </tr>
            {rows.map((entry) => {
              const incoming = entry.amountPaise > 0;
              return (
                <tr key={entry.id}>
                  <td className={styles.details}>
                    <span className={styles.who}>
                      <span className={incoming ? styles.iconIn : styles.iconOut}>
                        <Icon name={incoming ? "receive" : "send"} size={18} />
                      </span>
                      <span className={styles.text}>
                        <span className={styles.title}>{entry.type === "TOP_UP" ? "Added money" : (entry.counterpartyName ?? entry.counterpartyUpiId)}</span>
                        <span className={styles.meta}>
                          {describe(entry).map((part) => (
                            <span key={part}>{part}</span>
                          ))}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className={`num ${incoming ? styles.amountIn : styles.amount}`}>{formatSigned(entry.amountPaise)}</td>
                  {showBalance && <td className={`num ${styles.balance}`}>{formatPaise(entry.balanceAfter)}</td>}
                </tr>
              );
            })}
          </tbody>
        );
      })}
    </table>
  );
}

function byDay(entries: PassbookEntry[]) {
  const days: { day: string; entries: PassbookEntry[] }[] = [];
  for (const entry of entries) {
    const day = formatDay(entry.createdAt);
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

// The arrow and the sign already say which way the money went; this says who it was with and what for
function describe(entry: PassbookEntry) {
  const time = formatTime(entry.createdAt);
  const parts = {
    TOP_UP: [time],
    TRANSFER: [entry.counterpartyUpiId, time],
    PAYMENT: [entry.counterpartyUpiId, entry.orderRef && `Order ${entry.orderRef}`, time],
    REFUND: ["Refund", entry.orderRef && `Order ${entry.orderRef}`, time],
  }[entry.type];
  return parts.filter((part) => part !== null);
}
