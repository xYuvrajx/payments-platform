export type Role = "CUSTOMER" | "MERCHANT";

export type Me = {
  id: number;
  email: string;
  name: string;
  role: Role;
  upiId: string;
  balancePaise: number;
  businessName: string | null;
};

export type PaymentStatus = "PENDING" | "APPROVED" | "DECLINED" | "EXPIRED" | "REFUNDED";

export type PaymentRequest = {
  id: number;
  token: string;
  merchantName: string;
  customerUpiId: string | null;
  orderRef: string;
  amountPaise: number;
  status: PaymentStatus;
  expiresAt: string;
  refundedPaise: number;
  createdAt: string;
};

// What /pay/{token} shows; forYou is false for a payment link nobody has paid yet
export type PayPage = {
  token: string;
  merchantName: string;
  merchantUpiId: string;
  orderRef: string;
  amountPaise: number;
  status: PaymentStatus;
  expiresAt: string;
  forYou: boolean;
};

export type PassbookEntry = {
  id: number;
  transactionId: number;
  type: "TOP_UP" | "TRANSFER" | "PAYMENT" | "REFUND";
  amountPaise: number;
  balanceAfter: number;
  counterpartyUpiId: string | null;
  counterpartyName: string | null;
  orderRef: string | null;
  createdAt: string;
};

export type ApiKey = {
  id: number;
  name: string;
  createdAt: string;
  revokedAt: string | null;
};

export type CreatedApiKey = {
  id: number;
  name: string;
  key: string;
};

export type WebhookSettings = {
  url: string | null;
  secret: string;
};

export type WebhookDelivery = {
  id: number;
  eventId: number;
  eventType: string;
  paymentRequestId: number | null;
  orderRef: string | null;
  amountPaise: number | null;
  status: "PENDING" | "DELIVERED" | "DEAD";
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
};
