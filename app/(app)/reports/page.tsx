import Link from "next/link";

import { PageHeader } from "@/components/ui/page-header";
import { btnSecondaryClass } from "@/lib/ui";

const reports = [
  {
    href: "/reports/sales",
    title: "Sales",
    description: "Item, millilitres sold, revenue, COGS, and profit by period.",
  },
  {
    href: "/reports/products",
    title: "Product profit",
    description: "Per-perfume ml sold, revenue, COGS, and profit.",
  },
  {
    href: "/reports/expenses",
    title: "Expenses",
    description: "Operating costs by category with percentages.",
  },
  {
    href: "/reports/inventory",
    title: "Inventory",
    description: "On-hand quantity, unit cost, and inventory value.",
  },
  {
    href: "/reports/purchases",
    title: "Purchases",
    description: "Purchase amounts, received value, and open orders.",
  },
] as const;

export default function ReportsHubPage() {
  return (
    <div className="page">
      <PageHeader
        title="Reports"
        description="Sales, product profit, expenses, inventory, and purchases."
      />

      <div className="flex flex-wrap gap-3">
        <Link href="/reports/import" className={btnSecondaryClass}>
          Import CSV
        </Link>
        <Link href="/expenses/pnl" className={btnSecondaryClass}>
          Profit &amp; Loss
        </Link>
      </div>

      <div className="hub">
        {reports.map((report) => (
          <Link
            key={report.href}
            href={report.href}
            className="hub-link"
          >
            <p className="font-semibold text-ink">{report.title}</p>
            <p className="mt-1 text-sm text-muted">
              {report.description}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
