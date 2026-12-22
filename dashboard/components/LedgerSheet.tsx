import { formatPaise, formatSigned } from "@/lib/money";
import styles from "./LedgerSheet.module.css";

export type LedgerRow = { name: string; paise: number };

// one transaction the way the server stores it: rows that sum to zero
export default function LedgerSheet({ title, rows, className = "" }: { title: string; rows: LedgerRow[]; className?: string }) {
  const total = rows.reduce((sum, row) => sum + row.paise, 0);

  return (
    <table className={`${styles.sheet} ${className}`}>
      <caption>{title}</caption>
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <th scope="row">{row.name}</th>
            <td className={row.paise > 0 ? styles.in : undefined}>{formatSigned(row.paise)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td>
            <span className={styles.total}>{formatPaise(total)}</span>
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
