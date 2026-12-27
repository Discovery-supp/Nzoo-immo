-- Tâches automatiques et notifications de réservation (audit du 27 déc. 2026)
-- Déjà appliquée sur le projet Supabase. Le secret interne est créé dans Vault, jamais écrit ici.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'nzoo_internal_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'nzoo_internal_secret', 'Appels internes base -> fonctions nzoo-immo');
  end if;
end $$;

create or replace function public.check_internal_secret(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'nzoo_internal_secret' and decrypted_secret = p_secret);
$$;
revoke all on function public.check_internal_secret(text) from public, anon, authenticated;
grant execute on function public.check_internal_secret(text) to service_role;

create or replace function public.call_nzoo_function(p_name text, p_body jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare secret text; req_id bigint;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'nzoo_internal_secret';
  select net.http_post(
    url := 'https://zyuvvniljjqxzgzjawlt.supabase.co/functions/v1/' || p_name,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nzoo-secret', secret),
    body := p_body, timeout_milliseconds := 20000) into req_id;
  return req_id;
end; $$;
revoke all on function public.call_nzoo_function(text, jsonb) from public, anon, authenticated;

create or replace function public.notify_booking_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare evt text;
begin
  if tg_op = 'INSERT' then evt := 'creee';
  elsif new.status is distinct from old.status then
    evt := case new.status when 'confirmee' then 'confirmee' when 'annulee' then 'annulee' else null end;
  end if;
  if evt is not null then
    begin
      perform public.call_nzoo_function('booking-notify', jsonb_build_object('booking_id', new.id, 'event', evt));
    exception when others then raise warning 'booking-notify non envoyé : %', sqlerrm;
    end;
  end if;
  return new;
end; $$;
revoke all on function public.notify_booking_change() from public, anon, authenticated;

drop trigger if exists bookings_notify on public.bookings;
create trigger bookings_notify after insert or update of status on public.bookings
  for each row execute function public.notify_booking_change();

select cron.unschedule(jobid) from cron.job where jobname in ('nzoo-expire-holds', 'nzoo-calendar-sync');
select cron.schedule('nzoo-expire-holds', '*/10 * * * *', $$select public.expire_pending_bookings()$$);
select cron.schedule('nzoo-calendar-sync', '7 * * * *', $$select public.call_nzoo_function('calendar-sync', '{"all": true}'::jsonb)$$);
