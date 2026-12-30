import { PageSkeleton } from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <div className="flex min-h-full items-start bg-paper px-[var(--gutter)] py-10">
      <PageSkeleton />
    </div>
  );
}
