-- One row per saved thing (deck, named version, owned cards, combo rulings). No body means it was removed.
create table public.saves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (length(key) between 1 and 80),
  changed bigint not null check (changed > 0),
  body jsonb check (body is null or octet_length(body::text) <= 2000000),
  primary key (user_id, key)
);
alter table public.saves enable row level security;
revoke all on public.saves from anon, authenticated;
grant select, insert, update, delete on public.saves to authenticated;
create policy "own saves: read" on public.saves for select to authenticated using (user_id = (select auth.uid()));
create policy "own saves: add" on public.saves for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own saves: change" on public.saves for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own saves: remove" on public.saves for delete to authenticated using (user_id = (select auth.uid()));

-- An older copy never replaces a newer one, whichever device sends last.
create function public.newest_wins() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.changed < old.changed then return null; end if;
  return new;
end $$;
create trigger newest_wins before update on public.saves for each row execute function public.newest_wins();

create function public.room_left() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.saves s where s.user_id = new.user_id) >= 3000 then
    raise exception 'account_full';
  end if;
  return new;
end $$;
create trigger room_left before insert on public.saves for each row execute function public.room_left();
revoke execute on function public.newest_wins(), public.room_left() from public, anon, authenticated;

-- Deletes the caller's own account and, through the table link, everything saved in it.
create function public.delete_my_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Answers a small question so the free plan does not pause the project.
create function public.stay_awake() returns int language sql stable set search_path = '' as 'select count(*)::int from (select 1) x';
grant execute on function public.stay_awake() to anon;
