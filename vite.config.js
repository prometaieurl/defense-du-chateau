import { defineConfig } from 'vite';

export default defineConfig({
  // Chemins relatifs : le jeu fonctionne quel que soit le dossier où il est hébergé
  // (par exemple tonpseudo.github.io/defense-du-chateau/).
  base: './',
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
