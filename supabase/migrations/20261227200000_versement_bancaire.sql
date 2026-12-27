-- L'hôte choisit d'être payé en mobile money ou par virement bancaire (27 déc. 2026).
-- Les coordonnées bancaires restent dans profiles : visibles par l'hôte lui-même et l'équipe seulement.
alter table public.profiles drop constraint if exists profiles_payout_method_check;
alter table public.profiles add constraint profiles_payout_method_check
  check (payout_method = any (array['orange_money', 'mpesa', 'airtel_money', 'afrimoney', 'virement']));

alter table public.profiles
  add column if not exists payout_bank_name text not null default '',
  add column if not exists payout_account_name text not null default '',
  add column if not exists payout_account_number text not null default '';

create or replace function public.payout_summary(p public.profiles)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p.payout_method = 'virement' then
      trim('virement ' || p.payout_bank_name || ' · ' || p.payout_account_name || ' · ' || p.payout_account_number)
    else trim(coalesce(p.payout_method, '') || ' ' || coalesce(p.payout_number, ''))
  end;
$$;
revoke execute on function public.payout_summary(public.profiles) from public, anon, authenticated;

create or replace function public.guard_profile_payout()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  changed boolean := new.payout_number is distinct from old.payout_number
                  or new.payout_method is distinct from old.payout_method
                  or new.payout_bank_name is distinct from old.payout_bank_name
                  or new.payout_account_name is distinct from old.payout_account_name
                  or new.payout_account_number is distinct from old.payout_account_number;
  had_one boolean := coalesce(old.payout_number, '') <> '' or coalesce(old.payout_account_number, '') <> '';
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  new.payout_check_needed := old.payout_check_needed;
  new.payout_changed_at := old.payout_changed_at;
  new.payout_previous := old.payout_previous;
  if changed then
    if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
      raise exception 'Entrez votre code de connexion (application d''authentification) pour changer le moyen de versement.'
        using errcode = 'P0001';
    end if;
    if had_one then
      new.payout_check_needed := true;
      new.payout_changed_at := now();
      new.payout_previous := public.payout_summary(old);
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_profile_payout() from public, anon, authenticated;
