// Met le jeu en ligne sur GitHub Pages : compile le jeu, puis envoie le dossier « dist »
// sur la branche « gh-pages » du dépôt GitHub. Usage : npm run publier
//
// Il faut auparavant : être connecté à GitHub (gh auth login) et que ce dossier soit relié à
// un dépôt GitHub (git remote « origin »).
import { execSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';

const run = (command, cwd = '.') => execSync(command, { cwd, stdio: 'inherit' });
const read = (command) => execSync(command, { encoding: 'utf8' }).trim();

const remote = read('git remote get-url origin');
const name = read('git config user.name');
const email = read('git config user.email');

run('npm run build');
// Sans ce fichier, GitHub Pages retraite les fichiers avec un outil dont le jeu n'a pas besoin.
writeFileSync('dist/.nojekyll', '');

// Le dossier compilé devient un petit dépôt à lui seul, envoyé tel quel sur « gh-pages ».
if (existsSync('dist/.git')) rmSync('dist/.git', { recursive: true, force: true });
run('git init --quiet --initial-branch=gh-pages', 'dist');
run('git add --all', 'dist');
run(`git -c user.name="${name}" -c user.email="${email}" commit --quiet -m "Publication du jeu"`, 'dist');
run(`git push --force --quiet "${remote}" gh-pages`, 'dist');
rmSync('dist/.git', { recursive: true, force: true });

console.log('\nJeu envoyé. GitHub met une à deux minutes à actualiser la page en ligne.');
