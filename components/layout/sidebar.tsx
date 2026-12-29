"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/layout/brand-logo";
import { NavTree } from "@/components/layout/nav-tree";

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden overflow-y-auto overscroll-contain bg-paper-2 lg:fixed lg:inset-y-0 lg:left-0 lg:block lg:w-[var(--sidebar-w)]">
      <Link
        href="/"
        aria-label="Scent Syntax home"
        className="flex items-center gap-3 px-5 pb-4 pt-5"
      >
        <BrandMark />
        <span className="min-w-0">
          <span className="block text-base font-semibold leading-tight tracking-display text-ink">
            Scent Syntax
          </span>
          <span className="block text-xs text-muted">Inventory &amp; Profit</span>
        </span>
      </Link>
      <div className="px-3 pb-6">
        <NavTree pathname={pathname} />
      </div>
    </aside>
  );
}
