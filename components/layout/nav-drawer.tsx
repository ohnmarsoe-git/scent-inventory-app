"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { BrandMark } from "@/components/layout/brand-logo";
import { NavTree } from "@/components/layout/nav-tree";
import { btnSecondaryClass } from "@/lib/ui";

type NavDrawerProps = {
  open: boolean;
  onClose: () => void;
};

export function NavDrawer({ open, onClose }: NavDrawerProps) {
  const pathname = usePathname();

  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button
        type="button"
        className="absolute inset-0 bg-ink/45"
        aria-label="Close menu"
        onClick={onClose}
      />
      <aside
        id="app-nav-drawer"
        className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col bg-paper-2 shadow-float md:w-80"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark />
            <div className="min-w-0">
              <p className="font-semibold leading-tight tracking-display text-ink">
                Scent Syntax
              </p>
              <p className="text-xs text-muted">Menu</p>
            </div>
          </div>
          <button type="button" className={btnSecondaryClass} onClick={onClose}>
            Close
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <NavTree pathname={pathname} onNavigate={onClose} />
        </div>
      </aside>
    </div>
  );
}
