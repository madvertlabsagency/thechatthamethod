# Public launch checklist

Do not enable `ENABLE_PUBLIC_SIGNUP` or mentor branding publicly until every item is checked.

## Mentor and content approvals
- [ ] Recorded authorization for mentor **name** (Admin → Mentor Profile & Consent, with evidence)
- [ ] Recorded authorization for mentor **likeness** (portraits)
- [ ] Approval of all public-facing copy, including the homepage headline
- [ ] Authorization for course material usage
- [ ] Voice authorization (only if a custom voice is enabled)
- [ ] Knowledge review: published principles reviewed by the mentor

## Legal and support
- [ ] Privacy policy and terms reviewed by a lawyer
- [ ] Support contact configured and shown in the app
- [ ] Data deletion verified end to end (account deletion removes data and storage objects)

## Infrastructure
- [ ] Hosting plan permits commercial use (Vercel Pro or equivalent)
- [ ] Supabase Pro (backups) and a tested restore
- [ ] Production SMTP for auth emails
- [ ] Error tracking connected
- [ ] Preview and production use separate databases and keys

## Security and cost
- [ ] Security testing / penetration test
- [ ] Tenant isolation tests pass against the production schema
- [ ] Budget limits reviewed; owner alerts at 80%
- [ ] Integration compliance (Shopify app review, if applicable)

## Ownership
- [ ] Clear administrative roles for the founder and the mentor (`platform_owner`, `mentor_reviewer`)
- [ ] Mentor can withdraw permissions and correct misrepresentations (consent withdrawal and knowledge withdrawal tested)
