import { LegalPage } from "@/components/marketing/legal";
import { getMentorPresentation } from "@/lib/mentor/branding";
export const metadata = { title: "AI Disclosure" };
export default async function AiDisclosure() {
  const m = await getMentorPresentation();
  const who = m.branded ? m.mentorName : "the mentor";
  return (
    <LegalPage title="AI Disclosure" updated="9 December 2026">
      <h2>You are talking to an AI</h2>
      <p>The mentor in this platform is an AI system. It is not {who} and does not speak on the mentor&apos;s behalf in real time. The mentor&apos;s name or likeness appears only with recorded consent, and portraits are static images, not live video.</p>
      <h2>Where answers come from</h2>
      <ul><li><strong>Approved teaching</strong>: content the mentor has reviewed and approved, shown with a citation.</li><li><strong>Source excerpt</strong>: a passage from an approved, rights-cleared source document.</li><li><strong>Your business data</strong>: figures from your own profile.</li><li><strong>Calculation</strong>: results from deterministic formulas.</li><li><strong>General AI knowledge</strong>: labelled as such when no approved teaching covers the question.</li></ul>
      <h2>Limits</h2>
      <p>AI can be wrong, can misread a question, and can miss context. If an answer seems inaccurate, use the feedback button: inaccurate answers are reported to the knowledge team for review.</p>
      <h2>Voice</h2>
      <p>Voice input uses your browser&apos;s built-in speech recognition. No voice cloning of any real person is enabled.</p>
    </LegalPage>
  );
}
