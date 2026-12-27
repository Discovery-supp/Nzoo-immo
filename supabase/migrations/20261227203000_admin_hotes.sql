-- Page Hôtes pour l'équipe : statistiques, relance, bannissement, paiements et versements.

alter table public.profiles
  add column if not exists banned_at timestamptz,
  add column if not exists ban_reason text not null default '',
  add column if not exists banned_by uuid references public.profiles (id) on delete set null;

alter table public.listings
  add column if not exists suspended_by_ban boolean not null default false;

-- Nouveau type d'incident : réservation à venir chez un hôte banni
alter table public.incidents drop constraint if exists incidents_kind_check;
alter table public.incidents add constraint incidents_kind_check check (kind in (
  'hote_annule', 'logement_different', 'acces_impossible', 'courant', 'eau', 'securite', 'proprete', 'degats', 'autre', 'hote_banni'
));

create table if not exists public.host_reminders (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  sent_by uuid references public.profiles (id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists host_reminders_host_idx on public.host_reminders (host_id, created_at desc);
alter table public.host_reminders enable row level security;
drop policy if exists host_reminders_admin on public.host_reminders;
create policy host_reminders_admin on public.host_reminders for select using (public.is_admin());

-- Un profil ne peut pas lever lui-même son bannissement
create or replace function public.guard_profile_ban()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.banned_at := old.banned_at;
    new.ban_reason := old.ban_reason;
    new.banned_by := old.banned_by;
  end if;
  return new;
end $$;
drop trigger if exists profiles_ban_guard on public.profiles;
create trigger profiles_ban_guard before update on public.profiles
  for each row execute function public.guard_profile_ban();

-- Un hôte banni ne peut ni créer ni modifier de logement
create or replace function public.guard_listing_ban()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and exists (select 1 from public.profiles p where p.id = new.host_id and p.banned_at is not null) then
    raise exception 'Ce compte hôte est suspendu par l''équipe nzoo-immo. Contactez le support.';
  end if;
  return new;
end $$;
drop trigger if exists listings_ban_guard on public.listings;
create trigger listings_ban_guard before insert or update on public.listings
  for each row execute function public.guard_listing_ban();

-- Liste des hôtes avec leur activité et leur argent
create or replace function public.admin_host_overview()
returns table (
  id uuid, full_name text, phone text, email text, created_at timestamptz,
  last_sign_in_at timestamptz, listings_total int, listings_published int,
  last_listing_update timestamptz, last_booking_at timestamptz, bookings_paid int,
  paid_total_usd numeric, payout_done_usd numeric, payout_due_usd numeric,
  last_payout_at timestamptz, banned_at timestamptz, ban_reason text, last_reminder_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe'; end if;
  return query
  select p.id, p.full_name, p.phone, u.email::text, p.created_at, u.last_sign_in_at,
    (select count(*)::int from listings l where l.host_id = p.id),
    (select count(*)::int from listings l where l.host_id = p.id and l.status = 'publie'),
    (select max(l.updated_at) from listings l where l.host_id = p.id),
    b.last_booking_at, coalesce(b.paid_count, 0), coalesce(b.paid_total, 0),
    coalesce(b.done, 0), coalesce(b.due, 0), b.last_payout_at,
    p.banned_at, p.ban_reason,
    (select max(r.created_at) from host_reminders r where r.host_id = p.id)
  from profiles p
  left join auth.users u on u.id = p.id
  left join lateral (
    select max(bk.created_at) last_booking_at,
      count(*) filter (where bk.status in ('confirmee', 'terminee'))::int paid_count,
      sum(bk.total_usd) filter (where bk.status in ('confirmee', 'terminee')) paid_total,
      sum(bk.host_payout_usd) filter (where bk.payout_status = 'verse') done,
      sum(bk.host_payout_usd) filter (where bk.payout_status = 'a_verser' and bk.status in ('confirmee', 'terminee')) due,
      max(bk.paid_out_at) last_payout_at
    from bookings bk join listings l on l.id = bk.listing_id
    where l.host_id = p.id
  ) b on true
  where p.role = 'hote' or exists (select 1 from listings l where l.host_id = p.id)
  order by p.created_at desc;
end $$;
revoke all on function public.admin_host_overview() from public, anon;
grant execute on function public.admin_host_overview() to authenticated;

-- Paiements reçus et versements d'un hôte
create or replace function public.admin_host_money(p_host_id uuid)
returns table (
  booking_id uuid, listing_title text, check_in date, check_out date, booking_status text,
  total_usd numeric, host_payout_usd numeric, payout_status text, paid_out_at timestamptz,
  payout_reference text, payment_amount numeric, payment_currency text, payment_status text,
  payment_at timestamptz, confirmed_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe'; end if;
  return query
  select bk.id, l.title, bk.check_in, bk.check_out, bk.status, bk.total_usd, bk.host_payout_usd,
    bk.payout_status, bk.paid_out_at, bk.payout_reference,
    pay.amount, pay.currency, pay.status, pay.created_at, bk.confirmed_at
  from bookings bk
  join listings l on l.id = bk.listing_id
  left join lateral (
    select * from payments pm where pm.booking_id = bk.id
    order by (pm.status = 'accepte') desc, pm.created_at desc limit 1
  ) pay on true
  where l.host_id = p_host_id and bk.status <> 'en_attente_paiement'
  order by bk.check_in desc
  limit 300;
end $$;
revoke all on function public.admin_host_money(uuid) from public, anon;
grant execute on function public.admin_host_money(uuid) to authenticated;

-- Relance : notée, puis e-mail envoyé par booking-notify
create or replace function public.admin_remind_host(p_host_id uuid, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe'; end if;
  insert into host_reminders (host_id, sent_by, note) values (p_host_id, auth.uid(), coalesce(p_note, ''));
  perform public.call_nzoo_function('booking-notify',
    jsonb_build_object('event', 'relance_hote', 'host_id', p_host_id, 'note', coalesce(p_note, '')));
end $$;
revoke all on function public.admin_remind_host(uuid, text) from public, anon;
grant execute on function public.admin_remind_host(uuid, text) to authenticated;

-- Bannir : logements retirés de la recherche, réservations à venir signalées à l'équipe
create or replace function public.admin_ban_host(p_host_id uuid, p_reason text)
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Indiquez le motif du bannissement'; end if;
  if p_host_id = auth.uid() then raise exception 'Vous ne pouvez pas vous bannir vous-même'; end if;
  update profiles set banned_at = now(), ban_reason = trim(p_reason), banned_by = auth.uid() where id = p_host_id;
  update listings set status = 'suspendu', suspended_by_ban = true
    where host_id = p_host_id and status in ('publie', 'en_attente');
  insert into incidents (booking_id, reporter_id, kind, description, within_guarantee)
  select bk.id, auth.uid(), 'hote_banni',
    'Hôte banni le ' || to_char(now() at time zone 'Africa/Kinshasa', 'DD/MM/YYYY') ||
    '. Contacter le voyageur et proposer un autre logement ou le remboursement.', true
  from bookings bk join listings l on l.id = bk.listing_id
  where l.host_id = p_host_id and bk.status = 'confirmee' and bk.check_out >= current_date
    and not exists (select 1 from incidents i where i.booking_id = bk.id and i.kind = 'hote_banni' and i.status <> 'resolu');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.admin_ban_host(uuid, text) from public, anon;
grant execute on function public.admin_ban_host(uuid, text) to authenticated;

-- Lever le bannissement : les logements retirés reviennent en ligne
create or replace function public.admin_unban_host(p_host_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé à l''équipe'; end if;
  update profiles set banned_at = null, ban_reason = '', banned_by = null where id = p_host_id;
  update listings set status = 'publie', suspended_by_ban = false
    where host_id = p_host_id and suspended_by_ban and status = 'suspendu' and verified_at is not null;
  update listings set status = 'en_attente', suspended_by_ban = false
    where host_id = p_host_id and suspended_by_ban and status = 'suspendu';
end $$;
revoke all on function public.admin_unban_host(uuid) from public, anon;
grant execute on function public.admin_unban_host(uuid) to authenticated;
