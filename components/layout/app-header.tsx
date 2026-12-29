"use client";

import { BrandMark } from "@/components/layout/brand-logo";
import { NavDrawer } from "@/components/layout/nav-drawer";
import { useNavMenu } from "@/components/layout/nav-menu-context";
import { SignOutButton } from "@/components/layout/sign-out-button";

type AppHeaderProps = {
  userEmail?: string | null;
};

export function AppHeader({ userEmail }: AppHeaderProps) {
  const { open, openMenu, closeMenu } = useNavMenu();

  return (
    <>
      <header className="sticky top-0 z-[var(--z-sticky-nav)] flex min-h-[var(--header-h)] items-center justify-between gap-3 border-b border-rule bg-paper px-[var(--gutter)] py-2 supports-[padding:max(0px)]:pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex min-w-0 items-center gap-2 md:gap-3 lg:hidden">
          <button
            type="button"
            className="btn-secondary min-w-11 shrink-0 px-3"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="app-nav-drawer"
            onClick={openMenu}
          >
            <span className="flex w-5 flex-col gap-1.5" aria-hidden>
              <span className="block h-0.5 w-full bg-current" />
              <span className="block h-0.5 w-full bg-current" />
              <span className="block h-0.5 w-full bg-current" />
            </span>
            <span className="hidden md:inline">Menu</span>
          </button>
          <BrandMark />
          <p className="truncate font-semibold tracking-display text-ink">
            Scent Syntax
          </p>
        </div>

        <div className="ml-auto flex items-center gap-3">
          {userEmail ? (
            <span className="hidden max-w-[16rem] truncate text-sm text-muted sm:inline">
              {userEmail}
            </span>
          ) : null}
          <SignOutButton />
        </div>
      </header>

      <NavDrawer open={open} onClose={closeMenu} />
    </>
  );
}
