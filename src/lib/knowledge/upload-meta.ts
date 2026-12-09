import { z } from "zod";

export const SOURCE_TYPES = [
  ["handwritten_note", "Handwritten note"], ["scanned_document", "Scanned document"], ["pdf", "PDF"], ["docx", "DOCX"],
  ["text", "Plain text"], ["transcript", "Lecture transcript"], ["course_material", "Course material"],
  ["business_conversation", "Business conversation"], ["student_qa", "Student Q&A"], ["observation", "Personal observation"],
  ["case_study", "Case study"], ["framework", "Framework"], ["audio", "Audio recording (Phase 5)"], ["video", "Video recording (Phase 5)"],
  ["screenshot", "Screenshot (Phase 5)"], ["url", "Approved URL (Phase 5)"],
] as const;

export const sourceMetaSchema = z.object({
  title: z.string().trim().min(1, "Title required").max(300),
  source_type: z.enum(SOURCE_TYPES.map(([k]) => k) as [string, ...string[]]),
  source_date: z.string().optional().transform((v) => (v ? v : null)).refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date"),
  lecture_number: z.string().trim().max(40).optional().transform((v) => v || null),
  description: z.string().trim().max(4000).optional().transform((v) => v || null),
  ownership: z.string().trim().max(300).optional().transform((v) => v || null),
  rights_status: z.enum(["unknown", "owned", "licensed", "permission_recorded"]),
  permissions_note: z.string().trim().max(2000).optional().transform((v) => v || null),
  visibility: z.enum(["internal", "restricted", "members", "public"]),
});
export type SourceMeta = z.infer<typeof sourceMetaSchema>;
