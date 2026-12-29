export function PageSkeleton() {
  return (
    <div
      className="page"
      aria-busy="true"
      aria-label="Loading page"
    >
      <div className="space-y-2">
        <div className="h-8 w-44 rounded-control bg-paper-3" />
        <div className="h-4 w-64 max-w-full rounded-control bg-paper-2" />
      </div>
      <div className="stats">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-14 rounded-control bg-paper-2"
          />
        ))}
      </div>
      <div className="h-40 rounded-card bg-paper-2" />
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-11 rounded-control bg-paper-2"
            style={{ opacity: 1 - i * 0.12 }}
          />
        ))}
      </div>
    </div>
  );
}
