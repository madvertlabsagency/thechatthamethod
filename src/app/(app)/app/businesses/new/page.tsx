import { BusinessForm } from "@/components/app/business-form";
import { PageHeader } from "@/components/ui/primitives";
import { createBusiness } from "../actions";

export const metadata = { title: "Add business" };

export default function NewBusinessPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader eyebrow="Business" title="Add a business" description="Manual profile. Live store data (Shopify) arrives in Phase 4; until then all figures are what you enter here." />
      <BusinessForm action={createBusiness} defaults={{ currency: "USD" }} submitLabel="Create business" />
    </div>
  );
}
