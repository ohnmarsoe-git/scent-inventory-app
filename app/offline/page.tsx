import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col items-start justify-center gap-3 px-6 py-16">
      <h1 className="text-ink">You&apos;re offline</h1>
      <p className="text-muted">
        This app needs a connection for live inventory and sales. Reconnect, then
        try again.
      </p>
      <Link
        href="/"
        className="btn-primary mt-4"
      >
        Retry
      </Link>
      <p className="mt-6 text-sm font-semibold text-ink">
        Scent Syntax
      </p>
    </main>
  );
}
