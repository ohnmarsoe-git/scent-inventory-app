import { cn } from "@/lib/ui";

type StatusPillProps = {
  active: boolean;
};

export function StatusPill({ active }: StatusPillProps) {
  return (
    <span
      className={cn(
        "tag",
        active
          ? "text-success"
          : "text-muted",
      )}
    >
      {active ? "Active" : "Archived"}
    </span>
  );
}
