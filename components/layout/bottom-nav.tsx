"use client";

import { usePathname } from "next/navigation";

import { useNavMenu } from "@/components/layout/nav-menu-context";
import { NavLink } from "@/components/layout/nav-link";
import { mobileNav } from "@/lib/constants/navigation";
import { cn } from "@/lib/utils";

/** Phone-only quick bar. iPad/tablet use the header menu drawer instead. */
export function BottomNav() {
  const pathname = usePathname();
  const { openMenu } = useNavMenu();

  // Leave the bottom free for form action bars (submit / save).
  if (
    pathname.endsWith("/new") ||
    pathname.endsWith("/edit") ||
    pathname.endsWith("/receive") ||
    pathname.startsWith("/reports/import")
  ) {
    return null;
  }

  return (
    <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-[var(--z-sticky-nav)] border-t border-rule bg-paper md:hidden">
      <ul className="mx-auto flex max-w-lg items-stretch justify-between px-1 pb-[env(safe-area-inset-bottom)]">
        {mobileNav.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href} className="flex-1">
              <NavLink
                href={item.href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 whitespace-nowrap px-1 text-xs font-medium",
                  active ? "text-accent-deep" : "text-muted",
                )}
              >
                <span
                  className={cn(
                    "h-1 w-6 rounded-pill",
                    active ? "bg-accent" : "bg-transparent",
                  )}
                />
                {item.label}
              </NavLink>
            </li>
          );
        })}
        <li className="flex-1">
          <button
            type="button"
            className="flex h-full min-h-14 w-full flex-col items-center justify-center gap-1 whitespace-nowrap px-1 text-xs font-medium text-muted"
            onClick={openMenu}
          >
            <span className="h-1 w-6 rounded-pill bg-transparent" />
            Menu
          </button>
        </li>
      </ul>
    </nav>
  );
}
