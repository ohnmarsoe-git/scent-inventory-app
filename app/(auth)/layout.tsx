import { BrandBadge } from "@/components/layout/brand-logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-full grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-1">
      <div className="flex items-center justify-center bg-paper-2 px-6 py-6 lg:py-12">
        <div className="w-36 lg:w-80">
          <BrandBadge size={320} />
        </div>
      </div>
      <main className="flex items-start justify-center px-6 py-10 lg:items-center lg:py-12">
        {children}
      </main>
    </div>
  );
}
