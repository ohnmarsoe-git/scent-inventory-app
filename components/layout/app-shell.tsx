import { AppHeader } from "@/components/layout/app-header";
import { BottomNav } from "@/components/layout/bottom-nav";
import { MobileFab } from "@/components/layout/mobile-fab";
import { NavMenuProvider } from "@/components/layout/nav-menu-context";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { Sidebar } from "@/components/layout/sidebar";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";

type AppShellProps = {
  children: React.ReactNode;
  userEmail?: string | null;
};

export function AppShell({ children, userEmail }: AppShellProps) {
  return (
    <div className="flex min-h-full bg-paper text-ink">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <ServiceWorkerRegister />
      <NavigationProgress />
      <Sidebar />
      <NavMenuProvider>
        <div className="flex min-h-full min-w-0 flex-1 flex-col lg:pl-[var(--sidebar-w)]">
          <AppHeader userEmail={userEmail} />
          <main
            id="main"
            className="flex-1 px-[var(--gutter)] pb-[calc(8rem+env(safe-area-inset-bottom))] pt-6 md:pb-24 lg:pb-12 lg:pt-8"
          >
            {children}
          </main>
          <MobileFab />
          <BottomNav />
        </div>
      </NavMenuProvider>
    </div>
  );
}
