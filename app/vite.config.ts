// Depuis `vitest/config` et non `vite` : à partir de vitest 4, la clé `test`
// n'est plus connue du type de Vite, et le typage refusait la configuration.
import { defineConfig } from 'vitest/config';
import { searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      /*
       * Le guide de l'écran Compte copie `docs/supabase.sql`, importé tel quel
       * (`?raw`) pour qu'il n'en existe qu'une source. Le fichier est hors de
       * `app/` : le serveur de développement (et Vitest) le refusaient. Le
       * DOSSIER, pas le fichier : Vite contrôle l'identifiant avec sa requête
       * (`supabase.sql?raw`), qu'une entrée de fichier ne couvre jamais —
       * essayé, « Denied ID ». `docs/` est public, comme tout le dépôt ; seul
       * le serveur local s'en trouve ouvert, le build n'en dépend pas.
       */
      allow: [searchForWorkspaceRoot(process.cwd()), '../docs']
    }
  },
  // L'application est servie depuis un sous-chemin sur GitHub Pages ;
  // les chemins relatifs évitent d'avoir à connaître la base au build.
  base: './',
  build: {
    // Le budget réel est vérifié par `scripts/verifier-budget.mjs`, poste par
    // poste. Cet avertissement-ci ne sert qu'à faire remarquer un chunk
    // anormalement gros pendant un build local.
    chunkSizeWarningLimit: 200,
    target: 'es2022',
    rolldownOptions: {
      output: {
        /**
         * React et Zustand à part.
         *
         * Ils ne changent pas d'un déploiement à l'autre : les séparer laisse
         * le cache du navigateur les conserver. Dans un paquet unique,
         * modifier une ligne de code invalidait 248 Ko ; ici, 55.
         *
         * Un motif sur le chemin, et non plus la liste `manualChunks` : Vite 8
         * assemble avec Rolldown, qui refuse la liste. `scheduler` y est nommé
         * parce que React DOM l'emporte ; oublié, il partirait avec le code
         * réécrit à chaque déploiement.
         */
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /[\\/]node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/ }
          ]
        }
      }
    }
  },
  test: {
    // Le domaine et l'état se testent sans DOM : `node` est plus rapide et
    // garantit au passage qu'ils n'en dépendent pas. Seuls les composants
    // demandent un DOM, déclaré par une annotation en tête de leur fichier
    // (`@vitest-environment jsdom`).
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    globals: true
  }
});
