-- Platform beta invitations: an invitation without an organization grants
-- sign-up permission only (the invitee gets their own private workspace).
alter table public.invitations alter column organization_id drop not null;
