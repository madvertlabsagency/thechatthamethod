# Knowledge ingestion

Admin portal → **Knowledge Upload** (`/admin/knowledge/upload`).

1. Upload PDF, DOCX, TXT or Markdown (max 25 MB, 20 files per batch) or paste text. Record title, type, date, lecture number, ownership, **rights status** and visibility.
2. Validation: extension allow-list **and** magic bytes; SHA-256 de-duplication (identical files are rejected as duplicates).
3. Files go to the private `knowledge-sources` bucket. An `extract` job is queued.
4. **Extract**: `unpdf` per page (page numbers preserved) or `mammoth` for DOCX. Scanned PDFs with no text layer are marked `needs_manual`: paste a transcription on the source page (OCR is not enabled in Phase 1).
5. Language detection (Urdu, Roman Urdu, English, mixed) and sensitive-data detection (emails, phones, CNIC, cards with Luhn check, IBAN, API keys, tokenised URLs) with masked samples.
6. Chunking on headings/paragraphs/sentences (~350 tokens, max 600) into `source_chunks`.
7. **Analyze** (only with an AI provider): structured extraction of concepts, principles with conditions, frameworks, mistakes, examples, Q&A and possible contradictions into `extracted_items`, capped at ~24k tokens per source with the remainder reported. Similar existing principles are flagged.
8. Editors accept items (creating `ai_extracted` principle drafts with a citation back to the source) or reject them.
9. **Embed** jobs run after publishing (only with an embedding provider).

Jobs: `queued → running → succeeded`, or `failed` with exponential backoff, then `dead` after 3 attempts. Retry or cancel from **Processing Queue**. Workers: right after upload (`after()`), the cron route, and **Run queue now**.

Not yet supported (later phases): audio/video transcription, image OCR for handwritten notes, URL import.
