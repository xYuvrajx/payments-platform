import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Request a payment",
};

export default function RequestLayout({ children }: LayoutProps<"/merchant/request">) {
  return children;
}
