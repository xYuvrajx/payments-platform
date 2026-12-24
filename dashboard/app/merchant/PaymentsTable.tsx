"use client";

import Badge from "@/components/Badge";
import CopyButton from "@/components/CopyButton";
import { formatDateTime, formatPaise } from "@/lib/money";
import { isWaiting, payLink, paymentStatus } from "@/lib/payments";
import type { PaymentRequest } from "@/lib/types";
import styles from "./PaymentsTable.module.css";

export default function PaymentsTable({ payments, onRefund }: { payments: PaymentRequest[]; onRefund?: (payment: PaymentRequest) => void }) {
  return (
    <table className={`table ${styles.table}`}>
      <thead>
        <tr>
          <th className={styles.orderHead}>Order</th>
          <th className="num">Amount</th>
          <th className={styles.status}>Status</th>
          <th>Requested</th>
          {onRefund && (
            <th>
              <span className="sr-only">Actions</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {payments.map((payment) => {
          const status = paymentStatus(payment);
          const refundable = payment.status === "APPROVED" ? payment.amountPaise - payment.refundedPaise : 0;
          return (
            <tr key={payment.id}>
              <td className={styles.order}>
                {payment.orderRef}
                <span className="hint">{payment.customerUpiId ? <UpiId upiId={payment.customerUpiId} /> : "Payment link"}</span>
              </td>
              <td className={`num ${styles.amount}`}>
                {formatPaise(payment.amountPaise)}
                {payment.refundedPaise > 0 && payment.refundedPaise < payment.amountPaise && <span className="hint">{formatPaise(payment.refundedPaise)} refunded</span>}
              </td>
              <td className={styles.status}>
                <Badge tone={status.tone}>{status.label}</Badge>
              </td>
              <td className={styles.date}>{formatDateTime(payment.createdAt)}</td>
              {onRefund && (
                <td className={styles.actions}>
                  {isWaiting(payment) && <CopyButton text={payLink(payment.token)} label="Copy link" hiddenLabel={`for order ${payment.orderRef}`} />}
                  {refundable > 0 && (
                    <button type="button" className="secondary small" aria-label={`Refund order ${payment.orderRef}`} onClick={() => onRefund(payment)}>
                      Refund
                    </button>
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// a long one breaks before the @
function UpiId({ upiId }: { upiId: string }) {
  const [name, bank] = upiId.split("@");
  return (
    <>
      {name}
      <wbr />@{bank}
    </>
  );
}
