import { ImportWizard } from "@/components/reports/import-wizard";
import { PageHeader } from "@/components/ui/page-header";

export default function ImportPage() {
  return (
    <div className="page page-narrow">
      <PageHeader
        title="Import CSV"
        description="Preview and validate before inserting. Never imports without confirmation."
        backHref="/reports"
        backLabel="Reports"
      />
      <ImportWizard />
    </div>
  );
}
