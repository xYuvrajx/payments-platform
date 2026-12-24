import type { Metadata } from "next";
import AuthPage from "../AuthPage";

export const metadata: Metadata = {
  title: "Create an account",
};

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const { next, expired } = await searchParams;
  return <AuthPage mode="signup" wanted={next} expired={expired !== undefined} />;
}
