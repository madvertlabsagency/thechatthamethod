import { LegalPage } from "@/components/marketing/legal";
export const metadata = { title: "Privacy Policy" };
export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="9 December 2026">
      <h2>What we collect</h2>
      <ul><li>Account details: email, name, language and timezone preferences.</li><li>Business profiles you create: stage, products, prices, costs, goals and notes.</li><li>Conversations with the AI mentor, saved only if you keep them, and feedback you give.</li><li>Usage records needed to enforce cost limits (token counts and cost, not message content).</li></ul>
      <h2>How it is used</h2>
      <p>To answer your questions, personalise advice to your business, and keep the service secure and within budget. We do not sell your data and do not use it for advertising.</p>
      <h2>Who can see it</h2>
      <p>Your business data and conversations are visible only to you and members of your workspace. Platform administrators do not receive automatic access. Access is enforced in the database itself (row-level security).</p>
      <h2>AI providers</h2>
      <p>When AI features are enabled, the relevant parts of your question, business context and approved knowledge are sent to the configured AI provider to generate an answer. The provider processes that data under its own API terms. Sensitive values are masked in uploaded knowledge where detected.</p>
      <h2>Retention and deletion</h2>
      <p>You can delete conversations and businesses at any time, export your data from Settings, and delete your account. Account deletion removes your profile, workspaces you solely own, and their data.</p>
      <h2>Contact</h2>
      <p>Questions about privacy can be sent to the platform operator through the contact details provided with your invitation.</p>
    </LegalPage>
  );
}
