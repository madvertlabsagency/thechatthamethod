import { PageHeader, Notice } from "@/components/ui/primitives";
import { EDITORS, requireRole } from "@/lib/auth/session";
import { createServiceClient } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/env";
import { UploadForm } from "./upload-form";

export const metadata = { title: "Knowledge Upload" };

export default async function UploadPage() {
  await requireRole(EDITORS, "/admin/knowledge/upload");
  const { data } = await createServiceClient().from("system_settings").select("value").eq("key", "upload_limits").maybeSingle();
  const maxMb = Number((data?.value as { max_file_mb?: number })?.max_file_mb ?? 25);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Knowledge" title="Knowledge Upload" description="Upload authorized source material. Nothing is published automatically: extracted knowledge goes through editorial review and mentor approval." />
      {!aiConfigured() && (
        <Notice tone="warning" title="AI extraction not configured" className="mb-5">
          Text extraction, chunking, language and sensitive-data detection will run. AI concept/principle extraction is skipped until an AI provider key is set; you can create principles manually from the source review screen.
        </Notice>
      )}
      <UploadForm maxMb={maxMb} />
    </div>
  );
}
