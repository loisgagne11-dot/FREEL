-- ═══════════════════════════════════════════════════════════════════════════
-- FREEL — inscriptions sur invitation (lot 122)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Pour le projet que FREEL ouvre à d'autres, et lui seul : qui a son propre
-- projet y est seul, et ferme les inscriptions. C'est pourquoi ce script est à
-- part, et que l'application ne le propose pas.
--
-- À exécuter APRÈS docs/supabase.sql. Puis, dans l'ordre :
--
--   1. déclarer le propriétaire, celui qui invite — son adresse ne s'écrit
--      jamais dans ce fichier, le dépôt est public :
--
--        insert into public.freel_proprietaires (user_id)
--        select id from auth.users where email = '<ton adresse>';
--
--   2. brancher la règle : Authentication › Hooks › « Before User Created »,
--      type Postgres, schéma public, fonction freel_avant_inscription ;
--   3. ensuite seulement, rouvrir les inscriptions (« Allow new users to sign
--      up »). Dans l'autre sens, tout le monde peut s'inscrire entre les deux.
--
-- Les deux tables ne s'ouvrent à personne : ni lecture, ni écriture directe.
-- Tout passe par trois fonctions qui vérifient d'abord que l'appelant est
-- propriétaire. Une liste d'adresses courriel est une donnée personnelle, et
-- la clé publique figure dans la page.
--
-- Idempotent.

create table if not exists public.freel_proprietaires (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.freel_proprietaires enable row level security;
revoke all on public.freel_proprietaires from anon, authenticated;

-- En minuscules : Supabase enregistre ainsi l'adresse de l'inscrit. « Lou@… »
-- invité et « lou@… » inscrit ne se seraient pas reconnus.
create table if not exists public.freel_invitations (
  courriel text primary key
    constraint "freel_invitations — une adresse" check (
      courriel = lower(btrim(courriel))
      and length(courriel) <= 254
      and courriel ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    ),
  invite_le timestamptz not null default now()
);
alter table public.freel_invitations enable row level security;
revoke all on public.freel_invitations from anon, authenticated;

create or replace function public.freel_exiger_proprietaire()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.freel_proprietaires where user_id = auth.uid()) then
    raise exception 'freel_non_proprietaire';
  end if;
end;
$$;
revoke execute on function public.freel_exiger_proprietaire() from public, anon, authenticated;

-- `null` pour qui n'est pas propriétaire, et non une erreur : l'écran Compte
-- pose la question à chaque ouverture, chez chacun.
create or replace function public.freel_invites()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.freel_proprietaires where user_id = auth.uid())
    then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'courriel', i.courriel,
        'inviteLe', i.invite_le,
        'creeLe', u.created_at,
        'confirmeLe', u.email_confirmed_at
      ) order by i.invite_le desc, i.courriel), '[]'::jsonb)
      from public.freel_invitations i
      left join auth.users u on lower(u.email) = i.courriel
    )
  end;
$$;
revoke execute on function public.freel_invites() from public, anon;
grant execute on function public.freel_invites() to authenticated;

create or replace function public.freel_inviter(courriel text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.freel_exiger_proprietaire();
  insert into public.freel_invitations (courriel)
  values (lower(btrim(freel_inviter.courriel)))
  on conflict on constraint freel_invitations_pkey do nothing;
end;
$$;
revoke execute on function public.freel_inviter(text) from public, anon;
grant execute on function public.freel_inviter(text) to authenticated;

-- Retirer ferme l'inscription, pas un compte : une fois le compte créé, la
-- ligne disparaîtrait de la liste et l'ami, lui, continuerait d'entrer.
create or replace function public.freel_retirer_invitation(courriel text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  adresse constant text := lower(btrim(freel_retirer_invitation.courriel));
begin
  perform public.freel_exiger_proprietaire();
  if exists (select 1 from auth.users u where lower(u.email) = adresse) then
    raise exception 'freel_deja_inscrit';
  end if;
  delete from public.freel_invitations i where i.courriel = adresse;
end;
$$;
revoke execute on function public.freel_retirer_invitation(text) from public, anon;
grant execute on function public.freel_retirer_invitation(text) to authenticated;

-- La règle elle-même. Le service d'authentification l'appelle avant de créer
-- un utilisateur ; le refus est donc au serveur, quoi que fasse la page. Sans
-- `security definer`, comme Supabase le recommande pour une règle : le rôle du
-- service reçoit juste le droit de lire la liste.
create or replace function public.freel_avant_inscription(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.freel_invitations
    where courriel = lower(btrim(event -> 'user' ->> 'email'))
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'freel_non_invite'));
end;
$$;
revoke execute on function public.freel_avant_inscription(jsonb) from public, anon, authenticated;
grant execute on function public.freel_avant_inscription(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
grant select on public.freel_invitations to supabase_auth_admin;
drop policy if exists "freel_invitations — lue par l’inscription" on public.freel_invitations;
create policy "freel_invitations — lue par l’inscription"
  on public.freel_invitations for select
  to supabase_auth_admin
  using (true);
