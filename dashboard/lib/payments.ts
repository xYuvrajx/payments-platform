import type { Tone } from "@/components/Badge";
import type { PaymentRequest } from "./types";

// expired once past expiresAt, even before the expiry job runs
export function isWaiting(payment: PaymentRequest) {
  return payment.status === "PENDING" && new Date(payment.expiresAt).getTime() > Date.now();
}

export function paymentStatus(payment: PaymentRequest): { label: string; tone: Tone } {
  if (isWaiting(payment)) return { label: "Waiting", tone: "pending" };
  if (payment.status === "APPROVED" && payment.refundedPaise > 0) return { label: "Partly refunded", tone: "info" };
  if (payment.status === "APPROVED") return { label: "Paid", tone: "in" };
  if (payment.status === "REFUNDED") return { label: "Refunded", tone: "info" };
  if (payment.status === "DECLINED") return { label: "Declined", tone: "muted" };
  return { label: "Expired", tone: "muted" };
}

export function payLink(token: string) {
  return `${window.location.origin}/pay/${token}`;
}
