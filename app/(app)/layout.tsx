import { AppShell } from "@/components/layout/app-shell";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Keep the shell synchronous. cookies()/getSession() here blocked loading.tsx
  // and left phones and iPads on a blank page until auth finished.
  return <AppShell>{children}</AppShell>;
}
