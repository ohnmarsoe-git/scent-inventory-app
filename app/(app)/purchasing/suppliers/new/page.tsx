import { SupplierForm } from "@/components/masters/supplier-form";
import { PageHeader } from "@/components/ui/page-header";

export default function NewSupplierPage() {
  return (
    <div className="page page-narrow">
      <PageHeader
        title="New supplier"
        description="Add a perfume or packaging supplier."
        backHref="/purchasing/suppliers"
        backLabel="Suppliers"
      />
      <SupplierForm mode="create" />
    </div>
  );
}
