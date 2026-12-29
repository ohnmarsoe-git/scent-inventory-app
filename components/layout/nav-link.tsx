"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type NavLinkProps = ComponentProps<typeof Link>;

function PendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      className="absolute inset-x-3 bottom-0.5 h-0.5 rounded-pill bg-current opacity-50"
      aria-hidden
    />
  );
}

export function NavLink({ className, children, ...props }: NavLinkProps) {
  return (
    <Link {...props} className={cn("relative", className)}>
      {children}
      <PendingDot />
    </Link>
  );
}
