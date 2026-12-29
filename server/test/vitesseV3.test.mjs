/**
 * vitesseV3.test.mjs — lot V3 de la vitesse (29/12/2026) : l'interface CONSTRUITE (vite build, puis vite preview à la
 * même adresse, http://localhost:5173), lancée par demarrer-cotemaster.bat → ui/scripts/lancer-interface.mjs.
 *
 *   V3-1 vite.config.js : hors du bac, le dossier construit est %USERPROFILE%\CoteMaster\interface-construite (hors
 *        OneDrive), vidé à chaque construction ; développement et version construite sur 5173, port strict ; dans le bac
 *        seulement, ui/dist (ou CM_DOSSIER_CONSTRUIT) et le port CM_PORT_INTERFACE ;
 *   V3-1 (suite) : aucune configuration PostCSS cherchée au-dessus de ui/ ;
 *   V3-2 verifierDossier : le nom ; jamais l'interface ni un de ses parents, même par un lien ; jamais un lien, ni un
 *        chemin qui passe par un lien ; au premier niveau, seulement ce qu'une construction y met (index.html, assets,
 *        la marque, ui/public, ce que la marque d'avant a noté) ; dedans, aucun lien, aucune base (db, -wal, -shm,
 *        -journal, à tout niveau), pas plus de LIMITE_ENTREES entrées ;
 *   V3-3 lancer : le port déjà pris → rien ne se construit ni ne démarre ; construite puis servie, marquée ; resservie
 *        sans construire si rien n'a changé ; reconstruite si l'empreinte, un fichier ou sa taille change ; l'interface
 *        changée pendant la construction → servie sans marque ; ratée ou refusée → l'interface de développement, comme
 *        avant ; le service raté remonte (rien d'autre ne démarre) ;
 *   V3-4 demarrer-cotemaster.bat : le fichier entier, celui d'avant sauf la ligne 8 ; fins de ligne LF comme le dépôt ;
 *   V3-5 main.js : un onglet d'avant la relance se recharge une fois (vite:preloadError), jamais en boucle ;
 *   V3-6 dans le bac seulement : le VRAI lanceur, le port déjà pris, s'arrête (code 1) sans rien construire ; sinon il
 *        construit (dans un dossier temporaire) et sert sur un port libre ; les adresses profondes rendent la page ;
 *        l'interface construite parle à http://localhost:4000/api ; relancé, il resert sans construire ; une variable
 *        VITE_ de plus, il reconstruit ; ui/ intact ;
 *   V3-7 empreinteDeLInterface : chaque fichier de l'interface, les modules installés et les variables VITE_ comptent ;
 *        les modules eux-mêmes, les constructions, le cache et les fichiers passagers de Vite, non ;
 *   V3-8 principal, avec un faux Vite : le vrai câblage (construire et servir sans relire vite.config.js, le repli comme
 *        npm run dev) ; NODE_ENV remis après la construction (le repli ne tourne pas en production, l'empreinte reprise
 *        après ne change pas) ; codes de sortie 1 quand rien ne démarre.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { SERVEUR } from './aides/isolement.mjs';
import * as bac from '../src/config/bacASable.js';

const RACINE = path.resolve(SERVEUR, '..');
const UI = path.join(RACINE, 'ui');
const LANCEUR = path.join(UI, 'scripts', 'lancer-interface.mjs');
const lire = (f) => fs.readFileSync(f, 'utf8');
const dansLeBac = (() => {
  try {
    return fs.lstatSync(path.join(UI, 'node_modules')).isSymbolicLink();
  } catch {
    return false;
  }
})();
const { verifierDossier, lancer, principal, empreinteDeLInterface, dejaConstruite, portLibre: portLibreSelonLeLanceur, NOMS_PERMIS, FICHIER_EMPREINTE, LIMITE_ENTREES } = await import(pathToFileURL(LANCEUR).href);
const temporaire = (nom) => fs.mkdtempSync(path.join(os.tmpdir(), `${nom}-`));
const effacer = (d) => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

test('V3-1 vite.config.js : le dossier construit hors OneDrive, vidé ; 5173 strict ; le bac à part', async () => {
  const texte = lire(path.join(UI, 'vite.config.js'));
  assert.match(texte, /\n {2}: path\.join\(os\.homedir\(\), 'CoteMaster', 'interface-construite'\);\n/);
  assert.match(texte, /const DOSSIER_CONSTRUIT = cacheAPart\n {2}\? process\.env\.CM_DOSSIER_CONSTRUIT\?\.trim\(\) \|\| path\.join\(ICI, 'dist'\)\n/);
  assert.match(texte, /const PORT_INTERFACE = cacheAPart && \/\^\\d\{4,5\}\$\/\.test\(process\.env\.CM_PORT_INTERFACE \?\? ''\) \? Number\(process\.env\.CM_PORT_INTERFACE\) : 5173;/);
  assert.equal((texte.match(/CM_DOSSIER_CONSTRUIT|CM_PORT_INTERFACE/g) ?? []).length, 5, 'les deux réglages du bac, et nulle part ailleurs');
  const config = (await import(`${pathToFileURL(path.join(UI, 'vite.config.js')).href}?v3-1`)).default;
  const dansUnBac = dansLeBac || /^\s*(1|true|oui|yes|on)\s*$/i.test(process.env.CM_BAC_A_SABLE ?? '');
  const port = dansUnBac && /^\d{4,5}$/.test(process.env.CM_PORT_INTERFACE ?? '') ? Number(process.env.CM_PORT_INTERFACE) : 5173;
  assert.equal(config.build.emptyOutDir, true);
  assert.deepEqual(config.server, { port, strictPort: true });
  assert.deepEqual(config.preview, { port, strictPort: true });
  assert.equal(config.appType ?? 'spa', 'spa', 'les adresses profondes (/match-a-venir/…) rendent index.html');
  assert.deepEqual(config.css, { postcss: {} }, "aucune configuration PostCSS cherchée au-dessus de ui/ : l'empreinte ne la verrait pas");
  const attendu = dansUnBac
    ? process.env.CM_DOSSIER_CONSTRUIT?.trim() || path.join(UI, 'dist')
    : path.join(os.homedir(), 'CoteMaster', 'interface-construite');
  assert.equal(config.build.outDir, attendu);
  if (!process.env.CM_DOSSIER_CONSTRUIT?.trim()) assert.ok(NOMS_PERMIS.includes(path.basename(config.build.outDir)), 'un nom que le lanceur accepte');
});

test("V3-2 verifierDossier : le nom, jamais l'interface ni un parent, jamais un lien, aucune base dedans", () => {
  const tmp = temporaire('v3-2');
  try {
    const ui = path.join(tmp, 'projet', 'ui');
    fs.mkdirSync(ui, { recursive: true });
    assert.deepEqual([...NOMS_PERMIS], ['interface-construite', 'dist']);
    assert.equal(LIMITE_ENTREES, 5000);
    assert.equal(verifierDossier(path.join(tmp, 'CoteMaster', 'interface-construite'), ui), null, 'absent : rien à vider');
    assert.equal(verifierDossier('dist', ui), null);
    for (const faux of [path.join(tmp, 'CoteMaster'), tmp, path.join(tmp, 'projet'), ui, os.homedir(), path.join(tmp, 'interface'), path.join(tmp, 'dist2')]) {
      assert.match(verifierDossier(faux, ui) ?? '', /ne s'appelle ni|contient l'interface/, faux);
    }
    for (const vide of ['', '  ', undefined, null, 5]) assert.match(verifierDossier(vide, ui) ?? '', /aucun dossier/);
    // un parent qui porterait le bon nom
    const uiDedans = path.join(tmp, 'dist', 'ui');
    fs.mkdirSync(uiDedans, { recursive: true });
    assert.match(verifierDossier(path.join(tmp, 'dist'), uiDedans) ?? '', /contient l'interface/);
    assert.match(verifierDossier(path.join(tmp, 'dist'), path.join(tmp, 'dist', 'absent', 'ui')) ?? '', /contient l'interface/, 'même si l\'interface n\'existe pas');
    // … ou qui le serait par un lien (cibles des liens : toujours dans tmp)
    const racine = path.join(tmp, 'racine');
    const uiProfond = path.join(racine, 'dist', 'ui');
    fs.mkdirSync(uiProfond, { recursive: true });
    fs.symlinkSync(racine, path.join(tmp, 'lien'), 'junction');
    assert.match(verifierDossier(path.join(tmp, 'lien', 'dist'), uiProfond) ?? '', /contient l'interface/);
    // le dossier lui-même est un lien
    const cible = path.join(tmp, 'cible');
    fs.mkdirSync(cible);
    fs.mkdirSync(path.join(tmp, 'x'));
    fs.symlinkSync(cible, path.join(tmp, 'x', 'interface-construite'), 'junction');
    assert.match(verifierDossier(path.join(tmp, 'x', 'interface-construite'), ui) ?? '', /est un lien/);
    // une construction d'avant : à vider ; avec une base, à n'importe quel niveau : jamais
    const d = path.join(tmp, 'CoteMaster', 'interface-construite');
    fs.mkdirSync(path.join(d, 'assets', 'profond'), { recursive: true });
    fs.writeFileSync(path.join(d, 'index.html'), '<div id="app"></div>');
    fs.writeFileSync(path.join(d, 'assets', 'index-abc.js'), '');
    assert.equal(verifierDossier(d, ui), null, "une construction d'avant : à vider");
    for (const base of ['match-stats.db', 'match-stats.db-wal', 'match-stats.db-shm', 'x.sqlite', 'x.SQLITE3', 'y-journal', 'assets/z.db', 'assets/profond/z.db-wal']) {
      const f = path.join(d, ...base.split('/'));
      fs.writeFileSync(f, '');
      assert.match(verifierDossier(d, ui) ?? '', /ressemble à une base de données/, base);
      fs.rmSync(f);
    }
    assert.equal(verifierDossier(d, ui), null);
    // un lien dedans
    fs.symlinkSync(cible, path.join(d, 'assets', 'lien'), 'junction');
    assert.match(verifierDossier(d, ui) ?? '', /contient un lien/);
    fs.unlinkSync(path.join(d, 'assets', 'lien'));
    assert.equal(verifierDossier(d, ui), null);
    // trop d'entrées : ce n'est pas une interface construite
    assert.equal(verifierDossier(d, ui, { limite: 4 }), null, '4 entrées : index.html, assets, index-abc.js, profond');
    fs.writeFileSync(path.join(d, 'assets', 'a.js'), '');
    fs.writeFileSync(path.join(d, 'assets', 'b.js'), '');
    assert.match(verifierDossier(d, ui, { limite: 4 }) ?? '', /plus de 4 entrées/);
    fs.rmSync(path.join(d, 'assets', 'a.js'));
    fs.rmSync(path.join(d, 'assets', 'b.js'));
    // au premier niveau, rien d'autre que ce qu'une construction y met : le « dist » d'autre chose n'est jamais vidé
    fs.writeFileSync(path.join(d, 'README.md'), '');
    assert.match(verifierDossier(d, ui) ?? '', /contient README\.md, qu'une construction n'y met pas/);
    fs.rmSync(path.join(d, 'README.md'));
    // … sauf les fichiers de ui/public (sans la casse, comme Windows) et ceux que la marque d'avant a notés
    fs.writeFileSync(path.join(d, 'Favicon.ICO'), '');
    assert.match(verifierDossier(d, ui) ?? '', /contient Favicon\.ICO, qu'une construction n'y met pas/, 'sans ui/public');
    fs.mkdirSync(path.join(ui, 'public'));
    fs.writeFileSync(path.join(ui, 'public', 'FAVICON.ico'), '');
    assert.equal(verifierDossier(d, ui), null, 'copié de ui/public');
    fs.rmSync(path.join(ui, 'public'), { recursive: true });
    fs.writeFileSync(path.join(d, FICHIER_EMPREINTE), JSON.stringify({ version: 1, empreinte: 'e', fichiers: { 'assets/index-abc.js': 0, 'favicon.ico': 0, 'index.html': 20 } }));
    assert.equal(verifierDossier(d, ui), null, "noté par la marque d'avant (retiré depuis de ui/public)");
    fs.writeFileSync(path.join(d, FICHIER_EMPREINTE), '{ abîmée');
    assert.match(verifierDossier(d, ui) ?? '', /contient Favicon\.ICO/, 'une marque illisible ne permet rien de plus');
    fs.rmSync(path.join(d, 'Favicon.ICO'));
    assert.equal(verifierDossier(d, ui), null, 'la marque elle-même, même abîmée, est à sa place');
    fs.rmSync(path.join(d, FICHIER_EMPREINTE));
    // un chemin qui passe par un lien, même sans rien de l'interface derrière (cible dans tmp)
    fs.mkdirSync(path.join(tmp, 'ailleurs', 'dist'), { recursive: true });
    fs.symlinkSync(path.join(tmp, 'ailleurs'), path.join(tmp, 'vers-ailleurs'), 'junction');
    assert.match(verifierDossier(path.join(tmp, 'vers-ailleurs', 'dist'), ui) ?? '', /passe par un lien \(son vrai chemin : /);
    assert.equal(verifierDossier(path.join(tmp, 'ailleurs', 'dist'), ui), null, 'le même dossier, par son vrai chemin');
    // un fichier à la place du dossier
    fs.writeFileSync(path.join(tmp, 'projet', 'dist'), 'pas un dossier');
    assert.match(verifierDossier(path.join(tmp, 'projet', 'dist'), ui) ?? '', /n'est pas un dossier/);
  } finally {
    effacer(tmp);
  }
});

function gestes({ dossier, construction = 'ok', service = 'ok', contenu = 'console.log(1)', vider = true } = {}) {
  const journal = [];
  return {
    journal,
    construire: async () => {
      journal.push('construire');
      if (construction !== 'ok') throw new Error(construction);
      if (vider) effacer(dossier);
      fs.mkdirSync(path.join(dossier, 'assets'), { recursive: true });
      fs.writeFileSync(path.join(dossier, 'index.html'), '<div id="app"></div>');
      fs.writeFileSync(path.join(dossier, 'assets', 'index-abc.js'), contenu);
    },
    servir: async () => {
      journal.push('servir');
      if (service !== 'ok') throw new Error(service);
    },
    developper: async () => {
      journal.push('developper');
    },
    ecrire: (t) => journal.push(`dit : ${t}`),
    ecrireErreur: (t) => journal.push(`erreur : ${t}`)
  };
}
const gestesSeuls = (g) => g.journal.filter((x) => !/^(dit|erreur) : /.test(x));

test('V3-3 lancer : construite, marquée, resservie sans construire ; reconstruite au moindre changement ; repli', async () => {
  const tmp = temporaire('v3-3');
  try {
    const ui = path.join(tmp, 'ui');
    fs.mkdirSync(ui);
    const dossier = path.join(tmp, 'interface-construite');
    const config = { build: { outDir: dossier } };
    let t = 0;
    const maintenant = () => (t += 12_345);
    let g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e1', maintenant }), 'construite');
    assert.deepEqual(gestesSeuls(g), ['construire', 'servir']);
    assert.ok(g.journal.some((x) => /^dit : Interface construite en 12,3 s/.test(x)), g.journal.join('\n'));
    const marque = JSON.parse(lire(path.join(dossier, FICHIER_EMPREINTE)));
    assert.deepEqual(marque, { version: 1, empreinte: 'e1', construiteLe: new Date(24_690).toISOString(), fichiers: { 'assets/index-abc.js': 14, 'index.html': 20 } });
    // rien n'a changé : resservie telle quelle
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e1' }), 'deja-construite');
    assert.deepEqual(gestesSeuls(g), ['servir']);
    assert.ok(g.journal.some((x) => /^dit : Interface déjà construite le \d\d\/\d\d à \d\d h \d\d : rien n'a changé depuis/.test(x)), g.journal.join('\n'));
    // l'empreinte change
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e2' }), 'construite');
    assert.deepEqual(gestesSeuls(g), ['construire', 'servir']);
    assert.equal(dejaConstruite(dossier, 'e2')?.empreinte, 'e2');
    assert.equal(dejaConstruite(dossier, 'e1'), null);
    // un fichier manque, ou sa taille change
    fs.rmSync(path.join(dossier, 'assets', 'index-abc.js'));
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e2' }), 'construite');
    fs.appendFileSync(path.join(dossier, 'index.html'), ' ');
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e2' }), 'construite');
    assert.equal(dejaConstruite(dossier, 'e2')?.fichiers['index.html'], 20);
    // une marque abîmée
    fs.writeFileSync(path.join(dossier, FICHIER_EMPREINTE), '{ pas du JSON');
    assert.equal(dejaConstruite(dossier, 'e2'), null);
    // l'empreinte illisible : reconstruite, et pas de marque (la suivante reconstruira aussi), même si Vite n'a pas vidé
    g = gestes({ dossier, vider: false });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => { throw new Error('EBUSY'); } }), 'construite');
    assert.ok(g.journal.some((x) => /^erreur : Je n'ai pas pu relire l'interface \(EBUSY\) : je la reconstruis\./.test(x)));
    assert.equal(fs.existsSync(path.join(dossier, FICHIER_EMPREINTE)), false);
    // la construction ratée : l'interface de développement, comme avant
    g = gestes({ dossier, construction: 'Rollup a échoué' });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e3' }), 'developpement');
    assert.deepEqual(gestesSeuls(g), ['construire', 'developper']);
    assert.ok(g.journal.some((x) => x === "erreur : La construction de l'interface a échoué : Rollup a échoué"));
    assert.ok(g.journal.some((x) => /interface de développement à la place, comme avant/.test(x)));
    // le dossier refusé : aucune construction, rien d'effacé
    g = gestes({ dossier: tmp });
    assert.equal(await lancer({ config: { build: { outDir: tmp } }, ui, ...g, empreinte: () => 'e1' }), 'developpement');
    assert.deepEqual(gestesSeuls(g), ['developper']);
    fs.writeFileSync(path.join(dossier, 'match-stats.db'), '');
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e1' }), 'developpement');
    assert.deepEqual(gestesSeuls(g), ['developper']);
    assert.ok(fs.existsSync(path.join(dossier, 'match-stats.db')), 'la « base » est restée');
    fs.rmSync(path.join(dossier, 'match-stats.db'));
    // le service raté remonte, sans développement derrière (construite ou déjà construite)
    g = gestes({ dossier, service: 'Port 5173 is already in use' });
    await assert.rejects(lancer({ config, ui, ...g, empreinte: () => 'e4' }), /already in use/);
    assert.deepEqual(gestesSeuls(g), ['construire', 'servir']);
    g = gestes({ dossier, service: 'Port 5173 is already in use' });
    await assert.rejects(lancer({ config, ui, ...g, empreinte: () => 'e4' }), /already in use/);
    assert.deepEqual(gestesSeuls(g), ['servir']);
    // une construction qui n'a pas vidé le dossier : la marque d'avant ne se compte pas parmi les fichiers
    g = gestes({ dossier, vider: false });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e5' }), 'construite');
    assert.deepEqual(Object.keys(dejaConstruite(dossier, 'e5')?.fichiers ?? {}).sort(), ['assets/index-abc.js', 'index.html']);
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e5' }), 'deja-construite');
    // l'interface change pendant la construction : servie, mais sans marque (le lancement suivant reconstruit)
    let n = 0;
    g = gestes({ dossier, vider: false });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => (++n === 1 ? 'e6' : 'e7') }), 'construite');
    assert.deepEqual(gestesSeuls(g), ['construire', 'servir']);
    assert.equal(n, 2, "l'empreinte reprise une fois, après la construction");
    assert.ok(g.journal.some((x) => /^erreur : \(L'interface a changé pendant la construction : je sers celle-ci/.test(x)), g.journal.join('\n'));
    assert.equal(fs.existsSync(path.join(dossier, FICHIER_EMPREINTE)), false, "aucune marque, pas même celle d'avant");
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e6' }), 'construite');
    // … ou devenue illisible après : pareil
    n = 0;
    g = gestes({ dossier, vider: false });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => { if (++n === 1) return 'e8'; throw new Error('EPERM'); } }), 'construite');
    assert.ok(g.journal.some((x) => /^erreur : \(Je n'ai pas pu relire l'interface après la construction : EPERM/.test(x)), g.journal.join('\n'));
    assert.equal(fs.existsSync(path.join(dossier, FICHIER_EMPREINTE)), false);
    g = gestes({ dossier });
    assert.equal(await lancer({ config, ui, ...g, empreinte: () => 'e5' }), 'construite');
    assert.equal(dejaConstruite(dossier, 'e5')?.empreinte, 'e5');
    // le vrai essai du port, là où Vite écoutera
    const occupant = net.createServer();
    const pris = await new Promise((ok) => occupant.listen(0, 'localhost', () => ok(occupant.address().port)));
    try {
      assert.equal(await portLibreSelonLeLanceur(pris), false);
    } finally {
      await new Promise((ok) => occupant.close(ok));
    }
    assert.equal(await portLibreSelonLeLanceur(pris), true, 'libéré');
    // le port déjà pris : rien ne se construit ni ne démarre, même avec une empreinte nouvelle
    g = gestes({ dossier });
    assert.equal(await lancer({ config: { ...config, preview: { port: 5173 } }, ui, ...g, empreinte: () => 'e9', portEstLibre: async () => false }), 'port-pris');
    assert.deepEqual(gestesSeuls(g), []);
    assert.ok(g.journal.some((x) => /^erreur : Le port 5173 est déjà pris : une ancienne fenêtre de CôteMaster est sans doute restée ouverte\./.test(x)), g.journal.join('\n'));
    assert.equal(dejaConstruite(dossier, 'e5')?.empreinte, 'e5', 'la construction d\'avant est restée');
  } finally {
    effacer(tmp);
  }
});

test('V3-4 demarrer-cotemaster.bat : seule la ligne 8 change, en LF', () => {
  const texte = lire(path.join(RACINE, 'demarrer-cotemaster.bat'));
  assert.equal(texte.includes('\r'), false, 'en LF, comme le dépôt');
  // le fichier entier : celui d'avant ce lot, sauf la ligne 8 (l'interface)
  const attendu = [
    '@echo off',
    'REM Double-clique ce fichier pour demarrer CoteMaster : ca ouvre deux fenetres',
    'REM (backend + interface) qui restent actives independamment de Claude Code —',
    "REM tant que ces deux fenetres restent ouvertes, l'appli tourne, meme si tu",
    'REM fermes Claude Code ou changes de conversation.',
    '',
    'start "CoteMaster - Serveur (port 4000)" cmd /k "cd /d %~dp0server && npm run dev"',
    'start "CoteMaster - Interface (port 5173)" cmd /k "cd /d %~dp0ui && node scripts\\lancer-interface.mjs"',
    '',
    'echo.',
    'echo CoteMaster demarre dans deux nouvelles fenetres.',
    'echo Ouvre http://localhost:5173 dans ton navigateur.',
    'echo Pour tout arreter : ferme les deux fenetres ouvertes (ou Ctrl+C dans chacune).',
    'echo.',
    'pause',
    ''
  ].join('\n');
  assert.equal(texte, attendu);
});

test("V3-5 main.js : un onglet d'avant la relance se recharge une fois par minute au plus", () => {
  const texte = lire(path.join(UI, 'src', 'main.js'));
  const bloc = texte.match(/window\.addEventListener\('vite:preloadError', \(event\) => \{\n[\s\S]*?\n\}\);\n/)?.[0];
  assert.ok(bloc, 'le bloc vite:preloadError');
  assert.ok(texte.indexOf(bloc) < texte.indexOf('const app = createApp(App);'), 'posé avant le montage');
  const essayer = ({ stock = {}, maintenant, casse = false }) => {
    let ecouteur = null;
    const vu = { recharge: 0, empeche: 0 };
    const sessionStorage = {
      getItem: (k) => {
        if (casse) throw new Error('interdit');
        return k in stock ? stock[k] : null;
      },
      setItem: (k, v) => {
        stock[k] = String(v);
      }
    };
    const window = {
      addEventListener: (nom, f) => {
        if (nom === 'vite:preloadError') ecouteur = f;
      },
      sessionStorage,
      location: { reload: () => { vu.recharge += 1; } }
    };
    vm.runInNewContext(bloc, { window, Date: { now: () => maintenant }, Number, String });
    ecouteur({ preventDefault: () => { vu.empeche += 1; } });
    return { ...vu, stock };
  };
  const cle = 'cotemaster-rechargement-apres-construction';
  let r = essayer({ maintenant: 1_000_000 });
  assert.deepEqual([r.recharge, r.empeche, r.stock[cle]], [1, 1, '1000000']);
  r = essayer({ stock: { [cle]: '1000000' }, maintenant: 1_000_000 + 59_999 });
  assert.deepEqual([r.recharge, r.empeche], [0, 0], "moins d'une minute : l'erreur reste, pas de boucle");
  r = essayer({ stock: { [cle]: '1000000' }, maintenant: 1_000_000 + 60_000 });
  assert.deepEqual([r.recharge, r.empeche], [1, 1]);
  r = essayer({ maintenant: 5, casse: true });
  assert.deepEqual([r.recharge, r.empeche], [0, 0], 'sans sessionStorage : jamais de rechargement');
});

/** Un port libre, essayé là où le lanceur et Vite écouteront : « localhost » (::1 ou 127.0.0.1 selon Windows). */
async function portLibre() {
  return new Promise((ok, ko) => {
    const s = net.createServer();
    s.once('error', ko);
    s.listen(0, 'localhost', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

/** Lance le vrai lanceur ; rend l'adresse qu'il annonce (Vite : « Local: http://localhost:<port>/ »), ce qu'il a dit, et de quoi l'arrêter. */
async function lancerLeVrai(env) {
  const enfant = spawn(process.execPath, [LANCEUR], { cwd: UI, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let lu = '';
  const texte = () => lu.replace(/\x1b\[[0-9;]*m/g, '');
  enfant.stdout.on('data', (d) => { lu += d; });
  enfant.stderr.on('data', (d) => { lu += d; });
  const fini = new Promise((ok) => enfant.once('close', ok));
  const arreter = async () => {
    enfant.kill();
    await fini;
  };
  try {
    const adresse = await new Promise((ok, ko) => {
      const minuteur = setInterval(() => {
        const m = texte().match(/Local:\s+(http:\/\/\S+?:\d+)\//);
        if (m) {
          clearInterval(minuteur);
          ok(m[1]);
        }
      }, 200);
      fini.then(() => {
        clearInterval(minuteur);
        ko(new Error(`le lanceur s'est arrêté :\n${texte()}`));
      });
      setTimeout(() => {
        clearInterval(minuteur);
        ko(new Error(`pas d'adresse après 180 s :\n${texte()}`));
      }, 180_000).unref();
    });
    return { adresse, texte, arreter };
  } catch (erreur) {
    await arreter();
    throw erreur;
  }
}

/**
 * Le vrai lanceur sur un port libre. Une seule relance, et seulement si son propre essai du port le trouve pris (repris
 * entre-temps par un autre essai) : cet essai vient avant toute construction, les vérifications restent donc exactes.
 */
async function lancerSurUnPortLibre(env) {
  for (let fois = 1; ; fois += 1) {
    try {
      return await lancerLeVrai({ ...env, CM_PORT_INTERFACE: String(await portLibre()) });
    } catch (erreur) {
      if (fois >= 2 || !/est déjà pris : une ancienne fenêtre/.test(erreur?.message ?? '')) throw erreur;
    }
  }
}

test('V3-6 le vrai lanceur, dans le bac : construit, sert, adresses profondes, API 4000, resert, reconstruit, ui/ intact', {
  skip: dansLeBac ? false : 'hors du bac : le vrai lanceur construirait dans le dossier de Pierre',
  timeout: 400_000
}, async () => {
  const avant = { entrees: fs.readdirSync(UI).sort(), dossier: fs.statSync(UI).mtimeMs };
  const tmp = temporaire('v3-6');
  const sortie = path.join(tmp, 'interface-construite');
  const propre = Object.fromEntries(Object.entries(process.env).filter(([k]) => !bac.MOTIF_SECRET.test(k) && !bac.SECRETS.includes(k) && !/^NODE_TEST/.test(k) && !/^VITE_/.test(k)));
  try {
    // le port déjà pris : le vrai lanceur le dit, ne construit rien et s'arrête (code 1)
    const occupant = net.createServer();
    const portPris = await new Promise((ok) => occupant.listen(0, 'localhost', () => ok(occupant.address().port)));
    try {
      const enfant = spawn(process.execPath, [LANCEUR], { cwd: UI, env: { ...propre, CM_PORT_INTERFACE: String(portPris), CM_DOSSIER_CONSTRUIT: sortie }, stdio: ['ignore', 'pipe', 'pipe'] });
      let lu = '';
      enfant.stdout.on('data', (d) => { lu += d; });
      enfant.stderr.on('data', (d) => { lu += d; });
      const code = await new Promise((ok) => enfant.once('close', ok));
      assert.equal(code, 1, lu);
      assert.match(lu, new RegExp(`Le port ${portPris} est déjà pris : une ancienne fenêtre de CôteMaster`));
      assert.doesNotMatch(lu, /Construction de l'interface/);
      assert.equal(fs.existsSync(sortie), false, 'rien de construit');
    } finally {
      await new Promise((ok) => occupant.close(ok));
    }
    const env = { ...propre, CM_DOSSIER_CONSTRUIT: sortie };
    const premier = await lancerSurUnPortLibre(env);
    let html;
    try {
      assert.match(premier.texte(), /Interface construite en [\d,]+ s/);
      assert.doesNotMatch(premier.texte(), /développement à la place|déjà construite/);
      const page = await fetch(`${premier.adresse}/`);
      assert.equal(page.status, 200);
      html = await page.text();
      assert.match(html, /<div id="app"><\/div>/);
      for (const profonde of ['/match-a-venir/abc-123', '/equipe/Arsenal', '/equipe/1.%20FC%20K%C3%B6ln', '/matches?onglet=opportunites']) {
        const r = await fetch(`${premier.adresse}${profonde}`);
        assert.equal(r.status, 200, profonde);
        assert.equal(await r.text(), html, `${profonde} rend la même page`);
      }
      const scripts = [...html.matchAll(/src="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
      assert.ok(scripts.length >= 1, html);
      const js = await fetch(`${premier.adresse}${scripts[0]}`);
      assert.equal(js.status, 200);
      assert.match(js.headers.get('content-type') ?? '', /javascript/);
    } finally {
      await premier.arreter();
    }
    const fichiers = fs.readdirSync(path.join(sortie, 'assets')).filter((f) => f.endsWith('.js'));
    assert.ok(fichiers.length >= 10, `${fichiers.length} morceaux`);
    const tout = fichiers.map((f) => lire(path.join(sortie, 'assets', f))).join('\n');
    assert.ok(tout.includes('http://localhost:4000/api'), "l'adresse de l'API");
    assert.equal(/\/@vite\/client|import\.meta\.hot/.test(tout), false, 'rien du mode développement');
    const marque = JSON.parse(lire(path.join(sortie, FICHIER_EMPREINTE)));
    assert.equal(marque.fichiers['index.html'], Buffer.byteLength(html));
    // relancé sans rien changer : resservi sans construire
    const second = await lancerSurUnPortLibre(env);
    try {
      assert.match(second.texte(), /Interface déjà construite le \d\d\/\d\d à \d\d h \d\d : rien n'a changé depuis/);
      assert.doesNotMatch(second.texte(), /Interface construite en/);
      const r = await fetch(`${second.adresse}/equipe/Arsenal`);
      assert.equal(await r.text(), html);
    } finally {
      await second.arreter();
    }
    // une variable VITE_ de plus : l'empreinte par défaut du vrai lanceur la voit, il reconstruit
    const troisieme = await lancerSurUnPortLibre({ ...env, VITE_TEMOIN_V3: '1' });
    try {
      assert.match(troisieme.texte(), /Interface construite en [\d,]+ s/);
      assert.doesNotMatch(troisieme.texte(), /déjà construite|développement à la place/);
    } finally {
      await troisieme.arreter();
    }
    assert.notEqual(JSON.parse(lire(path.join(sortie, FICHIER_EMPREINTE))).empreinte, marque.empreinte, 'une autre empreinte');
  } finally {
    effacer(tmp);
  }
  assert.deepEqual(fs.readdirSync(UI).sort(), avant.entrees, 'ui/ : aucune entrée en plus ni en moins');
  assert.equal(fs.statSync(UI).mtimeMs, avant.dossier);
});

test("V3-7 empreinteDeLInterface : l'interface, ses modules et les variables VITE_ comptent ; le reste, non", () => {
  const tmp = temporaire('v3-7');
  try {
    const ui = path.join(tmp, 'ui');
    const ecrire = (rel, contenu) => {
      const f = path.join(ui, ...rel.split('/'));
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, contenu);
    };
    ecrire('index.html', '<div id="app"></div>');
    ecrire('package.json', JSON.stringify({ dependencies: { vue: '^3.4.38' }, devDependencies: { vite: '^5.4.2', '@vitejs/plugin-vue': '^5.1.2' } }));
    ecrire('vite.config.js', 'export default {};');
    ecrire('src/main.js', 'import App from "./App.vue";');
    ecrire('src/App.vue', '<template><p>a</p></template>');
    ecrire('node_modules/.package-lock.json', '{"packages":{}}');
    ecrire('node_modules/vue/package.json', '{"version":"3.4.38"}');
    ecrire('node_modules/vite/package.json', '{"version":"5.4.21"}');
    ecrire('node_modules/@vitejs/plugin-vue/package.json', '{"version":"5.1.2"}');
    ecrire('node_modules/vite/dist/x.js', 'a');
    ecrire('dist/assets/x.js', 'a');
    ecrire('.vite-cache/deps/y.js', 'a');
    const e0 = empreinteDeLInterface(ui, {});
    assert.match(e0, /^[0-9a-f]{64}$/);
    assert.equal(empreinteDeLInterface(ui, {}), e0, 'deux fois la même');
    const pareil = (nom) => assert.equal(empreinteDeLInterface(ui, {}), e0, nom);
    const different = (nom, env = {}, exclus = []) => assert.notEqual(empreinteDeLInterface(ui, env, exclus), e0, nom);
    ecrire('node_modules/vite/dist/x.js', 'b');
    ecrire('dist/assets/x.js', 'b');
    ecrire('.vite-cache/deps/y.js', 'b');
    ecrire('vite.config.js.timestamp-1767000000000-4a3b2c1d.mjs', 'passager');
    pareil('modules, construction, cache et fichier passager de Vite');
    assert.equal(empreinteDeLInterface(ui, { CM_PORT_INTERFACE: '5791', PATH: 'x' }), e0, 'les autres variables');
    const essai = (rel, contenu, avant) => {
      ecrire(rel, contenu);
      different(rel);
      if (avant === null) fs.rmSync(path.join(ui, ...rel.split('/')));
      else ecrire(rel, avant);
      pareil(`${rel} remis`);
    };
    essai('src/App.vue', '<template><p>b</p></template>', '<template><p>a</p></template>');
    essai('src/nouveau.js', 'export {};', null);
    essai('index.html', '<div id="app"></div> ', '<div id="app"></div>');
    essai('vite.config.js', 'export default { base: "/" };', 'export default {};');
    essai('public/favicon.ico', 'x', null);
    essai('.env.production', 'VITE_API_URL=http://ailleurs/api', null);
    essai('node_modules/.package-lock.json', '{"packages":{"x":{}}}', '{"packages":{}}');
    essai('node_modules/vue/package.json', '{"version":"3.5.0"}', '{"version":"3.4.38"}');
    essai('node_modules/@vitejs/plugin-vue/package.json', '{"version":"5.2.0"}', '{"version":"5.1.2"}');
    different('VITE_API_URL', { VITE_API_URL: 'http://localhost:4790/api' });
    different('NODE_ENV', { NODE_ENV: 'development' });
    ecrire('sortie/assets/z.js', 'a');
    different('un dossier inconnu compte');
    assert.equal(empreinteDeLInterface(ui, {}, ['sortie']), e0, 'sauf le dossier construit lui-même');
    assert.equal(empreinteDeLInterface(ui, {}, [path.join(ui, 'sortie')]), e0);
  } finally {
    effacer(tmp);
  }
});

/** Un faux Vite, qui fait comme le vrai : build() pose NODE_ENV=production s'il est absent ou vide (resolveConfig). */
function fauxVite({ dossier, env, construction = 'ok', ecoute = 'ok' }) {
  const journal = [];
  const etat = () => (Object.prototype.hasOwnProperty.call(env, 'NODE_ENV') ? `NODE_ENV=${JSON.stringify(env.NODE_ENV)}` : 'sans NODE_ENV');
  return {
    journal,
    build: async (options) => {
      journal.push({ geste: 'build', options });
      if (!env.NODE_ENV) env.NODE_ENV = 'production';
      if (construction !== 'ok') throw new Error(construction);
      fs.mkdirSync(path.join(dossier, 'assets'), { recursive: true });
      fs.writeFileSync(path.join(dossier, 'index.html'), '<div id="app"></div>');
      fs.writeFileSync(path.join(dossier, 'assets', 'index-abc.js'), 'console.log(1)');
    },
    preview: async (options) => {
      journal.push({ geste: 'preview', options });
      return { printUrls: () => journal.push({ geste: 'adresses' }) };
    },
    createServer: async (options) => {
      journal.push({ geste: 'createServer', options, env: etat() });
      return {
        listen: async () => {
          journal.push({ geste: 'listen' });
          if (ecoute !== 'ok') throw new Error(ecoute);
        },
        printUrls: () => journal.push({ geste: 'adresses' })
      };
    }
  };
}
const gestesDeVite = (vite) => vite.journal.map((x) => x.geste);

test('V3-8 principal : le vrai câblage, avec un faux Vite ; NODE_ENV remis après la construction ; codes de sortie', async () => {
  const tmp = temporaire('v3-8');
  try {
    const ui = path.join(tmp, 'ui');
    fs.mkdirSync(ui);
    fs.writeFileSync(path.join(ui, 'index.html'), '<div id="app"></div>');
    const dossier = path.join(tmp, 'interface-construite');
    const config = { build: { outDir: dossier, emptyOutDir: true }, preview: { port: 5173, strictPort: true } };
    const essai = async ({ env, construction, ecoute, portEstLibre = async () => true, chargerVite } = {}) => {
      const vite = fauxVite({ dossier, env, construction, ecoute });
      const erreurs = [];
      const code = await principal({ chargerVite: chargerVite ?? (async () => vite), chargerConfig: async () => config, ecrireErreur: (t) => erreurs.push(t), ecrire: () => {}, ui, env, portEstLibre });
      return { code, vite, erreurs };
    };
    const memeDossier = (a, b) => assert.equal(path.resolve(a).toLowerCase(), path.resolve(b).toLowerCase());
    const aNodeEnv = (env) => Object.prototype.hasOwnProperty.call(env, 'NODE_ENV');
    // la construction ratée : le développement, avec NODE_ENV comme avant (absent, ou vide)
    let env = { VITE_TEMOIN_V3_8: 'x' };
    let r = await essai({ env, construction: 'Rollup a échoué' });
    assert.equal(r.code, 0);
    assert.deepEqual(gestesDeVite(r.vite), ['build', 'createServer', 'listen', 'adresses']);
    assert.equal(r.vite.journal[1].env, 'sans NODE_ENV', 'le développement ne tourne pas en mode production');
    assert.deepEqual(Object.keys(r.vite.journal[1].options), ['root'], 'le développement relit vite.config.js, comme npm run dev');
    memeDossier(r.vite.journal[1].options.root, UI);
    assert.ok(r.erreurs.includes("La construction de l'interface a échoué : Rollup a échoué"), r.erreurs.join('\n'));
    assert.equal(aNodeEnv(env), false);
    env = { NODE_ENV: '' };
    r = await essai({ env, construction: 'Rollup a échoué' });
    assert.equal(r.vite.journal[1].env, 'NODE_ENV=""', 'vide reste vide');
    // le développement qui ne démarre pas : code 1, et le message
    env = {};
    r = await essai({ env, construction: 'Rollup a échoué', ecoute: 'EADDRINUSE' });
    assert.equal(r.code, 1);
    assert.deepEqual(gestesDeVite(r.vite), ['build', 'createServer', 'listen']);
    assert.ok(r.erreurs.includes("L'interface n'a pas pu démarrer : EADDRINUSE"), r.erreurs.join('\n'));
    // Vite introuvable : code 1, et le message
    r = await essai({ env, chargerVite: async () => { throw new Error("Cannot find package 'vite'"); } });
    assert.equal(r.code, 1);
    assert.ok(r.erreurs.includes("L'interface n'a pas pu démarrer : Cannot find package 'vite'"), r.erreurs.join('\n'));
    // le port déjà pris : code 1, rien de Vite
    r = await essai({ env, portEstLibre: async () => false });
    assert.equal(r.code, 1);
    assert.deepEqual(gestesDeVite(r.vite), []);
    assert.equal(fs.existsSync(dossier), false, 'rien de construit');
    // la construction réussie : servie avec la configuration donnée, sans relire vite.config.js ; marquée avec
    // l'empreinte de CET environnement, prise avant et après (NODE_ENV remis : sinon elle changerait à chaque fois)
    env = { VITE_TEMOIN_V3_8: 'x' };
    r = await essai({ env });
    assert.equal(r.code, 0, r.erreurs.join('\n'));
    assert.deepEqual(gestesDeVite(r.vite), ['build', 'preview', 'adresses']);
    const [construction, service] = r.vite.journal;
    assert.equal(construction.options.configFile, false);
    assert.equal(construction.options.logLevel, 'error');
    assert.equal(construction.options.build.outDir, dossier);
    memeDossier(construction.options.root, UI);
    assert.equal(service.options.configFile, false);
    assert.equal(service.options.logLevel, undefined, "le service garde ses messages (l'adresse)");
    assert.equal(service.options.preview.port, 5173);
    memeDossier(service.options.root, UI);
    assert.equal(aNodeEnv(env), false, 'NODE_ENV remis comme avant');
    assert.deepEqual(r.erreurs, []);
    const marque = JSON.parse(lire(path.join(dossier, FICHIER_EMPREINTE)));
    assert.equal(marque.empreinte, empreinteDeLInterface(ui, { VITE_TEMOIN_V3_8: 'x' }, [dossier]), "l'empreinte de cet environnement");
    // relancé tel quel : resservi sans construire
    r = await essai({ env });
    assert.equal(r.code, 0);
    assert.deepEqual(gestesDeVite(r.vite), ['preview', 'adresses']);
  } finally {
    effacer(tmp);
  }
});
