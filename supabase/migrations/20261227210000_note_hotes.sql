-- Note des hôtes (sur 100) et classement des logements dans la recherche.
-- Calculée à partir des avis voyageurs, de la conformité à l'annonce,
-- des annulations par l'hôte et des incidents couverts par la garantie (12 derniers mois).

create or replace function public.host_scores()
returns table (
  host_id uuid, review_count int, avg_rating numeric, reality_pct int,
  host_cancellations int, incidents int, score int, level text
)
language sql stable security definer set search_path = public as $$
  with hosts as (
    select distinct l.host_id from listings l
  ),
  rv as (
    select l.host_id, count(*)::int n, avg(r.rating)::numeric avg_r,
           round(100.0 * avg(case when r.reality_matched then 1 else 0 end))::int real_pct
    from reviews r join listings l on l.id = r.listing_id
    group by l.host_id
  ),
  canc as (
    select l.host_id, count(*)::int n
    from bookings b join listings l on l.id = b.listing_id
    where b.cancelled_by = 'hote' and b.confirmed_at is not null and b.cancelled_at > now() - interval '12 months'
    group by l.host_id
  ),
  inc as (
    select l.host_id, count(*)::int n
    from incidents i join bookings b on b.id = i.booking_id join listings l on l.id = b.listing_id
    where i.within_guarantee and i.kind <> 'hote_banni' and i.created_at > now() - interval '12 months'
    group by l.host_id
  ),
  calc as (
    select h.host_id, coalesce(rv.n, 0) n, rv.avg_r, rv.real_pct,
           coalesce(canc.n, 0) c, coalesce(inc.n, 0) i
    from hosts h
    left join rv on rv.host_id = h.host_id
    left join canc on canc.host_id = h.host_id
    left join inc on inc.host_id = h.host_id
  )
  -- Le détail (annulations, incidents) n'est visible que par l'équipe et par l'hôte lui-même
  select host_id, n, round(avg_r, 1), real_pct,
    case when public.is_admin() or host_id = auth.uid() then c end,
    case when public.is_admin() or host_id = auth.uid() then i end,
    case when n < 3 then null else
      greatest(0, least(100, round(
        (avg_r / 5.0) * 50
        + coalesce(real_pct, 100) * 0.25
        + greatest(0, 25 - 10 * c - 5 * i)
      )))::int
    end,
    case
      when n < 3 then 'nouveau'
      when round((avg_r / 5.0) * 50 + coalesce(real_pct, 100) * 0.25 + greatest(0, 25 - 10 * c - 5 * i)) >= 85 then 'excellent'
      when round((avg_r / 5.0) * 50 + coalesce(real_pct, 100) * 0.25 + greatest(0, 25 - 10 * c - 5 * i)) >= 70 then 'bon'
      when round((avg_r / 5.0) * 50 + coalesce(real_pct, 100) * 0.25 + greatest(0, 25 - 10 * c - 5 * i)) >= 50 then 'a_suivre'
      else 'a_risque'
    end
  from calc;
$$;
revoke all on function public.host_scores() from public;
grant execute on function public.host_scores() to anon, authenticated;
