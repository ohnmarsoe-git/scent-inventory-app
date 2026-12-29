type EmptyStateProps = {
  title: string;
  description: string;
};

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="rounded-card bg-paper-2 px-6 py-10">
      <p className="font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-[60ch] text-sm text-muted">{description}</p>
    </div>
  );
}
