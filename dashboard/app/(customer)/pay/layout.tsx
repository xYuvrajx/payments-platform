import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pay",
};

export default function PayLayout({ children }: LayoutProps<"/pay">) {
  return children;
}
