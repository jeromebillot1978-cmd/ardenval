/**
 * ============================================================================
 *  Construction optimisée du front-end (esbuild)
 * ============================================================================
 *  npm run build             → dist/web          (site Vercel)
 *  npm run build:crazygames  → dist/crazygames + dist/ardenval-crazygames.zip
 *  npm run build:playgama    → dist/playgama + dist/ardenval-playgama.zip (sandbox Playgama)
 *
 *  • Un seul fichier JS principal minifié (au lieu de ~40 requêtes), avec
 *    découpage automatique : le mode action n'est téléchargé qu'au premier
 *    lancement d'une aventure (chargement différé).
 *  • CSS minifié, HTML allégé, empreintes de version pour le cache navigateur.
 *  • Version CrazyGames : SDK v3 chargé, API absolue (Vercel), aucune
 *    statistique tierce, aucun lien externe.
 * ============================================================================
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const target = ['crazygames', 'playgama'].includes(process.argv[2]) ? process.argv[2] : 'web';
const out = path.join(root, 'dist', target);
const API = process.env.ARDENVAL_API || 'https://ardenval.jercat.fr';
// Vidéos récompensées : coupées par défaut (Basic Launch : CrazyGames désactive les pubs
// et refuse les boutons vidéo sans effet). Full Launch : ARDENVAL_REWARDED=1 npm run build:crazygames
const REWARDED = process.env.ARDENVAL_REWARDED === '1';
// Playgama : couche plateforme Bridge à la place de celle de CrazyGames (même interface).
const platformSwap = {
  name: 'platform-swap',
  setup(b) {
    if (target !== 'playgama') return;
    b.onLoad({ filter: /platform[\\/]crazygames\.js$/ }, () => ({
      contents: fs.readFileSync(path.join(root, 'public/js/platform/playgama.js'), 'utf8'), loader: 'js',
      resolveDir: path.join(root, 'public/js/platform'),
    }));
  },
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// Les imports absolus « /shared/... » pointent vers public/shared.
const sharedAlias = {
  name: 'shared-alias',
  setup(b) { b.onResolve({ filter: /^\/shared\// }, (a) => ({ path: path.join(root, 'public', a.path) })); },
};

const res = await build({
  entryPoints: [path.join(root, 'public/js/main.js')],
  bundle: true, splitting: true, format: 'esm', minify: true, sourcemap: false,
  target: ['es2020', 'safari14'], outdir: path.join(out, 'js'), entryNames: 'app-[hash]', chunkNames: 'c-[hash]',
  plugins: [sharedAlias, platformSwap], metafile: true, legalComments: 'none',
});
const mainFile = Object.keys(res.metafile.outputs).find((f) => res.metafile.outputs[f].entryPoint);
const mainName = path.basename(mainFile);

// style.css puis theme.css (le thème surcharge le style de base), fusionnés et minifiés.
const cssSource = ['style.css', 'theme.css'].map((f) => fs.readFileSync(path.join(root, 'public/css', f), 'utf8')).join('\n');
const css = await build({ stdin: { contents: cssSource, loader: 'css', resolveDir: path.join(root, 'public/css') }, bundle: true, minify: true, write: false });
const cssText = css.outputFiles[0].text;
const cssName = `style-${crypto.createHash('sha1').update(cssText).digest('hex').slice(0, 8)}.css`;
fs.mkdirSync(path.join(out, 'css'));
fs.writeFileSync(path.join(out, 'css', cssName), cssText);

let html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
html = html.replace(/\s*<link rel="stylesheet" href="\/css\/theme\.css" \/>/, '').replace('href="/css/style.css"', `href="css/${cssName}"`)
  .replace(/<script type="module" src="\/js\/main\.js"><\/script>/, `<script type="module" src="js/${mainName}"></script>`)
  .replace(/<link rel="modulepreload"[^>]*>\n?/g, '');
if (target === 'crazygames') {
  // Pas de statistiques Vercel ni de métadonnées de partage : la page vit dans le cadre CrazyGames.
  html = html.replace(/\s*<!-- Statistiques de visites[\s\S]*?insights\/script\.js"><\/script>/, '')
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace(/\s*<meta (property|name)="(og|twitter):[^>]*>/g, '')
    .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
    .replace('</head>', `  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n  <script>window.ARDENVAL_API = ${JSON.stringify(API)}; window.ARDENVAL_REWARDED = ${REWARDED};</script>\n</head>`);
} else if (target === 'playgama') {
  // Le Bridge est le premier script du <head> ; la page reste masquée jusqu'à son initialisation.
  html = html.replace(/\s*<!-- Statistiques de visites[\s\S]*?insights\/script\.js"><\/script>/, '')
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace(/\s*<meta (property|name)="(og|twitter):[^>]*>/g, '')
    .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
    .replace(/<html([^>]*)>/, (m, a) => /class="/.test(a) ? m.replace('class="', 'class="pg-boot ') : `<html${a} class="pg-boot">`)
    .replace(/<head>/, '<head>\n  <script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>\n  <style>html.pg-boot body{visibility:hidden}</style>')
    .replace('</head>', `  <script>window.ARDENVAL_API = ${JSON.stringify(API)}; window.ARDENVAL_REWARDED = true;</script>\n</head>`);
  // Polices embarquées : aucune ressource externe hormis le Bridge et l'API du jeu.
  html = html.replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>/g, '')
    .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link rel="stylesheet" href="./fonts/fonts.css" />');
  fs.cpSync(path.join(root, 'public/fonts'), path.join(out, 'fonts'), { recursive: true });
  fs.writeFileSync(path.join(out, 'playgama-bridge-config.json'), JSON.stringify({
    advertisement: { rewarded: { placementFallback: 'reward', placements: [{ id: 'reward' }] } },
  }, null, 2));
} else {
  fs.copyFileSync(path.join(root, 'public/og-image.jpg'), path.join(out, 'og-image.jpg'));
}
// Le bundle importe ses morceaux en chemins relatifs : on sert depuis la racine du dossier.
html = html.replace(`src="js/${mainName}"`, `src="./js/${mainName}"`).replace(`href="css/${cssName}"`, `href="./css/${cssName}"`);
fs.writeFileSync(path.join(out, 'index.html'), html);

// Bilan des tailles (brut et compressé gzip)
let raw = 0, gz = 0;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) return walk(p);
  const b = fs.readFileSync(p); raw += b.length; gz += zlib.gzipSync(b).length;
});
walk(out);
console.log(`✔ ${target} : ${(raw / 1024).toFixed(0)} Ko (≈ ${(gz / 1024).toFixed(0)} Ko compressés) → ${path.relative(root, out)}`);

if (target === 'crazygames' || target === 'playgama') {
  const zip = path.join(root, 'dist', `ardenval-${target}.zip`);
  fs.rmSync(zip, { force: true });
  execSync(`cd "${out}" && zip -qr "${zip}" .`);
  console.log(`✔ Archive à téléverser (${target}) : ${path.relative(root, zip)}`);
}
