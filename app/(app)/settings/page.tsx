import { InstallPrompt } from "@/components/pwa/install-prompt";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { SettingsForm } from "@/components/settings/settings-form";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("app_settings")
    .select("costing_method, base_currency, allow_negative_stock")
    .eq("id", 1)
    .maybeSingle();

  return (
    <div className="page gap-8">
      <PageHeader
        title="Settings"
        description="Costing, currency, stock rules, and install options."
      />

      <InstallPrompt />

      <div className="grid items-start gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-8">
      <section className="space-y-3 panel text-sm">
        <div className="flex justify-between gap-4 border-b border-rule pb-3">
          <span className="text-muted">Costing method</span>
          <span className="font-medium text-ink">
            Weighted Average (WAC)
          </span>
        </div>
        <div className="flex justify-between gap-4 border-b border-rule pb-3">
          <span className="text-muted">Base currency</span>
          <span className="font-medium text-ink">
            {settings?.base_currency ?? "MMK"}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted">Costing code</span>
          <span className="font-medium text-ink">
            {settings?.costing_method ?? "WEIGHTED_AVERAGE"}
          </span>
        </div>
        <p className="pt-2 text-xs text-muted">
          Details in <code>lib/domain/costing/COSTING.md</code>.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">
          Stock rules
        </h2>
        <SettingsForm
          allowNegativeStock={Boolean(settings?.allow_negative_stock)}
        />
      </section>

      </div>
      <div className="flex flex-col gap-8">
      <section className="space-y-3">
        <h2 className="section-title">
          Account password
        </h2>
        <ChangePasswordForm />
      </section>

      <section className="space-y-2 text-sm text-muted">
        <h2 className="section-title">Install app</h2>
        <p>
          On Android Chrome: menu → <strong>Install app</strong>. On iPhone
          Safari: Share → <strong>Add to Home Screen</strong>.
        </p>
        <p>
          Production builds register a service worker for faster reloads and an
          offline notice when the network is unavailable.
        </p>
      </section>
      </div>
      </div>
    </div>
  );
}
