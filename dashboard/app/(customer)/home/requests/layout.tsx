import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Waiting for you",
};

export default function RequestsLayout({ children }: LayoutProps<"/home/requests">) {
  return children;
}
