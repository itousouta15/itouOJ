import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "驗題",
  robots: { index: false, follow: false },
};
export default function VerifyLayout({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-5xl space-y-6">{children}</div>;
}
