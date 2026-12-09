"use client";
import { usePathname, useRouter } from "next/navigation";
import { Select } from "@/components/ui/form";

export function BusinessPicker({ businesses, current }: { businesses: { id: string; brand_name: string; is_demo: boolean }[]; current: string }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="biz-pick" className="text-xs text-fg-3">Business</label>
      <Select id="biz-pick" value={current} onChange={(e) => router.push(`${path}?business=${e.target.value}`)} className="h-9 w-auto min-w-48">
        {businesses.map((b) => <option key={b.id} value={b.id}>{b.brand_name}{b.is_demo ? " (fictional demo)" : ""}</option>)}
      </Select>
    </div>
  );
}
