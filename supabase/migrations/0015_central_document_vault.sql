-- Central customer document vault. Existing objects remain in their original private buckets;
-- this migration indexes them centrally without copying or exposing the files.
create table if not exists public.document_customers (
 id uuid primary key default gen_random_uuid(),
 source_type text not null check (source_type in ('visa_case','company_employee','individual_customer')),
 source_id uuid not null,
 full_name text not null,
 phone text,
 company_name text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(source_type,source_id)
);
create index if not exists document_customers_name_idx on public.document_customers using gin (to_tsvector('simple',full_name));
create table if not exists public.document_files (
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references public.document_customers(id) on delete cascade,
 folder text not null check(folder in ('passports','other_documents')),
 file_name text not null,
 storage_bucket text not null,
 storage_path text not null,
 mime_type text,
 file_size bigint,
 family_member_name text,
 source_app text not null default 'Documents',
 source_record_id text,
 uploaded_by uuid references auth.users(id) on delete set null default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(storage_bucket,storage_path)
);
create index if not exists document_files_customer_folder_idx on public.document_files(customer_id,folder,created_at desc);
create table if not exists public.document_activity (
 id bigint generated always as identity primary key,
 customer_id uuid references public.document_customers(id) on delete set null,
 file_id uuid,
 actor_id uuid references auth.users(id) on delete set null default auth.uid(),
 action text not null,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists document_activity_created_idx on public.document_activity(created_at desc);
alter table public.document_customers enable row level security;
alter table public.document_files enable row level security;
alter table public.document_activity enable row level security;
grant select,insert,update,delete on public.document_customers,public.document_files to authenticated;
grant select,insert on public.document_activity to authenticated;
drop policy if exists "workspace document customers access" on public.document_customers;
create policy "workspace document customers access" on public.document_customers for all to authenticated using(auth.uid() is not null) with check(auth.uid() is not null);
drop policy if exists "workspace document files access" on public.document_files;
create policy "workspace document files access" on public.document_files for all to authenticated using(auth.uid() is not null) with check(uploaded_by=auth.uid() or public.can_manage_cases());
drop policy if exists "workspace document activity read" on public.document_activity;
create policy "workspace document activity read" on public.document_activity for select to authenticated using(auth.uid() is not null);
drop policy if exists "workspace document activity insert" on public.document_activity;
create policy "workspace document activity insert" on public.document_activity for insert to authenticated with check(actor_id=auth.uid());

insert into storage.buckets(id,name,public,file_size_limit)
values('workspace-documents','workspace-documents',false,20971520)
on conflict(id) do update set public=false,file_size_limit=20971520;
drop policy if exists "workspace documents authenticated access" on storage.objects;
create policy "workspace documents authenticated access" on storage.objects for all to authenticated using(bucket_id='workspace-documents') with check(bucket_id='workspace-documents');

-- Index existing VISA case files without moving their bytes.
insert into public.document_customers(source_type,source_id,full_name,phone)
select 'visa_case',id,customer_full_name,customer_phone from public.visa_cases
on conflict(source_type,source_id) do update set full_name=excluded.full_name,phone=excluded.phone,updated_at=now();
insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,mime_type,source_app,source_record_id,uploaded_by,created_at)
select c.id,'other_documents',d.original_filename,'visa-case-documents',d.storage_path,d.mime_type,'VISA',d.id::text,d.uploaded_by,d.uploaded_at
from public.case_documents d join public.document_customers c on c.source_type='visa_case' and c.source_id=d.case_id
on conflict(storage_bucket,storage_path) do nothing;

-- Index customer passports and attachments in the existing employee-passports bucket.
do $$
begin
 if to_regclass('public.company_employees') is not null then
  execute $q$insert into public.document_customers(source_type,source_id,full_name,phone,company_name)
   select 'company_employee',e.id,e.full_name,e.phone,coalesce(c.name,'')
   from public.company_employees e left join public.companies c on c.id=e.company_id
   on conflict(source_type,source_id) do update set full_name=excluded.full_name,phone=excluded.phone,company_name=excluded.company_name,updated_at=now()$q$;
  execute $q$insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,source_app,source_record_id)
   select dc.id,'passports','Passport','employee-passports',e.passport_path,'Customers - Organization',e.id::text
   from public.company_employees e join public.document_customers dc on dc.source_type='company_employee' and dc.source_id=e.id
   where nullif(e.passport_path,'') is not null on conflict(storage_bucket,storage_path) do nothing$q$;
  if to_regclass('public.company_employee_attachments') is not null then
   execute $q$insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,mime_type,file_size,source_app,source_record_id)
    select dc.id,'other_documents',a.file_name,'employee-passports',a.file_path,a.mime_type,a.file_size,'Customers - Organization',a.id::text
    from public.company_employee_attachments a join public.document_customers dc on dc.source_type='company_employee' and dc.source_id=a.employee_id
    on conflict(storage_bucket,storage_path) do nothing$q$;
  end if;
 end if;
 if to_regclass('public.individual_customers') is not null then
  execute $q$insert into public.document_customers(source_type,source_id,full_name,phone)
   select 'individual_customer',i.id,i.full_name,i.phone from public.individual_customers i
   on conflict(source_type,source_id) do update set full_name=excluded.full_name,phone=excluded.phone,updated_at=now()$q$;
  execute $q$insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,source_app,source_record_id)
   select dc.id,'passports','Passport','employee-passports',i.passport_path,'Customers - Organization',i.id::text
   from public.individual_customers i join public.document_customers dc on dc.source_type='individual_customer' and dc.source_id=i.id
   where nullif(i.passport_path,'') is not null on conflict(storage_bucket,storage_path) do nothing$q$;
  if to_regclass('public.individual_customer_attachments') is not null then
   execute $q$insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,mime_type,file_size,source_app,source_record_id)
    select dc.id,'other_documents',a.file_name,'employee-passports',a.file_path,a.mime_type,a.file_size,'Customers - Organization',a.id::text
    from public.individual_customer_attachments a join public.document_customers dc on dc.source_type='individual_customer' and dc.source_id=a.customer_id
    on conflict(storage_bucket,storage_path) do nothing$q$;
  end if;
 end if;
end $$;
