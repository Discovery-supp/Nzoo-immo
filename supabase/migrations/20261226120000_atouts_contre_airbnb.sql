-- ============================================================================
-- nzoo-immo : les atouts face à Airbnb
-- Chaque bloc répond à une plainte relevée chez Airbnb (voir docs/atouts.md).
-- Rejouable : chaque instruction peut être relancée sans casser la base.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Réglages : commission payée par l'hôte, taux USD/CDF, support WhatsApp
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'app_settings' and column_name = 'host_fee_rate'
  ) then
    alter table public.app_settings
      add column host_fee_rate numeric(5,4) not null default 0.10
        check (host_fee_rate >= 0 and host_fee_rate <= 0.30);
    -- Le voyageur paie le prix affiché, sans frais ajoutés au paiement.
    update public.app_settings set service_fee_rate = 0;
    alter table public.app_settings alter column service_fee_rate set default 0;
  end if;
end $$;

alter table public.app_settings
  add column if not exists usd_to_cdf_rate numeric(10,2) check (usd_to_cdf_rate is null or usd_to_cdf_rate > 0),
  add column if not exists support_whatsapp text not null default '',
  add column if not exists support_hours text not null default '7 h à 22 h, 7 jours sur 7',
  add column if not exists support_reply_minutes integer not null default 30 check (support_reply_minutes between 5 and 1440),
  add column if not exists issue_window_hours integer not null default 2 check (issue_window_hours between 1 and 48),
  add column if not exists payout_delay_hours integer not null default 24 check (payout_delay_hours between 0 and 240),
  add column if not exists airport_pickup_price_usd numeric(10,2) check (airport_pickup_price_usd is null or airport_pickup_price_usd >= 0);

-- ---------------------------------------------------------------------------
-- 2. Profils : identité vérifiée par l'équipe, numéro mobile money de l'hôte
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists id_verified_at timestamptz,
  add column if not exists payout_method text check (payout_method in ('orange_money', 'mpesa', 'airtel_money', 'afrimoney')),
  add column if not exists payout_number text not null default '';

create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if auth.uid() is null or public.is_admin() then
    return new; -- console Supabase, clé serveur ou équipe
  end if;
  -- Seule l'équipe marque une identité comme vérifiée
  new.id_verified_at := old.id_verified_at;
  if new.role is distinct from old.role then
    if old.role = 'voyageur' and new.role = 'hote' and old.id = auth.uid() then
      return new;
    end if;
    raise exception 'Changement de rôle non autorisé';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Logements : fiche réalité complète, réductions longue durée, annulation
-- ---------------------------------------------------------------------------
alter table public.listings
  add column if not exists wifi_mbps smallint check (wifi_mbps is null or wifi_mbps between 0 and 2000),
  add column if not exists has_hot_water boolean not null default false,
  add column if not exists generator_hours_per_day smallint check (generator_hours_per_day is null or generator_hours_per_day between 0 and 24),
  add column if not exists generator_fuel_included boolean not null default false,
  add column if not exists weekly_discount_pct smallint not null default 0 check (weekly_discount_pct between 0 and 50),
  add column if not exists monthly_discount_pct smallint not null default 0 check (monthly_discount_pct between 0 and 60),
  add column if not exists cancellation_policy text not null default 'moderee'
    check (cancellation_policy in ('flexible', 'moderee', 'stricte')),
  add column if not exists ownership_checked boolean not null default false,
  add column if not exists photos_by_team boolean not null default false;

create or replace function public.guard_listing_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  new.host_id := old.host_id;
  new.verified_at := old.verified_at;
  new.verified_by := old.verified_by;
  new.verification_notes := old.verification_notes;
  new.ownership_checked := old.ownership_checked;
  new.photos_by_team := old.photos_by_team;

  if new.status is distinct from old.status
     and not (new.status in ('brouillon', 'en_attente') and old.status in ('brouillon', 'en_attente', 'refuse', 'publie')) then
    raise exception 'Seule l''équipe nzoo-immo peut publier, refuser ou suspendre un logement';
  end if;

  -- Toute modification de la réalité sur place renvoie le logement en vérification
  if old.status = 'publie' and new.status = 'publie' and (
       new.snel_hours_per_day is distinct from old.snel_hours_per_day
    or new.has_generator is distinct from old.has_generator
    or new.generator_hours_per_day is distinct from old.generator_hours_per_day
    or new.generator_fuel_included is distinct from old.generator_fuel_included
    or new.has_solar is distinct from old.has_solar
    or new.water_source is distinct from old.water_source
    or new.has_water_tank is distinct from old.has_water_tank
    or new.has_hot_water is distinct from old.has_hot_water
    or new.has_wifi is distinct from old.has_wifi
    or new.wifi_mbps is distinct from old.wifi_mbps
    or new.security_features is distinct from old.security_features
    or new.rainy_season_access is distinct from old.rainy_season_access
    or new.commune is distinct from old.commune
    or new.quartier is distinct from old.quartier
  ) then
    new.status := 'en_attente';
    new.verified_at := null;
  end if;
  return new;
end;
$$;

create or replace function public.guard_listing_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.host_id := auth.uid();
    new.verified_at := null;
    new.verified_by := null;
    new.verification_notes := '';
    new.ownership_checked := false;
    new.photos_by_team := false;
    if new.status not in ('brouillon', 'en_attente') then
      new.status := 'brouillon';
    end if;
  end if;
  return new;
end;
$$;

-- Origine d'un jour bloqué : l'hôte, ou un calendrier importé (Airbnb, Booking…)
alter table public.blocked_dates
  add column if not exists source text not null default 'hote' check (source in ('hote', 'ical'));

-- Lien du calendrier Airbnb ou Booking de l'hôte (privé)
create table if not exists public.listing_calendar_sync (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  import_url text not null default '',
  last_synced_at timestamptz,
  last_result text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.listing_calendar_sync enable row level security;

drop policy if exists calendar_sync_host on public.listing_calendar_sync;
create policy calendar_sync_host on public.listing_calendar_sync
  for all using (exists (
    select 1 from public.listings l
    where l.id = listing_calendar_sync.listing_id and (l.host_id = auth.uid() or public.is_admin())
  ))
  with check (exists (
    select 1 from public.listings l
    where l.id = listing_calendar_sync.listing_id and (l.host_id = auth.uid() or public.is_admin())
  ));

-- ---------------------------------------------------------------------------
-- 4. Réservations : prix final, versement de l'hôte, diaspora, remboursements
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column if not exists discount_usd numeric(10,2) not null default 0,
  add column if not exists host_fee_usd numeric(10,2) not null default 0,
  add column if not exists host_payout_usd numeric(10,2) not null default 0,
  add column if not exists cancellation_policy text not null default 'moderee',
  add column if not exists on_behalf_name text not null default '',
  add column if not exists on_behalf_phone text not null default '',
  add column if not exists company_name text not null default '',
  add column if not exists wants_airport_pickup boolean not null default false,
  add column if not exists arrived_at timestamptz,
  add column if not exists cancelled_by text check (cancelled_by in ('voyageur', 'hote', 'equipe', 'systeme')),
  add column if not exists cancel_reason text not null default '',
  add column if not exists refund_usd numeric(10,2) not null default 0,
  add column if not exists refund_status text not null default 'aucun' check (refund_status in ('aucun', 'a_rembourser', 'rembourse')),
  add column if not exists payout_status text not null default 'a_verser' check (payout_status in ('a_verser', 'verse', 'annule')),
  add column if not exists paid_out_at timestamptz,
  add column if not exists payout_reference text not null default '';

create or replace function public.expire_pending_bookings()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  update public.bookings
     set status = 'annulee', cancelled_at = now(), cancelled_by = 'systeme', payout_status = 'annule'
   where status = 'en_attente_paiement' and expires_at < now();
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Devis : prix affiché = prix payé. La commission est retenue sur le versement
-- de l'hôte, jamais sur le ménage.
drop function if exists public.quote_booking(uuid, date, date);
create function public.quote_booking(p_listing_id uuid, p_check_in date, p_check_out date)
returns table (
  nights integer,
  price_per_night_usd numeric,
  subtotal_usd numeric,
  discount_usd numeric,
  discount_label text,
  cleaning_fee_usd numeric,
  service_fee_usd numeric,
  total_usd numeric,
  host_fee_usd numeric,
  host_payout_usd numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  l public.listings;
  s public.app_settings;
  n integer;
  sub numeric;
  disc numeric := 0;
  label text := '';
  base numeric;
  guest_fee numeric;
  host_fee numeric;
begin
  select * into l from public.listings where id = p_listing_id and status = 'publie';
  if not found then
    raise exception 'Logement introuvable ou non publié';
  end if;
  if p_check_out <= p_check_in then
    raise exception 'La date de départ doit suivre la date d''arrivée';
  end if;
  select * into s from public.app_settings where id;
  n := p_check_out - p_check_in;
  sub := round(l.price_per_night_usd * n, 2);
  if n >= 28 and l.monthly_discount_pct > 0 then
    disc := round(sub * l.monthly_discount_pct / 100.0, 2);
    label := format('Réduction au mois (-%s %%)', l.monthly_discount_pct);
  elsif n >= 7 and l.weekly_discount_pct > 0 then
    disc := round(sub * l.weekly_discount_pct / 100.0, 2);
    label := format('Réduction à la semaine (-%s %%)', l.weekly_discount_pct);
  end if;
  base := sub - disc;
  guest_fee := round(base * coalesce(s.service_fee_rate, 0), 2);
  host_fee := round(base * coalesce(s.host_fee_rate, 0.10), 2);
  return query select
    n, l.price_per_night_usd, sub, disc, label, l.cleaning_fee_usd, guest_fee,
    base + l.cleaning_fee_usd + guest_fee,
    host_fee,
    base + l.cleaning_fee_usd - host_fee;
end;
$$;

drop function if exists public.create_booking(uuid, date, date, integer, text, text);
drop function if exists public.create_booking(uuid, date, date, integer, text, text, text, text, text, boolean);
create function public.create_booking(
  p_listing_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_phone text default '',
  p_message text default '',
  p_on_behalf_name text default '',
  p_on_behalf_phone text default '',
  p_company text default '',
  p_airport_pickup boolean default false
)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  l public.listings;
  q record;
  hold integer;
  b public.bookings;
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous pour réserver';
  end if;

  perform public.expire_pending_bookings();

  select * into l from public.listings where id = p_listing_id and status = 'publie' for update;
  if not found then
    raise exception 'Logement introuvable ou non publié';
  end if;
  if l.host_id = auth.uid() then
    raise exception 'Vous ne pouvez pas réserver votre propre logement';
  end if;
  if p_check_in < current_date then
    raise exception 'La date d''arrivée est déjà passée';
  end if;
  if p_check_out - p_check_in < l.min_nights then
    raise exception 'Ce logement demande au moins % nuit(s)', l.min_nights;
  end if;
  if p_check_out - p_check_in > 90 then
    raise exception 'Un séjour dure au plus 90 nuits';
  end if;
  if p_guests < 1 or p_guests > l.max_guests then
    raise exception 'Ce logement accueille au plus % personne(s)', l.max_guests;
  end if;
  if exists (
    select 1 from public.blocked_dates
    where listing_id = p_listing_id and day >= p_check_in and day < p_check_out
  ) then
    raise exception 'Certaines de ces dates ne sont pas disponibles';
  end if;
  if coalesce(p_on_behalf_name, '') <> '' and coalesce(p_on_behalf_phone, '') = '' then
    raise exception 'Indiquez le téléphone de la personne qui séjourne';
  end if;

  select * into q from public.quote_booking(p_listing_id, p_check_in, p_check_out);
  select payment_hold_minutes into hold from public.app_settings where id;

  begin
    insert into public.bookings (
      listing_id, guest_id, check_in, check_out, guests,
      price_per_night_usd, cleaning_fee_usd, service_fee_usd, total_usd,
      discount_usd, host_fee_usd, host_payout_usd, cancellation_policy,
      status, guest_phone, guest_message, expires_at,
      on_behalf_name, on_behalf_phone, company_name, wants_airport_pickup
    ) values (
      p_listing_id, auth.uid(), p_check_in, p_check_out, p_guests,
      q.price_per_night_usd, q.cleaning_fee_usd, q.service_fee_usd, q.total_usd,
      q.discount_usd, q.host_fee_usd, q.host_payout_usd, l.cancellation_policy,
      'en_attente_paiement', left(coalesce(p_phone, ''), 30), left(coalesce(p_message, ''), 1000),
      now() + make_interval(mins => coalesce(hold, 30)),
      left(coalesce(p_on_behalf_name, ''), 120), left(coalesce(p_on_behalf_phone, ''), 30),
      left(coalesce(p_company, ''), 160), coalesce(p_airport_pickup, false)
    )
    returning * into b;
  exception when exclusion_violation then
    raise exception 'Ces dates viennent d''être réservées par quelqu''un d''autre';
  end;

  return b;
end;
$$;

-- Remboursement prévu selon la politique affichée avant la réservation
create or replace function public.refund_for(p_policy text, p_total numeric, p_check_in date, p_at timestamptz default now())
returns numeric
language sql
stable
set search_path = public
as $$
  select case
    when p_at >= (p_check_in::timestamp at time zone 'Africa/Kinshasa') then 0
    when p_policy = 'flexible' and p_at <= (p_check_in::timestamp at time zone 'Africa/Kinshasa') - interval '1 day' then p_total
    when p_policy = 'flexible' then round(p_total * 0.5, 2)
    when p_policy = 'moderee' and p_at <= (p_check_in::timestamp at time zone 'Africa/Kinshasa') - interval '5 days' then p_total
    when p_policy = 'moderee' then round(p_total * 0.5, 2)
    when p_policy = 'stricte' and p_at <= (p_check_in::timestamp at time zone 'Africa/Kinshasa') - interval '7 days' then round(p_total * 0.5, 2)
    else 0
  end;
$$;

drop function if exists public.cancel_booking(uuid);
drop function if exists public.cancel_booking(uuid, text);
create function public.cancel_booking(p_booking_id uuid, p_reason text default '')
returns public.bookings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
  refund numeric;
  by_whom text;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Réservation introuvable';
  end if;
  if not (b.guest_id = auth.uid() or public.is_admin()) then
    raise exception 'Action non autorisée';
  end if;
  by_whom := case when b.guest_id = auth.uid() then 'voyageur' else 'equipe' end;

  if b.status = 'en_attente_paiement' then
    update public.bookings
       set status = 'annulee', cancelled_at = now(), cancelled_by = by_whom,
           cancel_reason = left(coalesce(p_reason, ''), 500), payout_status = 'annule'
     where id = b.id returning * into b;
    return b;
  end if;

  if b.status = 'confirmee' then
    if b.arrived_at is not null and not public.is_admin() then
      raise exception 'Le séjour a commencé : signalez le problème à l''équipe, qui vous répond sur WhatsApp';
    end if;
    refund := public.refund_for(b.cancellation_policy, b.total_usd, b.check_in);
    if public.is_admin() then
      refund := b.total_usd; -- l'équipe annule et rembourse en entier
    end if;
    update public.bookings
       set status = 'annulee', cancelled_at = now(), cancelled_by = by_whom,
           cancel_reason = left(coalesce(p_reason, ''), 500),
           refund_usd = refund,
           refund_status = case when refund > 0 then 'a_rembourser' else 'aucun' end,
           -- L'hôte garde sa part de ce que le voyageur ne récupère pas
           host_payout_usd = case when b.total_usd > 0
             then round((b.total_usd - refund) * b.host_payout_usd / b.total_usd, 2) else 0 end,
           host_fee_usd = case when b.total_usd > 0
             then round((b.total_usd - refund) * b.host_fee_usd / b.total_usd, 2) else 0 end,
           payout_status = case when refund >= b.total_usd then 'annule' else payout_status end
     where id = b.id returning * into b;
    return b;
  end if;

  raise exception 'Cette réservation ne peut plus être annulée';
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Incidents : relogement garanti et problèmes signalés pendant le séjour
-- ---------------------------------------------------------------------------
create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in (
    'hote_annule', 'logement_different', 'acces_impossible', 'courant', 'eau', 'securite', 'proprete', 'degats', 'autre'
  )),
  description text not null default '',
  within_guarantee boolean not null default false,
  status text not null default 'ouvert' check (status in ('ouvert', 'en_cours', 'resolu')),
  resolution text not null default '',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists incidents_booking_idx on public.incidents (booking_id);
create index if not exists incidents_status_idx on public.incidents (status, created_at desc);

alter table public.incidents enable row level security;

drop policy if exists incidents_select on public.incidents;
create policy incidents_select on public.incidents
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b join public.listings l on l.id = b.listing_id
      where b.id = incidents.booking_id and (b.guest_id = auth.uid() or l.host_id = auth.uid())
    )
  );

-- Le voyageur confirme qu'il est arrivé : début du délai de garantie et du versement
create or replace function public.mark_arrived(p_booking_id uuid)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  update public.bookings
     set arrived_at = coalesce(arrived_at, now())
   where id = p_booking_id
     and guest_id = auth.uid()
     and status = 'confirmee'
     and current_date >= check_in - 1
     and current_date <= check_out
  returning * into b;
  if not found then
    raise exception 'Vous pourrez confirmer votre arrivée le jour du séjour';
  end if;
  return b;
end;
$$;

create or replace function public.report_incident(p_booking_id uuid, p_kind text, p_description text)
returns public.incidents
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
  win integer;
  i public.incidents;
  in_window boolean;
begin
  select * into b from public.bookings where id = p_booking_id;
  if not found or not (b.guest_id = auth.uid() or public.is_admin()) then
    raise exception 'Réservation introuvable';
  end if;
  if b.status not in ('confirmee', 'terminee') then
    raise exception 'Seul un séjour payé peut faire l''objet d''un signalement';
  end if;
  if char_length(coalesce(p_description, '')) < 10 then
    raise exception 'Décrivez le problème en quelques mots (10 caractères au moins)';
  end if;
  select issue_window_hours into win from public.app_settings where id;
  in_window := p_kind in ('logement_different', 'acces_impossible')
    and (b.arrived_at is null or now() <= b.arrived_at + make_interval(hours => coalesce(win, 2)))
    and current_date <= b.check_in + 1;
  insert into public.incidents (booking_id, reporter_id, kind, description, within_guarantee)
  values (p_booking_id, auth.uid(), p_kind, left(p_description, 2000), in_window)
  returning * into i;
  return i;
end;
$$;

-- L'hôte annule : le voyageur est remboursé en entier et relogé par l'équipe
create or replace function public.host_cancel_booking(p_booking_id uuid, p_reason text)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  select b2.* into b
  from public.bookings b2 join public.listings l on l.id = b2.listing_id
  where b2.id = p_booking_id and (l.host_id = auth.uid() or public.is_admin())
  for update of b2;
  if not found then
    raise exception 'Réservation introuvable';
  end if;
  if b.status not in ('en_attente_paiement', 'confirmee') then
    raise exception 'Cette réservation n''est plus active';
  end if;
  if char_length(coalesce(p_reason, '')) < 10 then
    raise exception 'Expliquez la raison au voyageur (10 caractères au moins)';
  end if;
  update public.bookings
     set status = 'annulee', cancelled_at = now(), cancelled_by = 'hote',
         cancel_reason = left(p_reason, 500),
         refund_usd = case when b.status = 'confirmee' then b.total_usd else 0 end,
         refund_status = case when b.status = 'confirmee' then 'a_rembourser' else 'aucun' end,
         host_payout_usd = 0, host_fee_usd = 0, payout_status = 'annule'
   where id = b.id
  returning * into b;
  if b.refund_usd > 0 then
    insert into public.incidents (booking_id, reporter_id, kind, description, within_guarantee)
    values (b.id, auth.uid(), 'hote_annule', 'Annulation par l''hôte : ' || left(p_reason, 500), true);
  end if;
  return b;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. État des lieux photo à l'arrivée et au départ (stockage privé)
-- ---------------------------------------------------------------------------
create table if not exists public.stay_photos (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  moment text not null check (moment in ('arrivee', 'depart')),
  storage_path text not null,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists stay_photos_booking_idx on public.stay_photos (booking_id, moment);

create or replace function public.can_access_booking(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1 from public.bookings b join public.listings l on l.id = b.listing_id
    where b.id = p_booking_id and (b.guest_id = auth.uid() or l.host_id = auth.uid())
  );
$$;

alter table public.stay_photos enable row level security;

drop policy if exists stay_photos_select on public.stay_photos;
create policy stay_photos_select on public.stay_photos
  for select using (public.can_access_booking(booking_id));

drop policy if exists stay_photos_insert on public.stay_photos;
create policy stay_photos_insert on public.stay_photos
  for insert with check (
    uploaded_by = auth.uid()
    and public.can_access_booking(booking_id)
    and exists (select 1 from public.bookings b where b.id = booking_id and b.status in ('confirmee', 'terminee'))
  );
-- Pas de suppression : l'état des lieux sert de preuve.

insert into storage.buckets (id, name, public)
values ('stay-photos', 'stay-photos', false)
on conflict (id) do nothing;

drop policy if exists "stay photos read" on storage.objects;
create policy "stay photos read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'stay-photos'
    and public.can_access_booking(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "stay photos upload" on storage.objects;
create policy "stay photos upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'stay-photos'
    and public.can_access_booking(((storage.foldername(name))[1])::uuid)
  );

-- ---------------------------------------------------------------------------
-- 7. Avis : seulement après un séjour payé, et jamais retirés
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null default '',
  rating smallint not null check (rating between 1 and 5),
  reality_matched boolean not null default true,
  comment text not null default '',
  host_reply text not null default '',
  host_replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reviews_listing_idx on public.reviews (listing_id, created_at desc);

alter table public.reviews enable row level security;

drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews
  for select using (exists (
    select 1 from public.listings l
    where l.id = reviews.listing_id and (l.status = 'publie' or l.host_id = auth.uid() or public.is_admin())
  ));
-- Pas d'écriture directe, pas de suppression : tout passe par les fonctions.

create or replace function public.leave_review(p_booking_id uuid, p_rating integer, p_reality_matched boolean, p_comment text)
returns public.reviews
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
  r public.reviews;
  name text;
begin
  select * into b from public.bookings where id = p_booking_id and guest_id = auth.uid();
  if not found then
    raise exception 'Réservation introuvable';
  end if;
  if b.status not in ('confirmee', 'terminee') then
    raise exception 'Seul un séjour payé peut recevoir un avis';
  end if;
  if current_date < b.check_out then
    raise exception 'Vous pourrez laisser un avis à la fin du séjour';
  end if;
  if current_date > b.check_out + 30 then
    raise exception 'Le délai pour laisser un avis (30 jours) est passé';
  end if;
  if p_rating < 1 or p_rating > 5 then
    raise exception 'La note va de 1 à 5';
  end if;
  select split_part(coalesce(nullif(full_name, ''), 'Voyageur'), ' ', 1) into name from public.profiles where id = auth.uid();
  begin
    insert into public.reviews (booking_id, listing_id, author_id, author_name, rating, reality_matched, comment)
    values (b.id, b.listing_id, auth.uid(), coalesce(name, 'Voyageur'), p_rating, coalesce(p_reality_matched, true), left(coalesce(p_comment, ''), 2000))
    returning * into r;
  exception when unique_violation then
    raise exception 'Vous avez déjà laissé un avis pour ce séjour';
  end;
  update public.bookings set status = 'terminee' where id = b.id and status = 'confirmee';
  return r;
end;
$$;

create or replace function public.reply_review(p_review_id uuid, p_reply text)
returns public.reviews
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r public.reviews;
begin
  update public.reviews rv
     set host_reply = left(p_reply, 1500), host_replied_at = now()
    from public.listings l
   where rv.id = p_review_id
     and l.id = rv.listing_id
     and l.host_id = auth.uid()
     and rv.host_replied_at is null
     and char_length(coalesce(p_reply, '')) >= 2
  returning rv.* into r;
  if r.id is null then
    raise exception 'Réponse impossible : vous avez déjà répondu ou cet avis ne concerne pas votre logement';
  end if;
  return r;
end;
$$;

create or replace view public.listing_review_stats
with (security_invoker = on) as
  select listing_id,
         count(*)::integer as review_count,
         round(avg(rating)::numeric, 1) as avg_rating,
         round(100.0 * avg(case when reality_matched then 1 else 0 end))::integer as reality_match_pct
  from public.reviews
  group by listing_id;

-- ---------------------------------------------------------------------------
-- 8. Messagerie entre voyageur, hôte et équipe, liée à une réservation
-- ---------------------------------------------------------------------------
create table if not exists public.booking_messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  sender_role text not null default 'voyageur' check (sender_role in ('voyageur', 'hote', 'equipe')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists booking_messages_idx on public.booking_messages (booking_id, created_at);

create or replace function public.set_message_sender()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.sender_id := auth.uid();
  new.created_at := now();
  -- Le rôle dans la réservation prime : un membre de l'équipe qui réserve écrit en voyageur
  if exists (select 1 from public.bookings b where b.id = new.booking_id and b.guest_id = auth.uid()) then
    new.sender_role := 'voyageur';
  elsif exists (
    select 1 from public.bookings b join public.listings l on l.id = b.listing_id
    where b.id = new.booking_id and l.host_id = auth.uid()
  ) then
    new.sender_role := 'hote';
  else
    new.sender_role := 'equipe';
  end if;
  return new;
end;
$$;

drop trigger if exists booking_messages_sender on public.booking_messages;
create trigger booking_messages_sender
  before insert on public.booking_messages
  for each row execute function public.set_message_sender();

alter table public.booking_messages enable row level security;

drop policy if exists booking_messages_select on public.booking_messages;
create policy booking_messages_select on public.booking_messages
  for select using (public.can_access_booking(booking_id));

drop policy if exists booking_messages_insert on public.booking_messages;
create policy booking_messages_insert on public.booking_messages
  for insert with check (auth.uid() is not null and public.can_access_booking(booking_id));

-- Fiche du voyageur vue par l'hôte : prénom et niveau de vérification, sans document
create or replace function public.booking_guest_card(p_booking_id uuid)
returns table (first_name text, id_verified boolean, member_since date, past_stays integer)
language sql
stable
security definer
set search_path = public
as $$
  select split_part(coalesce(nullif(p.full_name, ''), 'Voyageur'), ' ', 1),
         p.id_verified_at is not null,
         p.created_at::date,
         (select count(*)::integer from public.bookings x where x.guest_id = p.id and x.status = 'terminee')
  from public.bookings b
  join public.profiles p on p.id = b.guest_id
  where b.id = p_booking_id and public.can_access_booking(p_booking_id);
$$;

-- ---------------------------------------------------------------------------
-- 9. Outils de l'équipe : vérification, versements, remboursements, incidents
-- ---------------------------------------------------------------------------
drop function if exists public.admin_review_listing(uuid, text, text);
drop function if exists public.admin_review_listing(uuid, text, text, boolean, boolean);
create function public.admin_review_listing(
  p_listing_id uuid,
  p_status text,
  p_notes text default '',
  p_ownership_checked boolean default false,
  p_photos_by_team boolean default false
)
returns public.listings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  l public.listings;
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''équipe nzoo-immo';
  end if;
  if p_status not in ('publie', 'refuse', 'suspendu', 'en_attente') then
    raise exception 'Statut inconnu';
  end if;
  if p_status = 'publie' and not coalesce(p_ownership_checked, false) then
    raise exception 'Vérifiez le titre de propriété ou le mandat avant de publier';
  end if;
  update public.listings
     set status = p_status,
         verification_notes = coalesce(p_notes, ''),
         ownership_checked = coalesce(p_ownership_checked, false),
         photos_by_team = coalesce(p_photos_by_team, false),
         verified_at = case when p_status = 'publie' then now() else verified_at end,
         verified_by = case when p_status = 'publie' then auth.uid() else verified_by end
   where id = p_listing_id
  returning * into l;
  if not found then
    raise exception 'Logement introuvable';
  end if;
  return l;
end;
$$;

create or replace function public.admin_mark_payout(p_booking_id uuid, p_reference text)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''équipe nzoo-immo';
  end if;
  update public.bookings
     set payout_status = 'verse', paid_out_at = now(), payout_reference = left(coalesce(p_reference, ''), 120)
   where id = p_booking_id and payout_status = 'a_verser' and status in ('confirmee', 'terminee', 'annulee')
  returning * into b;
  if not found then
    raise exception 'Versement introuvable ou déjà fait';
  end if;
  return b;
end;
$$;

create or replace function public.admin_mark_refunded(p_booking_id uuid)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''équipe nzoo-immo';
  end if;
  update public.bookings set refund_status = 'rembourse'
   where id = p_booking_id and refund_status = 'a_rembourser'
  returning * into b;
  if not found then
    raise exception 'Remboursement introuvable ou déjà fait';
  end if;
  return b;
end;
$$;

create or replace function public.admin_update_incident(p_incident_id uuid, p_status text, p_resolution text)
returns public.incidents
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  i public.incidents;
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''équipe nzoo-immo';
  end if;
  if p_status not in ('ouvert', 'en_cours', 'resolu') then
    raise exception 'Statut inconnu';
  end if;
  update public.incidents
     set status = p_status,
         resolution = left(coalesce(p_resolution, ''), 2000),
         resolved_at = case when p_status = 'resolu' then now() else null end
   where id = p_incident_id
  returning * into i;
  if not found then
    raise exception 'Incident introuvable';
  end if;
  return i;
end;
$$;

create or replace function public.admin_set_identity_verified(p_user_id uuid, p_verified boolean)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''équipe nzoo-immo';
  end if;
  update public.profiles
     set id_verified_at = case when p_verified then coalesce(id_verified_at, now()) else null end
   where id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Droits d'exécution
-- ---------------------------------------------------------------------------
revoke all on function public.create_booking(uuid, date, date, integer, text, text, text, text, text, boolean) from public, anon;
revoke all on function public.cancel_booking(uuid, text) from public, anon;
revoke all on function public.mark_arrived(uuid) from public, anon;
revoke all on function public.report_incident(uuid, text, text) from public, anon;
revoke all on function public.host_cancel_booking(uuid, text) from public, anon;
revoke all on function public.leave_review(uuid, integer, boolean, text) from public, anon;
revoke all on function public.reply_review(uuid, text) from public, anon;
revoke all on function public.booking_guest_card(uuid) from public, anon;
revoke all on function public.admin_review_listing(uuid, text, text, boolean, boolean) from public, anon;
revoke all on function public.admin_mark_payout(uuid, text) from public, anon;
revoke all on function public.admin_mark_refunded(uuid) from public, anon;
revoke all on function public.admin_update_incident(uuid, text, text) from public, anon;
revoke all on function public.admin_set_identity_verified(uuid, boolean) from public, anon;
revoke all on function public.expire_pending_bookings() from public, anon, authenticated;
revoke execute on function public.guard_profile_role() from public, anon, authenticated;
revoke execute on function public.guard_listing_update() from public, anon, authenticated;
revoke execute on function public.guard_listing_insert() from public, anon, authenticated;
revoke execute on function public.set_message_sender() from public, anon, authenticated;

grant execute on function public.create_booking(uuid, date, date, integer, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
grant execute on function public.mark_arrived(uuid) to authenticated;
grant execute on function public.report_incident(uuid, text, text) to authenticated;
grant execute on function public.host_cancel_booking(uuid, text) to authenticated;
grant execute on function public.leave_review(uuid, integer, boolean, text) to authenticated;
grant execute on function public.reply_review(uuid, text) to authenticated;
grant execute on function public.booking_guest_card(uuid) to authenticated;
grant execute on function public.admin_review_listing(uuid, text, text, boolean, boolean) to authenticated;
grant execute on function public.admin_mark_payout(uuid, text) to authenticated;
grant execute on function public.admin_mark_refunded(uuid) to authenticated;
grant execute on function public.admin_update_incident(uuid, text, text) to authenticated;
grant execute on function public.admin_set_identity_verified(uuid, boolean) to authenticated;
grant execute on function public.quote_booking(uuid, date, date) to anon, authenticated;
grant execute on function public.refund_for(text, numeric, date, timestamptz) to anon, authenticated;
revoke execute on function public.can_access_booking(uuid) from public, anon;
grant execute on function public.can_access_booking(uuid) to authenticated;
grant select on public.listing_review_stats to anon, authenticated;
