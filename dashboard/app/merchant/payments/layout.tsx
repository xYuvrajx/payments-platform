import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Payments",
};

export default function PaymentsLayout({ children }: LayoutProps<"/merchant/payments">) {
  return children;
}
