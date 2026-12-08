-- Development migration; review and apply to isolated database before deployment.
create table if not exists public.uxnest_audit_jobs (
 id uuid primary key default gen_random_uuid(),
 account_id text not null,
 request_key uuid not null,
 url text not null,
 title text not null default '',
 keywords text not null default '',
 status text not null default 'queued' check (status in ('queued','running','finalizing','completed','failed','cancelled')),
 stage integer not null default 0 check (stage >= 0),
 total integer check (total > 0),
 checkpoint jsonb not null default '{}'::jsonb,
 lease_until timestamptz,
 lease_token uuid,
 report_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(account_id,request_key)
);
alter table public.uxnest_audit_jobs enable row level security;
revoke all on public.uxnest_audit_jobs from anon, authenticated;
grant select, insert, update, delete on public.uxnest_audit_jobs to service_role;
create unique index if not exists uxnest_one_active_job on public.uxnest_audit_jobs(account_id) where status in ('queued','running','finalizing');
create or replace function public.uxnest_claim_audit_job()
returns setof public.uxnest_audit_jobs
language sql security invoker set search_path = ''
as $$
 update public.uxnest_audit_jobs j
 set status = 'running', lease_until = now() + interval '90 seconds', lease_token = gen_random_uuid(), updated_at = now()
 where j.id = (
   select q.id from public.uxnest_audit_jobs q
   where q.status = 'queued' or (q.status = 'running' and q.lease_until < now())
   order by q.created_at for update skip locked limit 1
 )
 returning j.*;
$$;
revoke all on function public.uxnest_claim_audit_job() from public, anon, authenticated;
grant execute on function public.uxnest_claim_audit_job() to service_role;
