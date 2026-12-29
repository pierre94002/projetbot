#!/usr/bin/env node
/**
 * lancer-interface.mjs — lot V3 de la vitesse (29/12/2026) : l'interface CONSTRUITE.
 * -----------------------------------------------------------------------
 * Lancé par demarrer-cotemaster.bat (ligne 8), depuis ui/ :
 *   1. construit l'interface (vite build) dans le dossier de vite.config.js (build.outDir : hors OneDrive, voir là-bas),
 *      sauf si rien n'a changé depuis la dernière construction (empreinteDeLInterface) : elle resservie telle quelle ;
 *   2. la sert sur http://localhost:5173 (vite preview) : la même adresse qu'avant, la seule que le serveur accepte
 *      (CORS_ORIGIN, server/src/config/env.js) ; Pierre recharge la page, rien d'autre ne change pour lui.
 * Si la construction échoue, ou si le dossier à vider n'est pas le sien (verifierDossier), l'interface de développement
 * démarre quand même, exactement comme avant ce lot (Vite relit alors vite.config.js lui-même, comme `npm run dev`), avec
 * un message qui le dit. Si le port 5173 est déjà pris, ou si le service ne démarre pas, le message le dit et rien ne
 * démarre (code de sortie 1).
 * Pour la construction et le service, la configuration est importée telle quelle et passée à Vite sans qu'il relise le
 * fichier (comme scripts/verifier-interface.mjs) : pas de vite.config.js.timestamp-….mjs écrit dans le dossier de l'appli.
 * Ctrl+C ou la fenêtre fermée arrêtent tout : rien d'autre ne démarre derrière.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Les seuls noms permis pour le dossier construit : il est VIDÉ à chaque construction (emptyOutDir). */
export const NOMS_PERMIS = Object.freeze(['interface-construite', 'dist']);

/** La marque d'une construction réussie, dans le dossier construit : l'empreinte de ce qui l'a faite, et ses fichiers. */
export const FICHIER_EMPREINTE = '.empreinte-cotemaster.json';

/** Une interface construite tient en une centaine de fichiers : au-delà de ce nombre, le dossier n'est pas le sien. */
export const LIMITE_ENTREES = 5000;

/** Ce qui ne doit JAMAIS se trouver dans un dossier qu'on vide : une base SQLite et ses annexes. */
const FICHIER_DE_BASE = /\.(db|sqlite|sqlite3)$|-(wal|shm|journal)$/i;

/** Ce qui, au premier niveau de ui/, ne fait pas l'interface construite. */
const HORS_EMPREINTE = new Set(['node_modules', 'dist', 'interface-construite', '.vite-cache', '.git']);

const secondes = (ms) => (ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const message = (erreur) => erreur?.message ?? String(erreur);

/** L'enfant est-il le parent lui-même ou dedans ? (insensible à la casse sous Windows, comme path.relative) */
function dedans(parent, enfant) {
  const r = path.relative(parent, enfant);
  return r === '' || (r !== '..' && !r.startsWith(`..${path.sep}`) && !path.isAbsolute(r));
}

function cheminReel(p) {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return null;
  }
}

/**
 * Ce qu'une construction met au premier niveau du dossier construit : la marque, index.html, assets, les fichiers de
 * ui/public, et ce que la marque de la construction d'avant a noté (un fichier retiré depuis de ui/public y reste).
 * Comparé sans la casse, comme Windows.
 */
function nomsDUneConstruction(dossier, ui) {
  const noms = [FICHIER_EMPREINTE, 'index.html', 'assets'];
  try {
    noms.push(...fs.readdirSync(path.join(ui, 'public')));
  } catch {
    // pas de ui/public : rien de plus
  }
  try {
    const marque = JSON.parse(fs.readFileSync(path.join(dossier, FICHIER_EMPREINTE), 'utf8'));
    noms.push(...Object.keys(marque?.fichiers ?? {}).map((rel) => rel.split('/')[0]));
  } catch {
    // pas de marque lisible : rien de plus
  }
  return new Set(noms.map((n) => n.toLowerCase()));
}

/**
 * Le dossier qu'une construction va vider est-il bien le sien ? Rend null si oui, sinon la raison, en mots simples.
 * Le dossier de Pierre (%USERPROFILE%\CoteMaster\interface-construite) est À CÔTÉ de la vraie base
 * (%USERPROFILE%\CoteMaster\match-stats.db) : un chemin faux la viderait. D'où les gardes : le nom ; jamais le dossier
 * de l'interface ni un de ses parents (même par un lien) ; jamais un lien, ni un chemin qui passe par un lien ; au
 * premier niveau, rien d'autre que ce qu'une construction y met (nomsDUneConstruction) ; dedans, aucun lien, aucune
 * base (ni -wal, -shm, -journal) et pas plus de LIMITE_ENTREES entrées.
 */
export function verifierDossier(dossier, ui = UI, { limite = LIMITE_ENTREES } = {}) {
  if (typeof dossier !== 'string' || dossier.trim() === '') return 'vite.config.js ne donne aucun dossier de construction';
  const d = path.resolve(ui, dossier);
  if (!NOMS_PERMIS.includes(path.basename(d))) {
    return `le dossier de construction ${d} ne s'appelle ni « ${NOMS_PERMIS.join(' » ni « ')} »`;
  }
  if (dedans(d, path.resolve(ui))) return `le dossier de construction ${d} contient l'interface elle-même`;
  let etat;
  try {
    etat = fs.lstatSync(d);
  } catch (erreur) {
    if (erreur?.code === 'ENOENT') return null;
    return `le dossier de construction ${d} est illisible (${erreur?.code ?? message(erreur)})`;
  }
  if (etat.isSymbolicLink()) return `le dossier de construction ${d} est un lien vers un autre dossier`;
  if (!etat.isDirectory()) return `le dossier de construction ${d} n'est pas un dossier`;
  const dReel = cheminReel(d);
  const uiReel = cheminReel(ui);
  if (dReel && uiReel && dedans(dReel, uiReel)) return `le dossier de construction ${d} contient l'interface elle-même`;
  if (!dReel || dReel.toLowerCase() !== d.toLowerCase()) return `le dossier de construction ${d} passe par un lien (son vrai chemin : ${dReel ?? 'illisible'})`;
  const permis = nomsDUneConstruction(d, ui);
  const pile = [d];
  let vues = 0;
  try {
    while (pile.length) {
      const ici = pile.pop();
      for (const e of fs.readdirSync(ici, { withFileTypes: true })) {
        vues += 1;
        if (vues > limite) return `le dossier de construction ${d} contient plus de ${limite.toLocaleString('fr-FR')} entrées`;
        const p = path.join(ici, e.name);
        if (FICHIER_DE_BASE.test(e.name)) return `le dossier de construction ${d} contient ${path.relative(d, p)}, qui ressemble à une base de données`;
        if (e.isSymbolicLink()) return `le dossier de construction ${d} contient un lien (${path.relative(d, p)})`;
        if (ici === d && !permis.has(e.name.toLowerCase())) return `le dossier de construction ${d} contient ${e.name}, qu'une construction n'y met pas : ce n'est pas une interface construite par CôteMaster`;
        if (e.isDirectory()) pile.push(p);
      }
    }
  } catch (erreur) {
    return `le dossier de construction ${d} est illisible (${erreur?.code ?? message(erreur)})`;
  }
  return null;
}

/**
 * L'empreinte de tout ce qui fait l'interface construite : les fichiers de ui/ (sauf les modules, les constructions,
 * le cache et les fichiers passagers de Vite), les modules installés (node_modules/.package-lock.json et la version
 * de chaque module de package.json) et les variables que Vite lit (VITE_…, NODE_ENV). Dans le doute, un fichier de
 * plus compte : une construction de trop coûte quelques secondes, une de moins servirait une interface d'avant.
 */
export function empreinteDeLInterface(ui = UI, env = process.env, exclus = []) {
  const h = crypto.createHash('sha256');
  const ajouter = (etiquette, contenu) => {
    h.update(`${etiquette}\0`);
    h.update(contenu);
    h.update('\0');
  };
  const aExclure = exclus.filter((x) => typeof x === 'string' && x.trim()).map((x) => path.resolve(ui, x));
  const parcourir = (dossier, rel) => {
    const entrees = fs.readdirSync(dossier, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entrees) {
      if (!rel && HORS_EMPREINTE.has(e.name)) continue;
      if (/\.timestamp-\d+-[0-9a-f]+\.mjs$/.test(e.name)) continue;
      const p = path.join(dossier, e.name);
      if (aExclure.some((x) => path.relative(x, p) === '')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) parcourir(p, r);
      else if (e.isFile()) ajouter(`fichier ${r}`, fs.readFileSync(p));
      else ajouter(`autre ${r}`, '');
    }
  };
  parcourir(path.resolve(ui), '');
  const modules = path.join(ui, 'node_modules');
  const verrou = path.join(modules, '.package-lock.json');
  ajouter('modules installés', fs.existsSync(verrou) ? fs.readFileSync(verrou) : 'absent');
  let paquet = {};
  try {
    paquet = JSON.parse(fs.readFileSync(path.join(ui, 'package.json'), 'utf8'));
  } catch {
    // déjà compté tel quel dans les fichiers
  }
  for (const nom of Object.keys({ ...paquet.dependencies, ...paquet.devDependencies }).sort()) {
    let version = 'absent';
    try {
      version = String(JSON.parse(fs.readFileSync(path.join(modules, ...nom.split('/'), 'package.json'), 'utf8')).version);
    } catch {
      // module absent
    }
    ajouter(`module ${nom}`, version);
  }
  for (const k of Object.keys(env).filter((x) => /^VITE_/.test(x) || x === 'NODE_ENV').sort()) ajouter(`variable ${k}`, String(env[k]));
  return h.digest('hex');
}

function listerConstruits(dossier) {
  const fichiers = {};
  const parcourir = (ici, rel) => {
    for (const e of fs.readdirSync(ici, { withFileTypes: true })) {
      if (!rel && e.name === FICHIER_EMPREINTE) continue;
      const p = path.join(ici, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) parcourir(p, r);
      else if (e.isFile()) fichiers[r] = fs.statSync(p).size;
    }
  };
  parcourir(dossier, '');
  return fichiers;
}

/** La construction d'avant vaut-elle encore ? Rend sa marque si elle a la même empreinte et tous ses fichiers, sinon null. */
export function dejaConstruite(dossier, empreinte) {
  try {
    const marque = JSON.parse(fs.readFileSync(path.join(dossier, FICHIER_EMPREINTE), 'utf8'));
    if (marque?.version !== 1 || typeof empreinte !== 'string' || marque.empreinte !== empreinte) return null;
    if (typeof marque.fichiers?.['index.html'] !== 'number') return null;
    for (const [rel, taille] of Object.entries(marque.fichiers)) {
      if (fs.statSync(path.join(dossier, ...rel.split('/'))).size !== taille) return null;
    }
    return marque;
  } catch {
    return null;
  }
}

function marquer(dossier, empreinte, quand) {
  const marque = { version: 1, empreinte, construiteLe: quand, fichiers: listerConstruits(dossier) };
  fs.writeFileSync(path.join(dossier, FICHIER_EMPREINTE), `${JSON.stringify(marque, null, 2)}\n`);
}

function quandEnMots(iso) {
  const d = new Date(iso);
  if (typeof iso !== 'string' || Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((x) => [x.type, x.value])
  );
  return ` le ${p.day}/${p.month} à ${p.hour} h ${p.minute}`;
}

/**
 * Le port est-il libre, à l'adresse où Vite écoutera (localhost) ? Essayé avant tout : une ancienne fenêtre de CôteMaster
 * encore ouverte ne voit ainsi ni son dossier vidé par une construction, ni une construction pour rien. Seul « déjà
 * utilisé » (EADDRINUSE) compte : une autre erreur (port réservé par Windows…) est laissée à Vite, qui la dira telle quelle.
 */
export function portLibre(port, hote = 'localhost') {
  return new Promise((ok) => {
    const essai = net.createServer();
    essai.once('error', (erreur) => ok(erreur?.code !== 'EADDRINUSE'));
    essai.listen(port, hote, () => essai.close(() => ok(true)));
  });
}

/**
 * Le déroulé. Ses gestes sont donnés de l'extérieur (les essais les remplacent) : portLibre(), construire(), servir(),
 * developper(), chacun une promesse. Rend 'port-pris', 'construite', 'deja-construite' ou 'developpement' ; une erreur
 * de servir() ou de developper() remonte telle quelle (le développement n'y ferait pas mieux). L'empreinte est reprise
 * après la construction : la marque n'est posée que si l'interface n'a pas changé pendant.
 */
export async function lancer({
  config,
  construire,
  servir,
  developper,
  portEstLibre = async () => true,
  ui = UI,
  env = process.env,
  empreinte = () => empreinteDeLInterface(ui, env, [config?.build?.outDir]),
  ecrire = console.log,
  ecrireErreur = console.error,
  maintenant = Date.now
}) {
  const versLeDeveloppement = async (raison) => {
    ecrireErreur(raison);
    ecrireErreur("Je lance l'interface de développement à la place, comme avant (elle sera plus lente).");
    await developper();
    return 'developpement';
  };
  if (!(await portEstLibre())) {
    const port = config?.preview?.port ?? 5173;
    ecrireErreur(`Le port ${port} est déjà pris : une ancienne fenêtre de CôteMaster est sans doute restée ouverte. Ferme-la, puis relance demarrer-cotemaster.bat.`);
    return 'port-pris';
  }
  const refus = verifierDossier(config?.build?.outDir, ui);
  if (refus) return versLeDeveloppement(`Je ne construis pas l'interface : ${refus}.`);
  const dossier = path.resolve(ui, config.build.outDir);
  let marque = null;
  try {
    marque = empreinte();
  } catch (erreur) {
    ecrireErreur(`Je n'ai pas pu relire l'interface (${message(erreur)}) : je la reconstruis.`);
  }
  const avant = marque ? dejaConstruite(dossier, marque) : null;
  if (avant) {
    ecrire(`Interface déjà construite${quandEnMots(avant.construiteLe)} : rien n'a changé depuis, je la sers telle quelle (${dossier}).`);
    await servir();
    return 'deja-construite';
  }
  ecrire("Construction de l'interface…");
  const debut = maintenant();
  try {
    await construire();
  } catch (erreur) {
    return versLeDeveloppement(`La construction de l'interface a échoué : ${message(erreur)}`);
  }
  const fin = maintenant();
  // l'empreinte reprise après la construction : si l'interface a changé pendant, la marque mentirait
  let apres = null;
  if (marque) {
    try {
      apres = empreinte();
      if (apres !== marque) ecrireErreur("(L'interface a changé pendant la construction : je sers celle-ci, et je la reconstruirai au prochain lancement.)");
    } catch (erreur) {
      ecrireErreur(`(Je n'ai pas pu relire l'interface après la construction : ${message(erreur)} ; au prochain lancement, je la reconstruirai.)`);
    }
  }
  try {
    if (marque && apres === marque) marquer(dossier, marque, new Date(fin).toISOString());
    else fs.rmSync(path.join(dossier, FICHIER_EMPREINTE), { force: true });
  } catch (erreur) {
    ecrireErreur(`(La marque de cette construction ne s'est pas écrite : ${message(erreur)} ; au prochain lancement, je reconstruirai.)`);
  }
  ecrire(`Interface construite en ${secondes(fin - debut)} s (${dossier}).`);
  await servir();
  return 'construite';
}

/**
 * Le vrai câblage, avec Vite (de faux gestes dans les essais) : construire et servir avec la configuration de
 * vite.config.js, passée sans que Vite relise le fichier ; le repli démarre le développement comme `npm run dev`.
 * build() pose NODE_ENV=production dans ce processus et ne le retire pas : il est remis comme avant, sitôt la
 * construction finie ou ratée. Sinon l'empreinte reprise après la construction changerait à chaque fois (NODE_ENV en
 * fait partie) et le repli tournerait en mode production.
 */
export async function demarrer({ vite, config, env = process.env, ...gestes }) {
  const avait = Object.prototype.hasOwnProperty.call(env, 'NODE_ENV');
  const valeur = env.NODE_ENV;
  const commun = { ...config, root: UI, configFile: false };
  return lancer({
    config,
    env,
    portEstLibre: () => portLibre(config.preview?.port ?? 5173),
    construire: async () => {
      try {
        await vite.build({ ...commun, logLevel: 'error' });
      } finally {
        if (avait) env.NODE_ENV = valeur;
        else delete env.NODE_ENV;
      }
    },
    servir: async () => {
      const service = await vite.preview(commun);
      service.printUrls();
    },
    developper: async () => {
      const dev = await vite.createServer({ root: UI });
      await dev.listen();
      dev.printUrls();
    },
    ...gestes
  });
}

/** Le lancement complet, tel que demarrer-cotemaster.bat le fait ; rend le code de sortie (1 : rien n'a démarré). */
export async function principal({
  chargerVite = () => import('vite'),
  chargerConfig = async () => (await import(pathToFileURL(path.join(UI, 'vite.config.js')).href)).default,
  ecrireErreur = console.error,
  ...reste
} = {}) {
  try {
    const issue = await demarrer({ vite: await chargerVite(), config: await chargerConfig(), ecrireErreur, ...reste });
    return issue === 'port-pris' ? 1 : 0;
  } catch (erreur) {
    ecrireErreur(`L'interface n'a pas pu démarrer : ${message(erreur)}`);
    ecrireErreur('Si le port 5173 est déjà pris, une ancienne fenêtre de CôteMaster est sans doute restée ouverte : ferme-la, puis relance demarrer-cotemaster.bat.');
    return 1;
  }
}

// Lancé par « node scripts\lancer-interface.mjs » (et non importé par un essai) : chemins réels comparés, sans la casse.
const lanceDirectement = (() => {
  if (!process.argv[1]) return false;
  const tape = cheminReel(path.resolve(process.argv[1]));
  const ici = cheminReel(fileURLToPath(import.meta.url));
  return Boolean(tape && ici) && tape.toLowerCase() === ici.toLowerCase();
})();

if (lanceDirectement) process.exitCode = await principal();
