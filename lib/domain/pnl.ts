import { asOne } from "@/lib/supabase/relations";
import { createClient } from "@/lib/supabase/server";
import {
  resolvePeriod,
  type DateRange,
  type PeriodKey,
} from "@/lib/domain/period";

export type { DateRange, PeriodKey };
export { resolvePeriod };

export type ProfitLossSummary = {
  range: DateRange;
  revenue: number;
  cogs: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
  /** Customer payments toward sales (gross). */
  collected: number;
  /** Wallet/bank transaction fees taken from payments. */
  paymentFees: number;
  /** Actual money received = collected − paymentFees. */
  collectedNet: number;
  outstanding: number;
  expenseByCategory: Array<{ name: string; amount: number; percent: number }>;
  samples: number;
};

export async function getProfitLossSummary(
  range: DateRange,
): Promise<ProfitLossSummary> {
  const supabase = await createClient();

  const [
    { data: sales },
    paymentsResult,
    { data: expenses },
    { data: openSales },
    { data: samples },
  ] = await Promise.all([
    supabase
      .from("sales")
      .select("total_mmk, cogs_mmk")
      .eq("is_voided", false)
      .gte("sale_date", range.from)
      .lte("sale_date", range.to),
    supabase
      .from("payments")
      .select("amount_mmk, fee_mmk")
      .gte("payment_date", range.from)
      .lte("payment_date", range.to),
    supabase
      .from("expenses")
      .select("amount_mmk, expense_categories(name)")
      .gte("expense_date", range.from)
      .lte("expense_date", range.to),
    supabase
      .from("sales")
      .select("remaining_amount_mmk")
      .eq("is_voided", false)
      .gt("remaining_amount_mmk", 0),
    supabase
      .from("inventory_movements")
      .select("total_cost_mmk")
      .eq("movement_type", "SAMPLE")
      .gte("moved_at", range.from)
      .lte("moved_at", `${range.to}T23:59:59.999Z`),
  ]);

  let payments = paymentsResult.data;
  if (
    paymentsResult.error?.message?.includes("fee_mmk") ||
    paymentsResult.error?.message?.includes("schema cache")
  ) {
    const fallback = await supabase
      .from("payments")
      .select("amount_mmk")
      .gte("payment_date", range.from)
      .lte("payment_date", range.to);
    payments = (fallback.data ?? []).map((row) => ({
      ...row,
      fee_mmk: 0,
    }));
  }

  const revenue = (sales ?? []).reduce((s, r) => s + Number(r.total_mmk), 0);
  const cogs = (sales ?? []).reduce((s, r) => s + Number(r.cogs_mmk), 0);
  const grossProfit = revenue - cogs;
  const expenseTotal = (expenses ?? []).reduce(
    (s, r) => s + Number(r.amount_mmk),
    0,
  );
  const collected = (payments ?? []).reduce(
    (s, r) => s + Number(r.amount_mmk),
    0,
  );
  const paymentFees = (payments ?? []).reduce((s, r) => {
    const fee = Number(
      (r as { fee_mmk?: number | null }).fee_mmk ?? 0,
    );
    return s + (Number.isFinite(fee) ? Math.max(fee, 0) : 0);
  }, 0);
  const collectedNet = Math.max(0, collected - paymentFees);
  const outstanding = (openSales ?? []).reduce(
    (s, r) => s + Number(r.remaining_amount_mmk),
    0,
  );
  const sampleCost = (samples ?? []).reduce(
    (s, r) => s + Math.abs(Number(r.total_cost_mmk)),
    0,
  );

  const byCat = new Map<string, number>();
  for (const row of expenses ?? []) {
    const cat =
      asOne(
        row.expense_categories as { name?: string } | { name?: string }[] | null,
      )?.name ?? "Other";
    byCat.set(cat, (byCat.get(cat) ?? 0) + Number(row.amount_mmk));
  }

  const expenseByCategory = [...byCat.entries()]
    .map(([name, amount]) => ({
      name,
      amount,
      percent: expenseTotal > 0 ? (amount / expenseTotal) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    range,
    revenue,
    cogs,
    grossProfit,
    expenses: expenseTotal,
    samples: sampleCost,
    netProfit: grossProfit - expenseTotal - sampleCost - paymentFees,
    collected,
    paymentFees,
    collectedNet,
    outstanding,
    expenseByCategory,
  };
}

export type DashboardMetrics = {
  month: ProfitLossSummary;
  inventoryValue: number;
  perfumeCount: number;
  lowStockCount: number;
  pendingPurchases: number;
};

function asNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function dashboardFromRpc(
  range: DateRange,
  payload: Record<string, unknown>,
): DashboardMetrics {
  const revenue = asNumber(payload.revenue);
  const cogs = asNumber(payload.cogs);
  const collected = asNumber(payload.collected);
  const paymentFees = Math.max(0, asNumber(payload.payment_fees));
  const expenses = asNumber(payload.expenses);
  const samples = asNumber(payload.samples);
  const grossProfit = revenue - cogs;

  return {
    month: {
      range,
      revenue,
      cogs,
      grossProfit,
      expenses,
      samples,
      netProfit: grossProfit - expenses - samples - paymentFees,
      collected,
      paymentFees,
      collectedNet: Math.max(0, collected - paymentFees),
      outstanding: asNumber(payload.outstanding),
      expenseByCategory: [],
    },
    inventoryValue: asNumber(payload.inventory_value),
    perfumeCount: asNumber(payload.perfume_count),
    lowStockCount: asNumber(payload.low_stock_count),
    pendingPurchases: asNumber(payload.pending_purchases),
  };
}

async function getDashboardMetricsFromQueries(
  monthRange: DateRange,
): Promise<DashboardMetrics> {
  const supabase = await createClient();

  const [
    month,
    { data: stock },
    { count: perfumeCount },
    { data: lowLiquid },
    { count: pendingPurchases },
  ] = await Promise.all([
    getProfitLossSummary(monthRange),
    supabase
      .from("inventory_items")
      .select("quantity_on_hand, avg_unit_cost_mmk")
      .gt("quantity_on_hand", 0),
    supabase
      .from("perfumes")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("inventory_items")
      .select("id")
      .eq("item_type", "PERFUME_LIQUID")
      .gt("quantity_on_hand", 0)
      .lt("quantity_on_hand", 10),
    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .in("status", ["ordered", "partially_received"]),
  ]);

  const inventoryValue = (stock ?? []).reduce(
    (s, r) => s + Number(r.quantity_on_hand) * Number(r.avg_unit_cost_mmk),
    0,
  );

  return {
    month,
    inventoryValue,
    perfumeCount: perfumeCount ?? 0,
    lowStockCount: lowLiquid?.length ?? 0,
    pendingPurchases: pendingPurchases ?? 0,
  };
}

let dashboardRpcAvailable: boolean | null = null;

function parseRpcPayload(data: unknown): Record<string, unknown> | null {
  if (!data) return null;
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
    return null;
  }
  if (typeof data === "object" && !Array.isArray(data)) {
    return data as Record<string, unknown>;
  }
  return null;
}

function isMissingRpc(message: string | undefined): boolean {
  if (!message) return false;
  return /could not find the function|schema cache|does not exist|PGRST202/i.test(
    message,
  );
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const supabase = await createClient();
  const monthRange = resolvePeriod("this_month");

  if (dashboardRpcAvailable !== false) {
    const { data, error } = await supabase.rpc("get_dashboard_metrics", {
      p_from: monthRange.from,
      p_to: monthRange.to,
    });
    const payload = parseRpcPayload(data);
    if (!error && payload) {
      dashboardRpcAvailable = true;
      return dashboardFromRpc(monthRange, payload);
    }
    if (isMissingRpc(error?.message)) {
      dashboardRpcAvailable = false;
    }
  }

  return getDashboardMetricsFromQueries(monthRange);
}
