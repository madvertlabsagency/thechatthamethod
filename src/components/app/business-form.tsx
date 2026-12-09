"use client";
import { useActionState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Surface } from "@/components/ui/primitives";
import type { BusinessFormState } from "@/app/(app)/app/businesses/actions";

type Defaults = Record<string, string | undefined>;

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Surface className="p-5 md:p-6">
      <h2 className="text-sm font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-fg-3">{description}</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-2">{children}</div>
    </Surface>
  );
}

export function BusinessForm({ action, defaults = {}, submitLabel }: { action: (s: BusinessFormState, f: FormData) => Promise<BusinessFormState>; defaults?: Defaults; submitLabel: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const fe = state?.fieldErrors ?? {};
  const f = (name: string, label: string, opts: { hint?: string; type?: string; textarea?: boolean; required?: boolean; span?: boolean; placeholder?: string; inputMode?: "decimal" } = {}) => (
    <Field label={label} htmlFor={name} hint={opts.hint} error={fe[name]} className={opts.span ? "md:col-span-2" : undefined}>
      {opts.textarea ? (
        <Textarea id={name} name={name} defaultValue={defaults[name]} placeholder={opts.placeholder} aria-invalid={!!fe[name]} />
      ) : (
        <Input id={name} name={name} type={opts.type ?? "text"} inputMode={opts.inputMode} defaultValue={defaults[name]} required={opts.required} placeholder={opts.placeholder} aria-invalid={!!fe[name]} />
      )}
    </Field>
  );
  return (
    <form action={formAction} className="space-y-5">
      <Section title="Identity">
        {f("brand_name", "Brand name", { required: true })}
        {f("website", "Website", { placeholder: "https://" })}
        {f("industry", "Industry")}
        {f("product_category", "Product category")}
        {f("country", "Country")}
        {f("target_markets", "Target markets", { hint: "Comma separated, e.g. US, UK" })}
        {f("business_model", "Business model", { placeholder: "e.g. DTC brand, dropshipping, digital products" })}
        <Field label="Business stage" htmlFor="business_stage" error={fe.business_stage}>
          <Select id="business_stage" name="business_stage" defaultValue={defaults.business_stage ?? ""}>
            <option value="">Select…</option>
            <option value="idea">Idea</option>
            <option value="pre_launch">Pre-launch</option>
            <option value="launched">Launched</option>
            <option value="growing">Growing</option>
            <option value="scaling">Scaling</option>
            <option value="mature">Mature</option>
          </Select>
        </Field>
      </Section>
      <Section title="Market & goals">
        {f("products_summary", "Products", { textarea: true, span: true })}
        {f("target_audience", "Target audience", { textarea: true })}
        {f("objectives", "Business objectives", { textarea: true })}
        {f("competitors", "Competitors", { hint: "Comma separated" })}
        {f("marketing_channels", "Active marketing channels", { hint: "e.g. Meta Ads, Google Ads, Email" })}
      </Section>
      <Section title="Unit economics" description="Amounts are in the currency below. Leave blank if unknown; the mentor will ask instead of guessing.">
        {f("currency", "Currency", { required: true, hint: "ISO code: USD, PKR, GBP…", placeholder: "USD" })}
        {f("monthly_revenue_target", "Monthly revenue target", { inputMode: "decimal" })}
        {f("monthly_marketing_budget", "Monthly marketing budget", { inputMode: "decimal" })}
        {f("average_order_value", "Average order value", { inputMode: "decimal" })}
        {f("avg_product_cost", "Product cost per order", { inputMode: "decimal" })}
        {f("avg_shipping_cost", "Shipping cost per order", { inputMode: "decimal" })}
        {f("payment_processing_pct", "Payment processing (%)", { inputMode: "decimal" })}
        {f("return_rate_pct", "Return rate (%)", { inputMode: "decimal" })}
        {f("refund_rate_pct", "Refund rate (%)", { inputMode: "decimal" })}
      </Section>
      <Section title="Operations">
        {f("inventory_notes", "Inventory", { textarea: true })}
        {f("team_summary", "Team members", { textarea: true })}
        {f("current_problems", "Current problems", { textarea: true, span: true })}
      </Section>
      {state?.error && <p role="alert" className="text-sm text-critical">{state.error}</p>}
      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
