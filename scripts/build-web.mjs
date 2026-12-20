// Construit le site web installable (iPhone : Partager → Sur l'écran d'accueil) dans dist/.
// Usage : npm run build:web
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const base = (JSON.parse(readFileSync('app.json', 'utf8')).expo.experiments?.baseUrl ?? '').replace(/\/$/, '');
execSync('npx expo export --platform web --output-dir dist --clear', { stdio: 'inherit' });

let html = readFileSync('dist/index.html', 'utf8');
html = html.replace(/<html[^>]*>/, '<html lang="fr">');
html = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">');
const tete = `
    <meta name="theme-color" content="#333333">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="Chantiers">
    <link rel="apple-touch-icon" href="${base}/apple-touch-icon.png">
    <link rel="manifest" href="${base}/manifest.webmanifest">
    <script>if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('${base}/sw.js'));</script>
  </head>`;
html = html.replace('</head>', tete);
writeFileSync('dist/index.html', html);
copyFileSync('dist/index.html', 'dist/404.html'); // GitHub Pages : les liens directs ouvrent l'application
writeFileSync('dist/.nojekyll', ''); // sinon GitHub Pages ignore le dossier _expo
console.log('Site prêt dans dist/');
