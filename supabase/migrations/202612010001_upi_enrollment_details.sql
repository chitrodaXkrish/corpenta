alter table public.profiles add column if not exists email text;

-- Keep enrollment contact information with the student's Supabase profile.
-- Payment audit stores the Drive file reference and upload state only, never image bytes.

create or replace function public.confirm_manual_upi_payment(p_payment_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare payment_row public.payments%rowtype;
begin
  select * into payment_row from public.payments where id=p_payment_id for update;
  if not found or payment_row.provider<>'upi_manual' then raise exception 'unknown manual UPI payment'; end if;
  if payment_row.status='succeeded' then return false; end if;
  if payment_row.status<>'pending' or coalesce(payment_row.audit->>'drive_file_id','')='' then
    raise exception 'payment is not ready for confirmation';
  end if;
  update public.payments set status='succeeded',verified_at=now(),updated_at=now() where id=p_payment_id;
  insert into public.enrollments(student_id,course_id,payment_id,status,activated_at)
  values(payment_row.student_id,payment_row.course_id,payment_row.id,'active',now())
  on conflict(student_id,course_id) do update set status='active',payment_id=excluded.payment_id,activated_at=excluded.activated_at,updated_at=now();
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(null,'payment.confirmed','payment',payment_row.id,jsonb_build_object('provider','upi_manual'));
  return true;
end $$;
revoke all on function public.confirm_manual_upi_payment(uuid) from public,anon,authenticated;
grant execute on function public.confirm_manual_upi_payment(uuid) to service_role;
