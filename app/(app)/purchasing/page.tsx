import Link from "next/link";

import { PreorderMoney } from "@/components/purchasing/preorder-money";
import { PageHeader } from "@/components/ui/page-header";

const links = [
  {
    href: "/purchasing/orders",
    title: "Purchase orders",
    description: "Place a pre-order, record the deposit, see what is left to pay.",
  },
  {
    href: "/purchasing/receiving",
    title: "Receiving",
    description: "Receive stock into perfume liquid inventory.",
  },
  {
    href: "/purchasing/suppliers",
    title: "Suppliers",
    description: "Who you buy perfume and packaging from.",
  },
] as const;

export default function PurchasingHubPage() {
  return (
    <div className="page">
      <PageHeader
        title="Purchasing"
        description="Buy stock from suppliers. Money paid before the bottle arrives is invested in that stock."
      />
      <PreorderMoney />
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
