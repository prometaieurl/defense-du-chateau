// Prépare le jeu pour une publication comme page privée dans Claude (un « artifact »).
// Usage : npm run build, puis node tools/page-claude.mjs
//
// Claude attend une page sans en-tête (<html>, <head>, <body>) : ce script en fabrique une à
// partir du jeu compilé, avec les styles recopiés dedans, et dresse la liste des fichiers
// (modèles, sons, programme) à publier à côté d'elle.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = 'dist';
const PAGE = 'defense-du-chateau.html';
const html = readFileSync(join(DIST, 'index.html'), 'utf8');

const find = (pattern, what) => {
  const match = html.match(pattern);
  if (!match) throw new Error(`${what} introuvable dans dist/index.html`);
  return match[1];
};
const title = find(/<title>([^<]*)<\/title>/, 'Le titre');
const cssPath = find(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"/, 'La feuille de styles');
const jsPath = find(/<script type="module"[^>]*src="\.\/([^"]+)"/, 'Le programme');
const body = find(/<body>([\s\S]*)<\/body>/, 'Le contenu de la page');

const page = `<title>${title}</title>
<style>
${readFileSync(join(DIST, cssPath), 'utf8').trim()}
</style>
${body.trim()}
<script type="module" src="${jsPath}"></script>
`;
writeFileSync(join(DIST, PAGE), page);

// Tout ce que la page charge : le programme, les paquets de modèles 3D, les textures, les sons,
// les licences. Claude n'accepte que certains types de fichiers (.js, .json, .png, .mp3, .txt...) :
// c'est pour cela que les modèles sont regroupés en fichiers .json (voir tools/paquets.mjs).
const SKIP = new Set(['index.html', PAGE, cssPath, 'manifest.webmanifest', '.nojekyll', 'fichiers-claude.json']);
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'icons') walk(path);
      continue;
    }
    const published = relative(DIST, path).replaceAll('\\', '/');
    if (SKIP.has(published)) continue;
    files.push({ path: published });
  }
})(DIST);
writeFileSync(join(DIST, 'fichiers-claude.json'), JSON.stringify(files));

const size = files.reduce((sum, file) => sum + statSync(join(DIST, file.path)).size, 0);
console.log(`Page : ${DIST}/${PAGE} (${Math.round(page.length / 1024)} Ko)`);
console.log(`Fichiers à publier avec elle : ${files.length}, ${(size / 1048576).toFixed(1)} Mo au total`);
