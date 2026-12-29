import Link from "next/link";

import { PageHeader } from "@/components/ui/page-header";

const links = [
  {
    href: "/sales/orders",
    title: "Sales",
    description: "Create sales, track COGS and profit.",
  },
  {
    href: "/sales/bundles",
    title: "Bundle sets",
    description: "2ml / 3ml kits with included scents and one set price.",
  },
  {
    href: "/sales/price-list",
    title: "Price list",
    description: "Market sell prices by scent and size (auto-fills sales).",
  },
  {
    href: "/sales/customers",
    title: "Customers",
    description: "Optional customer records for credit sales.",
  },
  {
    href: "/sales/payments",
    title: "Payments",
    description: "Money collected (separate from sale totals).",
  },
] as const;

export default function SalesHubPage() {
  return (
    <div className="page">
      <PageHeader
        title="Sales"
        description="Sell from bottle liquid. Confirming the order pours the size."
        actionHref="/sales/orders/new"
        actionLabel="New sale"
      />
      <div className="hub">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="hub-link"
          >
            <p className="font-semibold text-ink">{link.title}</p>
            <p className="mt-1 text-sm text-muted">{link.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
