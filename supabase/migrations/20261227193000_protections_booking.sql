-- Protections ajoutées après la comparaison avec Booking.com (27 déc. 2026)
-- 1. Pas de lien ni de numéro dans la messagerie tant que la réservation n'est pas payée
-- 2. Changement du numéro de versement : code de connexion exigé pour l'hôte, versements en pause
--    jusqu'à vérification par l'équipe, alerte à l'équipe et à l'hôte

-- 1. Messagerie -----------------------------------------------------------------
create or replace function public.message_has_contact(p_body text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    -- liens : http, www, wa.me, ou un mot suivi d'un nom de domaine courant
    p_body ~* '(https?://|www\.|wa\.me|t\.me|bit\.ly|\m[a-z0-9-]+\.(com|net|org|cd|io|me|ly|app|link|site|info|biz|xyz|online|top|pay)\M)'
    -- adresses e-mail
    or p_body ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
    -- numéros de téléphone : 9 chiffres ou plus, avec ou sans espaces, points, tirets
    or length(regexp_replace(coalesce((regexp_match(p_body, '\+?[0-9][0-9 .()/-]{7,}[0-9]'))[1], ''), '[^0-9]', '', 'g')) >= 9;
$$;

create or replace function public.guard_message_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.sender_role <> 'equipe'
     and exists (select 1 from public.bookings b where b.id = new.booking_id and b.status = 'en_attente_paiement')
     and public.message_has_contact(new.body) then
    raise exception 'Pour votre sécurité, les liens, adresses e-mail et numéros de téléphone ne sont pas acceptés avant le paiement. Le numéro de l''hôte s''affiche dès que le paiement est reçu.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_message_contact() from public, anon, authenticated;

-- Le rôle de l'expéditeur est fixé par booking_messages_sender ; ce contrôle passe après (ordre alphabétique)
drop trigger if exists booking_messages_wguard on public.booking_messages;
create trigger booking_messages_wguard
  before insert on public.booking_messages
  for each row execute function public.guard_message_contact();

-- 2. Numéro de versement ----------------------------------------------------------
alter table public.profiles
  add column if not exists payout_check_needed boolean not null default false,
  add column if not exists payout_changed_at timestamptz,
  add column if not exists payout_previous text not null default '';

create or replace function public.guard_profile_payout()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  changed boolean := new.payout_number is distinct from old.payout_number
                  or new.payout_method is distinct from old.payout_method;
begin
  -- Console Supabase, clé serveur ou équipe : pas de contrôle
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  -- Ces champs ne se changent pas à la main
  new.payout_check_needed := old.payout_check_needed;
  new.payout_changed_at := old.payout_changed_at;
  new.payout_previous := old.payout_previous;

  if changed then
    if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
      raise exception 'Entrez votre code de connexion (application d''authentification) pour changer le numéro de versement.'
        using errcode = 'P0001';
    end if;
    if coalesce(old.payout_number, '') <> '' then
      new.payout_check_needed := true;
      new.payout_changed_at := now();
      new.payout_previous := coalesce(old.payout_method, '') || ' ' || old.payout_number;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_profile_payout() from public, anon, authenticated;

drop trigger if exists profiles_guard_payout on public.profiles;
create trigger profiles_guard_payout
  before update on public.profiles
  for each row execute function public.guard_profile_payout();

-- Alerte à l'équipe et à l'hôte quand un numéro change
create or replace function public.notify_payout_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payout_check_needed and not old.payout_check_needed then
    begin
      perform public.call_nzoo_function('booking-notify', jsonb_build_object('event', 'versement_change', 'host_id', new.id));
    exception when others then
      raise warning 'alerte de versement non envoyée : %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;
revoke execute on function public.notify_payout_change() from public, anon, authenticated;

drop trigger if exists profiles_notify_payout on public.profiles;
create trigger profiles_notify_payout
  after update of payout_check_needed on public.profiles
  for each row execute function public.notify_payout_change();

-- L'équipe confirme le nouveau numéro (après un appel à l'hôte)
create or replace function public.admin_confirm_payout_number(p_host_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''équipe nzoo-immo';
  end if;
  update public.profiles set payout_check_needed = false where id = p_host_id;
end;
$$;
revoke all on function public.admin_confirm_payout_number(uuid) from public, anon;
grant execute on function public.admin_confirm_payout_number(uuid) to authenticated;

-- Pas de versement tant que le numéro n'est pas vérifié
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
  if exists (
    select 1 from public.bookings x
    join public.listings l on l.id = x.listing_id
    join public.profiles p on p.id = l.host_id
    where x.id = p_booking_id and p.payout_check_needed
  ) then
    raise exception 'Versement en pause : l''hôte a changé son numéro. Appelez-le sur son ancien numéro pour vérifier, puis confirmez le numéro.';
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
revoke all on function public.admin_mark_payout(uuid, text) from public, anon;
