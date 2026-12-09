-- Reference data required for the platform to run (not demo data).
insert into public.roles (key, scope, label, description) values
  ('platform_owner', 'platform', 'Platform Owner', 'Full platform control, consent and budget configuration'),
  ('platform_admin', 'platform', 'Platform Administrator', 'Operations, users, jobs; no access to private business data'),
  ('mentor_reviewer', 'platform', 'Mentor Reviewer', 'Approves, rejects, corrects and withdraws mentor knowledge'),
  ('knowledge_editor', 'platform', 'Knowledge Editor', 'Uploads sources and edits extracted knowledge'),
  ('org_owner', 'organization', 'Organization Owner', 'Owns a workspace'),
  ('org_admin', 'organization', 'Organization Admin', 'Manages members and businesses'),
  ('org_member', 'organization', 'Organization Member', 'Works on businesses in the workspace'),
  ('student', 'organization', 'Student', 'Learning access, cannot change business data'),
  ('read_only', 'organization', 'Read-only Viewer', 'Can view but not change')
on conflict (key) do nothing;

insert into public.permissions (key, description) values
  ('knowledge.upload', 'Upload knowledge sources'),
  ('knowledge.edit', 'Edit extracted knowledge'),
  ('knowledge.submit', 'Submit knowledge for mentor approval'),
  ('knowledge.approve', 'Approve or reject knowledge as mentor'),
  ('knowledge.publish', 'Publish approved knowledge'),
  ('knowledge.withdraw', 'Withdraw approval'),
  ('mentor.consent', 'Record or withdraw mentor consent'),
  ('mentor.assets', 'Manage mentor portrait assets'),
  ('platform.users', 'Manage users and roles'),
  ('platform.settings', 'Change system settings, budgets and flags'),
  ('platform.audit', 'Read audit logs'),
  ('org.members', 'Manage organization members'),
  ('business.write', 'Create and edit businesses'),
  ('business.read', 'View businesses'),
  ('mentor.chat', 'Use the AI mentor')
on conflict (key) do nothing;

insert into public.role_permissions (role_key, permission_key) values
  ('platform_owner','knowledge.upload'),('platform_owner','knowledge.edit'),('platform_owner','knowledge.submit'),
  ('platform_owner','knowledge.publish'),('platform_owner','mentor.consent'),('platform_owner','mentor.assets'),
  ('platform_owner','platform.users'),('platform_owner','platform.settings'),('platform_owner','platform.audit'),
  ('platform_admin','knowledge.upload'),('platform_admin','knowledge.edit'),('platform_admin','knowledge.submit'),
  ('platform_admin','knowledge.publish'),('platform_admin','mentor.assets'),('platform_admin','platform.users'),('platform_admin','platform.audit'),
  ('mentor_reviewer','knowledge.approve'),('mentor_reviewer','knowledge.withdraw'),('mentor_reviewer','mentor.consent'),('mentor_reviewer','mentor.assets'),
  ('knowledge_editor','knowledge.upload'),('knowledge_editor','knowledge.edit'),('knowledge_editor','knowledge.submit'),('knowledge_editor','knowledge.publish'),
  ('org_owner','org.members'),('org_owner','business.write'),('org_owner','business.read'),('org_owner','mentor.chat'),
  ('org_admin','org.members'),('org_admin','business.write'),('org_admin','business.read'),('org_admin','mentor.chat'),
  ('org_member','business.write'),('org_member','business.read'),('org_member','mentor.chat'),
  ('student','business.read'),('student','mentor.chat'),
  ('read_only','business.read')
on conflict do nothing;

insert into public.feature_flags (key, enabled, description) values
  ('public_signup', false, 'Open registration (otherwise invite/waitlist only). Env ENABLE_PUBLIC_SIGNUP must also be true.'),
  ('mentor_branding', false, 'Show mentor name and likeness. Env flag AND recorded likeness consent are both required.'),
  ('voice', false, 'Voice conversations (Phase 2)'),
  ('shopify', false, 'Shopify integration (Phase 4)')
on conflict (key) do nothing;

-- Prices in USD per 1M tokens. Verify against current provider pricing before launch.
insert into public.ai_model_pricing (model, provider, input_per_mtok_usd, output_per_mtok_usd, cache_read_per_mtok_usd) values
  ('claude-haiku-5-5', 'anthropic', 0.10, 0.50, 0.01),
  ('claude-sonnet-5-5', 'anthropic', 2.00, 10.00, 0.10),
  ('claude-opus-5-5', 'anthropic', 4.00, 20.00, 0.20),
  ('text-embedding-3-small', 'openai', 0.02, 0, 0),
  ('voyage-3.5-lite', 'voyage', 0.02, 0, 0)
on conflict (model) do nothing;

-- Default prototype limits (micro-USD). $20/month global, $1/day per org, $0.50/day per user.
insert into public.budget_limits (scope, scope_id, limit_micro_usd) values
  ('global_monthly', null, 20000000),
  ('org_daily', null, 1000000),
  ('user_daily', null, 500000)
on conflict do nothing;

insert into public.system_settings (key, value, description) values
  ('upload_limits', '{"max_file_mb": 25, "max_files_per_batch": 20, "allowed_mime": ["application/pdf","text/plain","text/markdown","application/vnd.openxmlformats-officedocument.wordprocessingml.document"]}', 'Knowledge upload limits'),
  ('chat_limits', '{"max_input_chars": 4000, "max_history_messages": 12, "requests_per_minute": 8, "max_output_tokens": 1500}', 'Conversation limits'),
  ('beta_mode', '{"mode": "invite_only"}', 'invite_only | waitlist | open')
on conflict (key) do nothing;
