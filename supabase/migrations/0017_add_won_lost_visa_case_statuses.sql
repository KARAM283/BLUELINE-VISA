alter table public.visa_cases
  drop constraint if exists visa_cases_status_check;

alter table public.visa_cases
  add constraint visa_cases_status_check
  check (status in ('open', 'on_hold', 'completed', 'cancelled', 'won', 'lost'));
