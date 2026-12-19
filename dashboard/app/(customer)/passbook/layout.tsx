import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Passbook",
};

export default function PassbookLayout({ children }: LayoutProps<"/passbook">) {
  return children;
}
