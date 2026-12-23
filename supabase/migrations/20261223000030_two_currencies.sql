-- Credits are sold in Vietnamese dong (the app's default) and Korean won (owner's decision, 2026-12-23).
insert into public.products (id, kind, name, price_minor, currency, credits) values
  ('c1000000-0000-0000-0000-000000001030', 'credit_pack', '30 credits', 45000, 'VND', 30),
  ('c1000000-0000-0000-0000-000000001070', 'credit_pack', '70 credits', 89000, 'VND', 70),
  ('c1000000-0000-0000-0000-000000001300', 'credit_pack', '300 credits', 269000, 'VND', 300);

-- Spending limits are kept in won and count both currencies together: switching must never give a second limit.
-- A fixed rate, only for the limits, never for prices. Same as CURRENCIES in packages/shared/src/constants.ts.
create function public.limit_value(p_amount bigint, p_currency text) returns numeric language plpgsql immutable set search_path = '' as $$
begin
  case p_currency
    when 'KRW' then return p_amount;
    when 'VND' then return p_amount / 20.0;
    else raise exception 'unknown_currency' using errcode = 'check_violation';
  end case;
end; $$;
revoke execute on function public.limit_value(bigint, text) from public, anon, authenticated;

create or replace function public.check_purchase(p_fan uuid, p_product uuid, p_daily_max int, p_monthly_max int)
returns public.products language plpgsql security definer set search_path = '' as $$
declare p public.products; price numeric; month_max int; day_spent numeric; month_spent numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended('pay' || p_fan::text, 0));
  if not exists (select 1 from public.profiles f where f.id = p_fan and f.role = 'fan' and not coalesce(f.is_suspended, false)) then
    raise exception 'fans_only' using errcode = 'check_violation';
  end if;
  select * into p from public.products where id = p_product and kind = 'credit_pack' and is_active and creator_id is null;
  if p.id is null then raise exception 'not_found' using errcode = 'no_data_found'; end if;
  price := public.limit_value(p.price_minor, p.currency);
  select least(p_monthly_max, coalesce((select monthly_minor from public.spending_limits where fan_id = p_fan), p_monthly_max)) into month_max;
  select coalesce(sum(public.limit_value(amount_minor, currency)) filter (where created_at > now() - interval '1 day'), 0), coalesce(sum(public.limit_value(amount_minor, currency)), 0)
    into day_spent, month_spent
    from public.payments where fan_id = p_fan and status in ('pending', 'succeeded') and created_at > now() - interval '30 days';
  if day_spent + price > p_daily_max then raise exception 'daily_spending' using errcode = 'check_violation'; end if;
  if month_spent + price > month_max then raise exception 'monthly_spending' using errcode = 'check_violation'; end if;
  return p;
end; $$;
