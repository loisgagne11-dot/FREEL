-- ═══════════════════════════════════════════════════════════════════════════
-- FREEL — stockage des pièces justificatives (lot 40 bis) — NON ENCORE ACTIF
-- ═══════════════════════════════════════════════════════════════════════════
--
-- À NE PAS EXÉCUTER : GARDÉ EN RÉSERVE. Le 5/12, le propriétaire a choisi un
-- lien vers la facture rangée ailleurs (OneDrive) plutôt que d'envoyer les
-- pièces chez Supabase (lot 40 bis, `lienPiece`). Aucun code de l'application
-- n'envoie de pièce ; ce fichier ne sert que si l'on y revient un jour, et la
-- question clair / chiffré se reposerait alors.
--
-- Fichier séparé de `supabase.sql` à dessein : l'éditeur SQL exécute un script
-- d'un bloc, et l'échec d'une instruction de stockage annulerait aussi la
-- création des tables des faits (même leçon que `user_data`, constatée le
-- 22/11). Les tables des faits n'ont pas à dépendre du stockage.
--
-- ───────────────────────────────────────────────────────────────────────────
-- CE QUE POSE CE SCRIPT
-- ───────────────────────────────────────────────────────────────────────────
--
-- · un seau PRIVÉ `freel-pieces` : jamais d'adresse publique, une pièce se lit
--   avec le jeton de session de son propriétaire ;
-- · un chemin `<id du compte>/<empreinte>` : le premier dossier est le compte,
--   et c'est lui que les règles comparent à l'utilisateur connecté ;
-- · lecture, dépôt et suppression de SES pièces, rien d'autre. AUCUNE règle de
--   modification : une pièce est adressée par son contenu, elle ne change pas
--   (modifier le contenu changerait l'empreinte, donc le chemin).
--
-- Pas de `alter table storage.objects enable row level security` : elle y est
-- déjà active, et le projet refuse souvent cette instruction (« must be owner »),
-- ce qui ferait échouer le script à mi-chemin.
--
-- LIMITE : effacer un compte ne nettoie PAS le stockage (`on delete cascade`
-- ne traverse pas `storage.objects`). Les pièces d'un compte supprimé restent
-- tant que l'application ne les efface pas elle-même avant.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'freel-pieces', 'freel-pieces', false,
  12582912,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "freel-pieces — lire les siennes" on storage.objects;
create policy "freel-pieces — lire les siennes"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'freel-pieces' and (storage.foldername(name))[1] = ((select auth.uid())::text));

drop policy if exists "freel-pieces — déposer les siennes" on storage.objects;
create policy "freel-pieces — déposer les siennes"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'freel-pieces' and (storage.foldername(name))[1] = ((select auth.uid())::text));

drop policy if exists "freel-pieces — supprimer les siennes" on storage.objects;
create policy "freel-pieces — supprimer les siennes"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'freel-pieces' and (storage.foldername(name))[1] = ((select auth.uid())::text));
