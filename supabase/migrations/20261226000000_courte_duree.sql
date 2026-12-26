-- ============================================================================
-- nzoo-immo : location courte durée façon Airbnb (Kinshasa)
-- Nouvelle base, indépendante des anciennes tables de coworking.
-- Règle d'or : le navigateur ne décide jamais d'un prix, d'un rôle ni d'un
-- statut de paiement. Tout passe par des règles d'accès (RLS) et des fonctions
-- serveur.
-- ============================================================================

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Réglages de l'application (une seule ligne)
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  service_fee_rate numeric(5,4) not null default 0.10 check (service_fee_rate >= 0 and service_fee_rate <= 0.30),
  payment_hold_minutes integer not null default 30 check (payment_hold_minutes between 5 and 240),
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (true) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Profils (un par compte Supabase Auth)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  role text not null default 'voyageur' check (role in ('voyageur', 'hote', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_host()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('hote', 'admin'));
$$;

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un voyageur peut devenir hôte lui-même ; seul un admin donne ou retire le rôle admin.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if new.role is distinct from old.role then
    if auth.uid() is null then
      return new; -- console Supabase ou clé serveur
    end if;
    if public.is_admin() then
      return new;
    end if;
    if old.role = 'voyageur' and new.role = 'hote' and old.id = auth.uid() then
      return new;
    end if;
    raise exception 'Changement de rôle non autorisé';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

alter table public.profiles enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Nom affiché de l'hôte sur une fiche publique, sans exposer téléphone ni rôle
create or replace function public.host_public_name(p_host_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select split_part(coalesce(nullif(full_name, ''), 'Hôte nzoo-immo'), ' ', 1)
  from public.profiles where id = p_host_id;
$$;

-- ---------------------------------------------------------------------------
-- Logements
-- ---------------------------------------------------------------------------
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 5 and 120),
  description text not null default '',
  property_type text not null default 'appartement'
    check (property_type in ('appartement', 'studio', 'maison', 'villa', 'chambre')),
  commune text not null,
  quartier text not null default '',
  landmark text not null default '',
  latitude numeric(9,6),
  longitude numeric(9,6),
  bedrooms smallint not null default 1 check (bedrooms between 0 and 20),
  beds smallint not null default 1 check (beds between 1 and 40),
  bathrooms smallint not null default 1 check (bathrooms between 0 and 20),
  max_guests smallint not null default 2 check (max_guests between 1 and 40),
  price_per_night_usd numeric(10,2) not null check (price_per_night_usd >= 5),
  cleaning_fee_usd numeric(10,2) not null default 0 check (cleaning_fee_usd >= 0),
  min_nights smallint not null default 1 check (min_nights between 1 and 90),
  amenities text[] not null default '{}',
  house_rules text not null default '',
  -- La « réalité sur place », vérifiée par l'équipe
  snel_hours_per_day smallint check (snel_hours_per_day between 0 and 24),
  has_generator boolean not null default false,
  has_solar boolean not null default false,
  water_source text check (water_source in ('regideso', 'forage', 'citerne', 'mixte')),
  has_water_tank boolean not null default false,
  has_wifi boolean not null default false,
  security_features text[] not null default '{}',
  rainy_season_access text check (rainy_season_access in ('facile', 'moyen', 'difficile')),
  -- Publication et vérification
  status text not null default 'brouillon'
    check (status in ('brouillon', 'en_attente', 'publie', 'refuse', 'suspendu')),
  verified_at timestamptz,
  verified_by uuid references public.profiles (id),
  verification_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists listings_status_commune_idx on public.listings (status, commune);
create index if not exists listings_host_idx on public.listings (host_id);

-- Un hôte ne publie pas lui-même : la publication suit une visite de vérification.
-- S'il change la réalité sur place d'un logement publié, il repasse en vérification.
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

  if new.status is distinct from old.status
     and not (new.status in ('brouillon', 'en_attente') and old.status in ('brouillon', 'en_attente', 'refuse', 'publie')) then
    raise exception 'Seule l''équipe nzoo-immo peut publier, refuser ou suspendre un logement';
  end if;

  if old.status = 'publie' and new.status = 'publie' and (
       new.snel_hours_per_day is distinct from old.snel_hours_per_day
    or new.has_generator is distinct from old.has_generator
    or new.has_solar is distinct from old.has_solar
    or new.water_source is distinct from old.water_source
    or new.has_water_tank is distinct from old.has_water_tank
    or new.has_wifi is distinct from old.has_wifi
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

drop trigger if exists listings_guard_update on public.listings;
create trigger listings_guard_update
  before update on public.listings
  for each row execute function public.guard_listing_update();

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
    if new.status not in ('brouillon', 'en_attente') then
      new.status := 'brouillon';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_guard_insert on public.listings;
create trigger listings_guard_insert
  before insert on public.listings
  for each row execute function public.guard_listing_insert();

alter table public.listings enable row level security;

drop policy if exists listings_select on public.listings;
create policy listings_select on public.listings
  for select using (status = 'publie' or host_id = auth.uid() or public.is_admin());

drop policy if exists listings_insert on public.listings;
create policy listings_insert on public.listings
  for insert with check (public.is_host() and (host_id = auth.uid() or public.is_admin()));

drop policy if exists listings_update on public.listings;
create policy listings_update on public.listings
  for update using (host_id = auth.uid() or public.is_admin())
  with check (host_id = auth.uid() or public.is_admin());

-- Adresse exacte et consignes d'accès : visibles par l'hôte, l'équipe,
-- et le voyageur seulement après une réservation confirmée.
create table if not exists public.listing_private_info (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  address text not null default '',
  access_instructions text not null default '',
  host_phone text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Photos (fichiers dans le stockage « listing-photos »)
-- ---------------------------------------------------------------------------
create table if not exists public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  storage_path text not null,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists listing_photos_listing_idx on public.listing_photos (listing_id, position);

alter table public.listing_photos enable row level security;

drop policy if exists listing_photos_select on public.listing_photos;
create policy listing_photos_select on public.listing_photos
  for select using (exists (
    select 1 from public.listings l
    where l.id = listing_photos.listing_id
      and (l.status = 'publie' or l.host_id = auth.uid() or public.is_admin())
  ));

drop policy if exists listing_photos_write on public.listing_photos;
create policy listing_photos_write on public.listing_photos
  for all using (exists (
    select 1 from public.listings l
    where l.id = listing_photos.listing_id and (l.host_id = auth.uid() or public.is_admin())
  ))
  with check (exists (
    select 1 from public.listings l
    where l.id = listing_photos.listing_id and (l.host_id = auth.uid() or public.is_admin())
  ));

-- ---------------------------------------------------------------------------
-- Jours bloqués par l'hôte
-- ---------------------------------------------------------------------------
create table if not exists public.blocked_dates (
  listing_id uuid not null references public.listings (id) on delete cascade,
  day date not null,
  primary key (listing_id, day)
);

alter table public.blocked_dates enable row level security;

drop policy if exists blocked_dates_host on public.blocked_dates;
create policy blocked_dates_host on public.blocked_dates
  for all using (exists (
    select 1 from public.listings l
    where l.id = blocked_dates.listing_id and (l.host_id = auth.uid() or public.is_admin())
  ))
  with check (exists (
    select 1 from public.listings l
    where l.id = blocked_dates.listing_id and (l.host_id = auth.uid() or public.is_admin())
  ));

-- ---------------------------------------------------------------------------
-- Réservations
-- ---------------------------------------------------------------------------
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete restrict,
  guest_id uuid not null references public.profiles (id) on delete restrict,
  check_in date not null,
  check_out date not null,
  guests smallint not null check (guests >= 1),
  nights integer generated always as (check_out - check_in) stored,
  price_per_night_usd numeric(10,2) not null,
  cleaning_fee_usd numeric(10,2) not null,
  service_fee_usd numeric(10,2) not null,
  total_usd numeric(10,2) not null,
  status text not null default 'en_attente_paiement'
    check (status in ('en_attente_paiement', 'confirmee', 'annulee', 'terminee')),
  guest_phone text not null default '',
  guest_message text not null default '',
  expires_at timestamptz,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check (check_out > check_in),
  -- Deux réservations actives ne peuvent jamais se chevaucher (protection en base)
  constraint bookings_no_overlap exclude using gist (
    listing_id with =,
    daterange(check_in, check_out, '[)') with &&
  ) where (status in ('en_attente_paiement', 'confirmee'))
);

create index if not exists bookings_guest_idx on public.bookings (guest_id, created_at desc);
create index if not exists bookings_listing_idx on public.bookings (listing_id, check_in);

alter table public.bookings enable row level security;

drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
  for select using (
    guest_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.listings l where l.id = bookings.listing_id and l.host_id = auth.uid())
  );
-- Pas d'insert/update/delete direct : tout passe par les fonctions ci-dessous.

alter table public.listing_private_info enable row level security;

drop policy if exists private_info_select on public.listing_private_info;
create policy private_info_select on public.listing_private_info
  for select using (
    public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_private_info.listing_id and l.host_id = auth.uid())
    or exists (
      select 1 from public.bookings b
      where b.listing_id = listing_private_info.listing_id
        and b.guest_id = auth.uid()
        and b.status in ('confirmee', 'terminee')
    )
  );

drop policy if exists private_info_write on public.listing_private_info;
create policy private_info_write on public.listing_private_info
  for all using (
    public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_private_info.listing_id and l.host_id = auth.uid())
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.listings l where l.id = listing_private_info.listing_id and l.host_id = auth.uid())
  );

drop policy if exists listings_delete on public.listings;
create policy listings_delete on public.listings
  for delete using (
    public.is_admin()
    or (host_id = auth.uid() and not exists (
      select 1 from public.bookings b
      where b.listing_id = listings.id and b.status in ('en_attente_paiement', 'confirmee')
    ))
  );

-- Libère les réservations dont le délai de paiement est passé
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
     set status = 'annulee', cancelled_at = now()
   where status = 'en_attente_paiement' and expires_at < now();
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Jours indisponibles d'un logement publié, sans donnée personnelle
create or replace function public.listing_unavailable_days(p_listing_id uuid, p_from date, p_to date)
returns setof date
language sql
stable
security definer
set search_path = public
as $$
  select d::date
  from generate_series(p_from, least(p_to, p_from + 400), interval '1 day') as d
  where exists (select 1 from public.listings l where l.id = p_listing_id and (l.status = 'publie' or l.host_id = auth.uid() or public.is_admin()))
    and (
      exists (select 1 from public.blocked_dates bd where bd.listing_id = p_listing_id and bd.day = d::date)
      or exists (
        select 1 from public.bookings b
        where b.listing_id = p_listing_id
          and b.status in ('confirmee', 'en_attente_paiement')
          and (b.status = 'confirmee' or b.expires_at > now())
          and d::date >= b.check_in and d::date < b.check_out
      )
    );
$$;

-- Devis : le prix est toujours calculé ici, jamais dans le navigateur
create or replace function public.quote_booking(p_listing_id uuid, p_check_in date, p_check_out date)
returns table (
  nights integer,
  price_per_night_usd numeric,
  subtotal_usd numeric,
  cleaning_fee_usd numeric,
  service_fee_usd numeric,
  total_usd numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  l public.listings;
  rate numeric;
  n integer;
  sub numeric;
  fee numeric;
begin
  select * into l from public.listings where id = p_listing_id and status = 'publie';
  if not found then
    raise exception 'Logement introuvable ou non publié';
  end if;
  if p_check_out <= p_check_in then
    raise exception 'La date de départ doit suivre la date d''arrivée';
  end if;
  n := p_check_out - p_check_in;
  select service_fee_rate into rate from public.app_settings where id;
  sub := round(l.price_per_night_usd * n, 2);
  fee := round(sub * coalesce(rate, 0.10), 2);
  return query select n, l.price_per_night_usd, sub, l.cleaning_fee_usd, fee, sub + l.cleaning_fee_usd + fee;
end;
$$;

create or replace function public.create_booking(
  p_listing_id uuid,
  p_check_in date,
  p_check_out date,
  p_guests integer,
  p_phone text default '',
  p_message text default ''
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

  select * into q from public.quote_booking(p_listing_id, p_check_in, p_check_out);
  select payment_hold_minutes into hold from public.app_settings where id;

  begin
    insert into public.bookings (
      listing_id, guest_id, check_in, check_out, guests,
      price_per_night_usd, cleaning_fee_usd, service_fee_usd, total_usd,
      status, guest_phone, guest_message, expires_at
    ) values (
      p_listing_id, auth.uid(), p_check_in, p_check_out, p_guests,
      q.price_per_night_usd, q.cleaning_fee_usd, q.service_fee_usd, q.total_usd,
      'en_attente_paiement', left(coalesce(p_phone, ''), 30), left(coalesce(p_message, ''), 1000),
      now() + make_interval(mins => coalesce(hold, 30))
    )
    returning * into b;
  exception when exclusion_violation then
    raise exception 'Ces dates viennent d''être réservées par quelqu''un d''autre';
  end;

  return b;
end;
$$;

create or replace function public.cancel_booking(p_booking_id uuid)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Réservation introuvable';
  end if;
  if not (b.guest_id = auth.uid() or public.is_admin()) then
    raise exception 'Action non autorisée';
  end if;
  if b.status = 'en_attente_paiement' then
    update public.bookings set status = 'annulee', cancelled_at = now() where id = b.id returning * into b;
    return b;
  end if;
  if b.status = 'confirmee' and public.is_admin() then
    -- Une réservation payée ne s'annule que par l'équipe, qui gère le remboursement
    update public.bookings set status = 'annulee', cancelled_at = now() where id = b.id returning * into b;
    return b;
  end if;
  raise exception 'Cette réservation est payée : contactez l''équipe nzoo-immo pour l''annuler';
end;
$$;

-- ---------------------------------------------------------------------------
-- Paiements (écrits uniquement par les fonctions serveur avec la clé service)
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  provider text not null default 'cinetpay',
  transaction_id text not null unique,
  amount numeric(12,2) not null,
  currency text not null,
  status text not null default 'en_cours' check (status in ('en_cours', 'accepte', 'refuse')),
  payment_url text,
  provider_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_booking_idx on public.payments (booking_id);

alter table public.payments enable row level security;

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
  for select using (exists (
    select 1 from public.bookings b
    join public.listings l on l.id = b.listing_id
    where b.id = payments.booking_id
      and (b.guest_id = auth.uid() or l.host_id = auth.uid() or public.is_admin())
  ));

-- ---------------------------------------------------------------------------
-- Outils de l'équipe
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_listing(p_listing_id uuid, p_status text, p_notes text default '')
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
  update public.listings
     set status = p_status,
         verification_notes = coalesce(p_notes, ''),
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

create or replace function public.admin_confirm_booking_paid(p_booking_id uuid)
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
     set status = 'confirmee', confirmed_at = now(), expires_at = null
   where id = p_booking_id and status = 'en_attente_paiement'
  returning * into b;
  if not found then
    raise exception 'Réservation introuvable ou déjà traitée';
  end if;
  return b;
end;
$$;

-- ---------------------------------------------------------------------------
-- Droits d'exécution : rien pour les visiteurs anonymes sauf la lecture publique
-- ---------------------------------------------------------------------------
revoke all on function public.create_booking(uuid, date, date, integer, text, text) from public, anon;
revoke all on function public.cancel_booking(uuid) from public, anon;
revoke all on function public.admin_review_listing(uuid, text, text) from public, anon;
revoke all on function public.admin_confirm_booking_paid(uuid) from public, anon;
revoke all on function public.expire_pending_bookings() from public, anon, authenticated;
-- Les fonctions de déclencheur ne s'appellent pas depuis l'API
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_profile_role() from public, anon, authenticated;
revoke execute on function public.guard_listing_update() from public, anon, authenticated;
revoke execute on function public.guard_listing_insert() from public, anon, authenticated;
grant execute on function public.create_booking(uuid, date, date, integer, text, text) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.admin_review_listing(uuid, text, text) to authenticated;
grant execute on function public.admin_confirm_booking_paid(uuid) to authenticated;
grant execute on function public.quote_booking(uuid, date, date) to anon, authenticated;
grant execute on function public.listing_unavailable_days(uuid, date, date) to anon, authenticated;
grant execute on function public.host_public_name(uuid) to anon, authenticated;

alter table public.app_settings enable row level security;
drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings for select using (true);
drop policy if exists app_settings_update on public.app_settings;
create policy app_settings_update on public.app_settings for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Stockage des photos : lecture publique, écriture dans son propre dossier
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('listing-photos', 'listing-photos', true)
on conflict (id) do nothing;

drop policy if exists "listing photos upload own folder" on storage.objects;
create policy "listing photos upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "listing photos delete own folder" on storage.objects;
create policy "listing photos delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- Pour libérer les créneaux non payés toutes les 10 minutes (extension pg_cron
-- à activer dans Supabase > Database > Extensions) :
-- select cron.schedule('nzoo-expire-holds', '*/10 * * * *', 'select public.expire_pending_bookings()');
