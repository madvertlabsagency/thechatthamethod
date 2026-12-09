import { LegalPage } from "@/components/marketing/legal";
export const metadata = { title: "Terms of Use" };
export default function Terms() {
  return (
    <LegalPage title="Terms of Use" updated="9 December 2026">
      <h2>Private beta</h2>
      <p>The Chhatta Method is a prototype offered by invitation. Features may change, be unavailable, or be removed. There is no charge during the beta.</p>
      <h2>Not professional advice</h2>
      <p>Guidance is educational. It is not financial, legal, tax or investment advice. You remain responsible for your business decisions. Verify important figures and decisions independently.</p>
      <h2>Acceptable use</h2>
      <ul><li>Do not upload content you do not have the right to share.</li><li>Do not attempt to access other users&apos; data or to bypass usage limits.</li><li>Do not use the service to build competing knowledge bases from its content.</li></ul>
      <h2>Content ownership</h2>
      <p>You own your business data and conversations. Mentor teachings and approved knowledge remain the property of their owners and are licensed to you for personal use within the platform.</p>
      <h2>Availability and limits</h2>
      <p>AI features are subject to daily and monthly cost limits. When a limit is reached, the service may answer in retrieval-only mode until it resets.</p>
    </LegalPage>
  );
}
