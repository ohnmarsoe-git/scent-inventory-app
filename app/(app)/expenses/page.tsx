import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SearchFilter } from "@/components/ui/search-filter";
import { parsePageParam } from "@/lib/pagination";
import { asOne } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import { btnSecondaryClass, formatMmk } from "@/lib/ui";
import { PAYMENT_METHOD_LABELS } from "@/lib/validations/sales";

type PageProps = {
  searchParams: Promise<{ q?: string; page?: string }>;
};

export default async function ExpensesPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const { page, from, to } = parsePageParam(params.page);
  const supabase = await createClient();

  let query = supabase
    .from("expenses")
    .select(
      "id, expense_number, expense_date, description, amount_mmk, payment_method, notes, expense_categories(name)",
      { count: "exact" },
    )
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });

  let sumQuery = supabase.from("expenses").select("amount_mmk");

  if (q) {
    const filter = `description.ilike.%${q}%,expense_number.ilike.%${q}%`;
    query = query.or(filter);
    sumQuery = sumQuery.or(filter);
  }

  const [{ data: expenses, error, count }, { data: sumRows }] =
    await Promise.all([query.range(from, to), sumQuery]);
  const totalCount = count ?? 0;
  const total = (sumRows ?? []).reduce((s, e) => s + Number(e.amount_mmk), 0);

  return (
    <div className="page">
      <PageHeader
        title="Expenses"
        description="Operating costs, kept separate from product COGS."
        actionHref="/expenses/new"
        actionLabel="New expense"
      >
        <Link href="/expenses/pnl" className={btnSecondaryClass}>
          Profit &amp; Loss
        </Link>
      </PageHeader>

      <Suspense fallback={null}>
        <SearchFilter placeholder="Search expenses…" showArchivedToggle={false} />
      </Suspense>

      <div className="summary">
        <span className="text-muted">
          {q ? "Filtered total: " : "All expenses: "}
        </span>
        <span className="font-medium tabular-nums">{formatMmk(total)}</span>
      </div>

      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !expenses?.length ? (
        <EmptyState
          title="No expenses yet"
          description="Record advertising, delivery, fees, and other operating costs."
        />
      ) : (
        <>
          <div className="rows">
            {expenses.map((expense) => {
              const category =
                asOne(expense.expense_categories as { name?: string } | null)
                  ?.name ?? "—";
              return (
                <div
                  key={expense.id}
                  className="row flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6"
                >
                  <div className="flex flex-1 flex-wrap items-start justify-between gap-3 sm:items-center">
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {expense.description}
                      </p>
                      <p className="meta mt-1 text-sm text-muted">
                        <span>{expense.expense_number}</span>
                        <span className="tabular-nums">{expense.expense_date}</span>
                        <span>{category}</span>
                        <span>
                          {PAYMENT_METHOD_LABELS[expense.payment_method] ??
                            expense.payment_method}
                        </span>
                      </p>
                    </div>
                    <p className="tabular-nums font-semibold">
                      {formatMmk(Number(expense.amount_mmk))}
                    </p>
                  </div>
                  <div>
                    <Link
                      href={`/expenses/${expense.id}/edit`}
                      className={btnSecondaryClass}
                    >
                      Edit
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
          <Suspense fallback={null}>
            <PaginationBar total={totalCount} page={page} />
          </Suspense>
        </>
      )}
    </div>
  );
}
