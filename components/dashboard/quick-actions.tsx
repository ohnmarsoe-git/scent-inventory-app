import Link from "next/link";

import { quickActions } from "@/lib/constants/navigation";

export function QuickActions() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {quickActions.map((action, index) => (
        <Link
          key={action.href}
          href={action.href}
          className={index === 0 ? "btn-primary" : "btn-secondary"}
        >
          {action.label}
        </Link>
      ))}
    </div>
  );
}
