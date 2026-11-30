-- Keep the central vault synchronized as source applications receive new uploads.
create or replace function public.index_visa_case_document()
returns trigger language plpgsql security definer set search_path=public
as $$
declare c public.visa_cases;
begin
 select * into c from public.visa_cases where id=new.case_id;
 if not found then return new; end if;
 insert into public.document_customers(source_type,source_id,full_name,phone)
 values('visa_case',c.id,c.customer_full_name,c.customer_phone)
 on conflict(source_type,source_id) do update set full_name=excluded.full_name,phone=excluded.phone,updated_at=now();
 insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,mime_type,source_app,source_record_id,uploaded_by,created_at)
 select id,'other_documents',new.original_filename,'visa-case-documents',new.storage_path,new.mime_type,'VISA',new.id::text,new.uploaded_by,new.uploaded_at
 from public.document_customers where source_type='visa_case' and source_id=c.id
 on conflict(storage_bucket,storage_path) do nothing;
 return new;
end $$;
drop trigger if exists index_visa_case_document on public.case_documents;
create trigger index_visa_case_document after insert on public.case_documents for each row execute function public.index_visa_case_document();

create or replace function public.index_employee_passport()
returns trigger language plpgsql security definer set search_path=public
as $$
declare company_label text;
begin
 if nullif(new.passport_path,'') is null then return new; end if;
 select name into company_label from public.companies where id=new.company_id;
 insert into public.document_customers(source_type,source_id,full_name,phone,company_name)
 values('company_employee',new.id,new.full_name,new.phone,coalesce(company_label,''))
 on conflict(source_type,source_id) do update set full_name=excluded.full_name,phone=excluded.phone,company_name=excluded.company_name,updated_at=now();
 insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,source_app,source_record_id)
 select id,'passports','Passport','employee-passports',new.passport_path,'Customers - Organization',new.id::text
 from public.document_customers where source_type='company_employee' and source_id=new.id
 on conflict(storage_bucket,storage_path) do nothing;
 return new;
end $$;
drop trigger if exists index_company_employee_passport on public.company_employees;
create trigger index_company_employee_passport after insert or update of passport_path on public.company_employees for each row execute function public.index_employee_passport();

create or replace function public.index_company_employee_attachment()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.document_customers(source_type,source_id,full_name,phone,company_name)
 select 'company_employee',e.id,e.full_name,e.phone,coalesce(c.name,'')
 from public.company_employees e left join public.companies c on c.id=e.company_id where e.id=new.employee_id
 on conflict(source_type,source_id) do nothing;
 insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,mime_type,file_size,source_app,source_record_id)
 select id,'other_documents',new.file_name,'employee-passports',new.file_path,new.mime_type,new.file_size,'Customers - Organization',new.id::text
 from public.document_customers where source_type='company_employee' and source_id=new.employee_id
 on conflict(storage_bucket,storage_path) do nothing;
 return new;
end $$;
drop trigger if exists index_company_employee_attachment on public.company_employee_attachments;
create trigger index_company_employee_attachment after insert on public.company_employee_attachments for each row execute function public.index_company_employee_attachment();

create or replace function public.index_individual_customer_files()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.document_customers(source_type,source_id,full_name,phone)
 values('individual_customer',new.id,new.full_name,new.phone)
 on conflict(source_type,source_id) do update set full_name=excluded.full_name,phone=excluded.phone,updated_at=now();
 if nullif(new.passport_path,'') is not null then
  insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,source_app,source_record_id)
  select id,'passports','Passport','employee-passports',new.passport_path,'Customers - Organization',new.id::text
  from public.document_customers where source_type='individual_customer' and source_id=new.id
  on conflict(storage_bucket,storage_path) do nothing;
 end if;
 return new;
end $$;
drop trigger if exists index_individual_customer_files on public.individual_customers;
create trigger index_individual_customer_files after insert or update of passport_path on public.individual_customers for each row execute function public.index_individual_customer_files();

create or replace function public.index_individual_customer_attachment()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.document_customers(source_type,source_id,full_name,phone)
 select 'individual_customer',id,full_name,phone from public.individual_customers where id=new.customer_id
 on conflict(source_type,source_id) do nothing;
 insert into public.document_files(customer_id,folder,file_name,storage_bucket,storage_path,mime_type,file_size,source_app,source_record_id)
 select id,'other_documents',new.file_name,'employee-passports',new.file_path,new.mime_type,new.file_size,'Customers - Organization',new.id::text
 from public.document_customers where source_type='individual_customer' and source_id=new.customer_id
 on conflict(storage_bucket,storage_path) do nothing;
 return new;
end $$;
drop trigger if exists index_individual_customer_attachment on public.individual_customer_attachments;
create trigger index_individual_customer_attachment after insert on public.individual_customer_attachments for each row execute function public.index_individual_customer_attachment();
