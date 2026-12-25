/**
 * joueurs365Chemins.test.mjs — lot E2b-2 (consigne e2b/consignes/C-2-E2b-2.md, T64 ; R60) : l'outil du niveau 2,
 * scripts/sources365/retirer-joueurs-365.mjs, refuse au code 2 dans l'ordre, avant toute écriture : les chemins, la
 * constante vraie pour de vrai, la vraie base à blanc, un port ouvert, la copie absente.
 *   node --test test/joueurs365Chemins.test.mjs        (depuis server/)
 *
 * Sans base, sans réseau (C-2 § 6.4) : MATCH_STATS_DB vers un chemin absent sous essais-tmp/e2b1 AVANT d'importer l'outil
 * (qui importe matchStatsDb.js), toujours absent à la fin ; disque, ports, ouvertures et constantes injectés : une
 * ouverture injectée note son appel ; l'écriture injectée lève si on l'appelle.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.join(ICI, '..');
const ESSAIS = path.join(SERVEUR, '..', '..', 'essais-tmp', 'e2b1');
const ABSENT = path.join(ESSAIS, 'absent-e2b2-chemins');
assert.equal(fs.existsSync(ABSENT), false, `${ABSENT} existe déjà`);
process.env.MATCH_STATS_DB = path.join(ABSENT, 'match-stats.db');
const OUTIL = await import(pathToFileURL(path.join(SERVEUR, 'scripts', 'sources365', 'retirer-joueurs-365.mjs')).href);
const M = await import(pathToFileURL(path.join(SERVEUR, 'src', 'data', 'db', 'matchStatsDb.js')).href);
after(() => assert.equal(fs.existsSync(ABSENT), false, 'rien créé au chemin de MATCH_STATS_DB'));

// Des chemins de texte seulement : rien n'est créé (l'existence est injectée).
const BAC = path.join(ESSAIS, 'bac-faux-e2b2');
const CM = path.join(ESSAIS, 'cotemaster-faux-e2b2');
const VRAIE = path.join(CM, 'match-stats.db');
const BASE_DU_BAC = path.join(BAC, 'pistes', 'p', 'match-stats.db');
const EXPORT = path.join(CM, 'exports', 'joueurs365-retrait.json');
const COPIE = path.join(CM, 'copie-du-trio');

/** Le monde injecté : chaque appel noté ; l'écriture (export, base en écriture) lève. */
function monde({ enService = false, rattrapage = false, ports = 'ferme', existe = true, tables = [] } = {}) {
  const appels = { lecture: [], ecriture: [], sondes: 0, exports: 0 };
  const lectureFausse = () => ({
    prepare(sql) {
      if (M.SQL_JOUEURS_365?.tables !== undefined && sql === M.SQL_JOUEURS_365.tables) return { all: () => tables.map((name) => ({ name })), get: () => null };
      throw new Error(`base fausse : requête « ${sql} »`);
    },
    exec(sql) {
      throw new Error(`base fausse : exec « ${sql} »`);
    },
    close() {}
  });
  return {
    appels,
    options: {
      script: path.join(SERVEUR, 'scripts', 'sources365', 'retirer-joueurs-365.mjs'),
      enService,
      rattrapageEnService: rattrapage,
      vraieBase: VRAIE,
      racineBac: BAC,
      racineCoteMaster: CM,
      sonder: async () => {
        appels.sondes++;
        return ports;
      },
      existe: () => existe,
      taille: () => null,
      memeFichier: (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase(),
      sha1Fichier: () => ({ sha1: 'a'.repeat(40), octets: 1 }),
      horloge: () => 0,
      ouvrirLecture: async (chemin) => {
        appels.lecture.push(chemin);
        return lectureFausse();
      },
      ouvrirEcriture: async (chemin) => {
        appels.ecriture.push(chemin);
        throw new Error('essai : aucune ouverture en écriture');
      },
      ecrireExport: () => {
        appels.exports++;
        throw new Error('essai : aucun export écrit');
      },
      journal: () => {}
    }
  };
}

async function lancer(argv, reglages = {}) {
  const w = monde(reglages);
  const r = await OUTIL.executerRetraitJoueurs365({ argv, ...w.options });
  return { r, w };
}

/** Un refus : code 2, le motif exact, rien d'ouvert en écriture, rien d'écrit ; la raison dite. */
function refus({ r, w }, motif, raison) {
  assert.equal(r?.code, 2, JSON.stringify(r));
  assert.equal(r.refus, motif, JSON.stringify(r.lignes));
  assert.deepEqual(w.appels.ecriture, []);
  assert.equal(w.appels.exports, 0);
  if (raison) assert.ok(r.lignes.some((l) => raison.test(l)), r.lignes.join('\n'));
}

test('T64. témoin : OneDrive dans un chemin → code 2, retrait-joueurs:chemin-refuse, rien ouvert ni sondé', async () => {
  for (const argv of [
    ['--base', 'C:/Users/PC/OneDrive/Bureau/match-stats.db'],
    ['--base', BASE_DU_BAC, '--export', 'C:/Users/PC/OneDrive/x.json', '--pour-de-vrai'],
    ['--base', VRAIE, '--copie', 'C:/Users/PC/OneDrive/copie', '--export', EXPORT, '--pour-de-vrai']
  ]) {
    const x = await lancer(argv);
    refus(x, 'retrait-joueurs:chemin-refuse', /OneDrive/);
    assert.deepEqual([x.w.appels.lecture, x.w.appels.sondes], [[], 0]);
  }
});

test('T64. témoin : base hors du bac → code 2, retrait-joueurs:chemin-refuse (raison de verifierBaseDuBac)', async () => {
  const x = await lancer(['--base', path.join(ESSAIS, 'hors-du-bac-e2b2.db')]);
  refus(x, 'retrait-joueurs:chemin-refuse', /n'est pas dans le bac à sable/);
  assert.deepEqual([x.w.appels.lecture, x.w.appels.sondes], [[], 0]);
});

test('T64. témoin : constante vraie POUR DE VRAI → code 2, retrait-joueurs:joueurs-branches (l’une ou l’autre)', async () => {
  for (const reglages of [{ enService: true }, { rattrapage: true }]) {
    const x = await lancer(['--base', BASE_DU_BAC, '--export', EXPORT, '--pour-de-vrai'], reglages);
    refus(x, 'retrait-joueurs:joueurs-branches', /JOUEURS_365_EN_SERVICE|RATTRAPAGE_JOUEURS_365_EN_SERVICE/);
    assert.deepEqual([x.w.appels.lecture, x.w.appels.sondes], [[], 0]);
  }
});

test('T64. témoin : un port ouvert (sonde injectée) → code 2, retrait-joueurs:serveur-ouvert, rien ouvert', async () => {
  const x = await lancer(['--base', BASE_DU_BAC], { ports: 'repond' });
  refus(x, 'retrait-joueurs:serveur-ouvert', /répond/);
  assert.ok(x.w.appels.sondes >= 1);
  assert.deepEqual(x.w.appels.lecture, []);
});

test('T64. témoin : la vraie base sans --pour-de-vrai → code 2, retrait-joueurs:vraie-base-a-blanc, rien ouvert ni sondé', async () => {
  const x = await lancer(['--base', VRAIE]);
  refus(x, 'retrait-joueurs:vraie-base-a-blanc', /jamais à blanc/);
  assert.deepEqual([x.w.appels.lecture, x.w.appels.sondes], [[], 0]);
});

test('T64. témoin : la vraie base pour de vrai sans --copie → code 2, retrait-joueurs:copie-absente, rien ouvert', async () => {
  const x = await lancer(['--base', VRAIE, '--export', EXPORT, '--pour-de-vrai']);
  refus(x, 'retrait-joueurs:copie-absente', /--copie/);
  assert.deepEqual(x.w.appels.lecture, []);
});

test('T64. jumeau : une cause levée, la suivante atteinte ; toutes levées : l’ouverture injectée est appelée, EN LECTURE', async () => {
  // À blanc, sur une base du bac : constante vraie = avertissement seulement, puis le port, puis la base absente, puis la lecture.
  const a = await lancer(['--base', BASE_DU_BAC], { enService: true, ports: 'repond' });
  refus(a, 'retrait-joueurs:serveur-ouvert');
  assert.ok(a.r.lignes.some((l) => /Attention/.test(l) && /JOUEURS_365_EN_SERVICE/.test(l)), a.r.lignes.join('\n'));
  const b = await lancer(['--base', BASE_DU_BAC], { enService: true, existe: false });
  refus(b, 'retrait-joueurs:base-absente');
  const c = await lancer(['--base', BASE_DU_BAC], { enService: true });
  assert.equal(c.r.code, 0, c.r.lignes.join('\n'));
  assert.equal(c.r.refus, null);
  assert.deepEqual(c.w.appels.lecture, [path.resolve(BASE_DU_BAC)], 'ouverte une fois, en lecture');
  assert.deepEqual(c.w.appels.ecriture, []);
  assert.ok(c.r.lignes.some((l) => /rien à faire/i.test(l)), c.r.lignes.join('\n'));
  // La vraie base : à blanc refusée ; pour de vrai, la constante (levée) puis le port, puis la copie.
  const d = await lancer(['--base', VRAIE, '--export', EXPORT, '--pour-de-vrai'], { enService: true });
  refus(d, 'retrait-joueurs:joueurs-branches');
  const e = await lancer(['--base', VRAIE, '--export', EXPORT, '--pour-de-vrai'], { ports: 'repond' });
  refus(e, 'retrait-joueurs:serveur-ouvert');
  const f = await lancer(['--base', VRAIE, '--copie', COPIE, '--export', EXPORT, '--pour-de-vrai'], { existe: true });
  assert.notEqual(f.r.refus, 'retrait-joueurs:copie-absente', f.r.lignes.join('\n'));
  assert.ok(f.w.appels.lecture.length >= 1, 'la copie passée, la base est lue (en lecture)');
  assert.deepEqual(f.w.appels.ecriture, []);
  assert.equal(fs.existsSync(ABSENT), false);
});

// ======================================= Lot E2b-2b (consigne e2b/consignes/C-2-amendement-A.md, 22/12/2026) : part C
// Rouges au départ (outil 6d188dc2…) par une ASSERTION : les témoins de R2b-7, R2b-9 (C) et R2b-10. Verts par nature
// (dits, rougis par leurs mutants « if (false) » au temps (c)) : les gardes d'I4 et le jumeau de R2b-10.
const OUTIL_FICHIER = path.join(SERVEUR, 'scripts', 'sources365', 'retirer-joueurs-365.mjs');
const MODULE_J_2B = path.join(SERVEUR, 'src', 'data', 'sources365', 'joueurs365.js');
const COPIE_BASE_2B = path.join(COPIE, path.basename(VRAIE));
const VRAI_DE_VRAI_2B = ['--base', VRAIE, '--copie', COPIE, '--export', EXPORT, '--pour-de-vrai'];
const memeChemin2b = (a, b) => path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();

/** Le monde de `monde()`, puis des options remplacées (disque, ouvertures, sondes, export) ; chaque appel reste noté. */
async function lancer2b(argv, reglages = {}, remplacer = () => ({})) {
  const w = monde(reglages);
  Object.assign(w.options, remplacer(w));
  const r = await OUTIL.executerRetraitJoueurs365({ argv, ...w.options });
  return { r, w };
}

/** Une base en lecture qui répond au plan (niveau 2) et à l'export : `tables` présentes, aucune rangée marquée, aucun membre ni extrait. */
function lecture2b(tables = ['extraits_joueurs365', 'feuilles_joueurs365']) {
  const S = M.SQL_JOUEURS_365;
  const SO = OUTIL.SQL_OUTIL_JOUEURS_365;
  return {
    prepare(sql) {
      if (sql === S.tables) return { all: () => tables.map((name) => ({ name })), get: () => null };
      if (sql === S.marquees) return { all: () => [] };
      if (sql === S.compterEcrits || sql === S.compterExtraits) return { get: () => ({ n: 0 }) };
      if (sql === SO.membres || sql === SO.extraits) return { all: () => [] };
      throw new Error(`base fausse : requête « ${sql} »`);
    },
    exec(sql) {
      throw new Error(`base fausse : exec « ${sql} »`);
    },
    close() {}
  };
}

/** I4, cas 6 : base du bac, --tables-e2b, pour de vrai ; `sondesFermees` sondes « ferme », puis « repond » ; l'export injecté écrit (noté). */
async function apresLExport2b({ sondesFermees = 4 } = {}) {
  const ecrits = [];
  const x = await lancer2b(['--base', BASE_DU_BAC, '--export', EXPORT, '--pour-de-vrai', '--tables-e2b'], {}, (w) => ({
    sonder: async () => {
      w.appels.sondes++;
      return w.appels.sondes <= sondesFermees ? 'ferme' : 'repond';
    },
    ouvrirLecture: async (chemin) => {
      w.appels.lecture.push(chemin);
      return lecture2b();
    },
    ecrireExport: (p, texte) => {
      w.appels.exports++;
      ecrits.push([p, texte]);
    },
    // Lot E2b-2c (amendement B, § 1 i) : la relecture de l'export (R2c-1 c) rend le texte écrit à ce chemin ; aucune assertion changée.
    lireExport: (p) => {
      const vu = ecrits.find(([q]) => q === p);
      if (!vu) throw new Error(`essai : aucun export écrit à ${p}`);
      return vu[1];
    }
  }));
  return { ...x, ecrits };
}
const ligneDeRefus2b = (r) => r.lignes.find((l) => l.startsWith('REFUS ')) ?? '';

test('T64. témoin (2b) : I4 — vraie base, --copie --export --pour-de-vrai : chaque garde du trio refuse au code 2 (l. 256, 241, 242, 237, 263), rien en écriture, rien exporté (vert par nature)', async () => {
  const cas = [
    ['l. 256, un sha1 autre par chemin', 'copie-differente', /le \.db de la copie n.a pas le même sha1/, () => ({ sha1Fichier: (p) => ({ sha1: (memeChemin2b(p, VRAIE) ? 'b' : 'c').repeat(40), octets: 1 }) })],
    ['l. 241, -wal de 100 et de 50 octets', 'copie-incomplete', /le -wal de la base fait 100 octets, celui de la copie fait 50 octets/, () => ({ taille: (p) => (memeChemin2b(p, `${VRAIE}-wal`) ? 100 : memeChemin2b(p, `${COPIE_BASE_2B}-wal`) ? 50 : null) })],
    ['l. 242, la copie seule à -wal', 'copie-differente', /la copie a un -wal non vide \(50 octets\)/, () => ({ taille: (p) => (memeChemin2b(p, `${COPIE_BASE_2B}-wal`) ? 50 : null) })],
    ['l. 237, memeFichier vrai', 'copie-est-la-base', /est la base elle-même/, () => ({ memeFichier: () => true })],
    ['l. 263, tables autres à la copie', 'copie-differente', /même contenu d.E2b que la base/, (w) => ({
      ouvrirLecture: async (chemin) => {
        w.appels.lecture.push(chemin);
        return lecture2b(memeChemin2b(chemin, VRAIE) ? [] : ['feuilles_joueurs365']);
      }
    })]
  ];
  for (const [ou, motif, raison, remplacer] of cas) {
    const x = await lancer2b(VRAI_DE_VRAI_2B, {}, remplacer);
    assert.equal(x.r.refus, `retrait-joueurs:${motif}`, `${ou} : ${x.r.lignes.join('\n')}`);
    refus(x, `retrait-joueurs:${motif}`, raison);
    assert.equal(x.w.appels.sondes, 4, ou);
    const lues = x.w.appels.lecture.map((c) => path.resolve(c).toLowerCase());
    assert.deepEqual(lues, ou.startsWith('l. 263') ? [path.resolve(VRAIE).toLowerCase(), path.resolve(COPIE_BASE_2B).toLowerCase()] : [], ou);
  }
});

test('T64. témoin (2b) : I4, cas 6 — base du bac, --tables-e2b, pour de vrai : la 2e sonde répond → serveur-ouvert au code 2 (l. 300), l’export écrit une fois, rien ouvert en écriture (vert par nature)', async () => {
  const x = await apresLExport2b();
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  assert.equal(x.r.refus, 'retrait-joueurs:serveur-ouvert', x.r.lignes.join('\n'));
  assert.match(ligneDeRefus2b(x.r), /juste avant l.écriture/);
  assert.deepEqual(x.w.appels.ecriture, []);
  assert.equal(x.w.appels.exports, 1);
  assert.deepEqual(x.ecrits.map(([p]) => path.resolve(p)), [path.resolve(EXPORT)]);
  assert.equal(x.w.appels.sondes, 8);
  assert.deepEqual(x.w.appels.lecture.map((c) => path.resolve(c)), [path.resolve(BASE_DU_BAC)], 'la base lue une fois, en lecture');
  const ex = JSON.parse(x.ecrits[0][1]);
  assert.deepEqual([ex.rangees, ex.horsPorte, ex.tables], [[], [], { membres: [], extraits: [] }]);
});

test('T64. témoin (2b) : I4, cas 7 — une option inconnue → code 2, retrait-joueurs:option-inconnue (l. 198), rien ouvert ni sondé (vert par nature)', async () => {
  const x = await lancer(['--base', BASE_DU_BAC, '--inconnue']);
  refus(x, 'retrait-joueurs:option-inconnue', /--inconnue/);
  assert.deepEqual([x.w.appels.lecture, x.w.appels.sondes], [[], 0]);
});

test('T64. témoin (2b) : R2b-9 (m8, cas 6 d’I4) — un refus après l’export nomme l’export, qui reste, et dit qu’aucun retrait n’est fait (l. 300, puis l. 306)', async () => {
  const x = await apresLExport2b();
  assert.equal(x.r.refus, 'retrait-joueurs:serveur-ouvert', x.r.lignes.join('\n'));
  const l = ligneDeRefus2b(x.r);
  assert.ok(l.includes(path.resolve(EXPORT)), `le refus ne nomme pas l’export : ${l}`);
  assert.match(l, /aucun retrait/);
  // l. 306 : les huit sondes fermées, l'ouverture en écriture lève (le monde de C) ; même phrase.
  const y = await apresLExport2b({ sondesFermees: 8 });
  assert.equal(y.r.code, 2, y.r.lignes.join('\n'));
  assert.equal(y.w.appels.ecriture.length, 1);
  const m = ligneDeRefus2b(y.r);
  assert.ok(m.includes(path.resolve(EXPORT)), `le refus ne nomme pas l’export : ${m}`);
  assert.match(m, /aucun retrait/);
});

test('T64. témoin (2b) : R2b-7 (question 2, « sha1 seul ») — l’outil importe sha1 de la remise : son texte sans createHash ni node:crypto', () => {
  const texte = fs.readFileSync(OUTIL_FICHIER, 'utf8');
  assert.equal(texte.includes('createHash'), false, 'createHash dans le texte de l’outil');
  assert.equal(texte.includes('node:crypto'), false, 'node:crypto dans le texte de l’outil');
  const m = /^import \{([^}]+)\} from '\.\.\/classements365-remise\.mjs';$/m.exec(texte);
  assert.ok(m, 'l’import de la remise');
  const noms = m[1].split(',').map((x) => x.trim()).filter(Boolean);
  assert.ok(noms.includes('sha1'), noms.join(', '));
});

test('T64. témoin (2b) : R2b-10 (m9) — juste après le chemin du script, le journal dit le module lu (joueurs365.js) et les constantes reçues', async () => {
  for (const [reglages, en, rattrapage] of [[{ enService: true }, 'true', 'false'], [{ rattrapage: true }, 'false', 'true']]) {
    const x = await lancer(['--base', BASE_DU_BAC], reglages);
    const i = x.r.lignes.findIndex((l) => l.startsWith('Constantes lues dans '));
    assert.ok(i > 0, x.r.lignes.join('\n'));
    assert.match(x.r.lignes[i - 1], /^Chemin du script : /);
    const m = /^Constantes lues dans (.+) : JOUEURS_365_EN_SERVICE = (true|false), RATTRAPAGE_JOUEURS_365_EN_SERVICE = (true|false)\.?$/.exec(x.r.lignes[i]);
    assert.ok(m, x.r.lignes[i]);
    assert.deepEqual([m[2], m[3]], [en, rattrapage]);
    assert.equal(path.basename(m[1]), 'joueurs365.js');
    assert.ok(memeChemin2b(m[1], MODULE_J_2B), m[1]);
  }
});

test('T64. jumeau (2b) : R2b-10 — deux constantes fausses : aucune ligne ne dit « = true » ; la ligne des constantes, une fois écrite (temps (c)), dit « = false » deux fois', async () => {
  const x = await lancer(['--base', BASE_DU_BAC]);
  assert.equal(x.r.code, 0, x.r.lignes.join('\n'));
  assert.equal(x.r.lignes.some((l) => /_EN_SERVICE = true/.test(l)), false, x.r.lignes.join('\n'));
  assert.equal(x.r.lignes.some((l) => /Attention/.test(l)), false);
  for (const l of x.r.lignes.filter((y) => y.startsWith('Constantes lues dans '))) assert.match(l, /JOUEURS_365_EN_SERVICE = false, RATTRAPAGE_JOUEURS_365_EN_SERVICE = false/);
});

// ======================================= Lot E2b-2c (consigne e2b/consignes/C-2-amendement-B.md, 24/12/2026) : part C
// Rouges au départ (outil c2395154…) par une ASSERTION, attendus : les témoins (2c) de R2c-1 (a, b, c) et celui de R2c-2.
// Verts par nature (dits, rougis par leurs mutants au temps (c)) : n° 2 (le sha1 du -wal, en premier), n° 3 a, b, c, d et
// f ; tous les jumeaux verts. § 1 : tout appel de l'outil est sous try/catch, la levée affirmée nulle : un rouge est
// toujours une ASSERTION. Les numéros de ligne des noms sont ceux de l'outil c2395154.
const WAL_VRAIE_2C = `${VRAIE}-wal`;
const WAL_COPIE_2C = `${COPIE_BASE_2B}-wal`;
const levee2c = (erreur) => (erreur === null ? null : String(erreur?.message ?? erreur));
/** Un lancement (une fonction qui rend { r, w, … }) sous try/catch : { …, erreur }. */
async function sousTry2c(lancement) {
  try {
    return { ...(await lancement()), erreur: null };
  } catch (erreur) {
    return { r: null, w: null, erreur };
  }
}
/** Le lancement de lancer2b, sous try/catch. */
const lancer2c = (argv, reglages = {}, remplacer = () => ({})) => sousTry2c(() => lancer2b(argv, reglages, remplacer));
/** La levée affirmée nulle ; rend le lancement. */
function sansLevee2c(x, quoi) {
  assert.equal(levee2c(x.erreur), null, `${quoi} : une levée de l’outil au lieu d’un résultat`);
  return x;
}
const erreurDeCode2c = (code, message) => Object.assign(new Error(message), { code });
/**
 * Le monde d'apresLExport2b (base du bac, --export --pour-de-vrai --tables-e2b ; l'export injecté noté ; la relecture rend
 * le texte écrit ; l'ouverture en écriture de monde() qui lève), sous try/catch, 8 sondes « ferme » par défaut, puis
 * « repond ». Remplaçables : `ecrire(p, texte)` (appelé après la note : il peut lever), `fichierLa()` (ce que dit
 * existe(EXPORT) ; par défaut : vrai dès qu'un export est noté), `relire(p, ecrits)`, `ouvrirEcriture(chemin)` (après la note).
 */
async function apresLExport2c({ sondesFermees = 8, ecrire = null, fichierLa = null, relire = null, ouvrirEcriture = null } = {}) {
  const ecrits = [];
  const relus = [];
  const x = await lancer2c(['--base', BASE_DU_BAC, '--export', EXPORT, '--pour-de-vrai', '--tables-e2b'], {}, (w) => ({
    sonder: async () => {
      w.appels.sondes++;
      return w.appels.sondes <= sondesFermees ? 'ferme' : 'repond';
    },
    existe: (p) => (memeChemin2b(p, EXPORT) ? (fichierLa ? fichierLa() : ecrits.length > 0) : true),
    ouvrirLecture: async (chemin) => {
      w.appels.lecture.push(chemin);
      return lecture2b();
    },
    ecrireExport: (p, texte) => {
      w.appels.exports++;
      ecrits.push([p, texte]);
      if (ecrire) ecrire(p, texte);
    },
    lireExport: (p) => {
      relus.push(p);
      if (relire) return relire(p, ecrits);
      const vu = ecrits.find(([q]) => q === p);
      if (!vu) throw new Error(`essai : aucun export écrit à ${p}`);
      return vu[1];
    },
    ...(ouvrirEcriture
      ? {
          ouvrirEcriture: async (chemin) => {
            w.appels.ecriture.push(chemin);
            return ouvrirEcriture(chemin);
          }
        }
      : {})
  }));
  return { ...x, ecrits, relus };
}
/** Un écrivain faux (n° 3 d) : chaque exec noté ; BEGIN IMMEDIATE lève ; rien d'autre ne lui est demandé. */
const ecrivainSansBegin2c = (vus) => ({
  exec(sql) {
    vus.push(sql);
    throw new Error(sql === 'BEGIN IMMEDIATE' ? 'essai : BEGIN IMMEDIATE refusé (2c)' : `essai : exec « ${sql} »`);
  },
  prepare(sql) {
    throw new Error(`essai : requête « ${sql} »`);
  },
  close() {}
});

// -------------------------------------------------------------------------------- n° 2 (m6) : le sha1 du -wal (en premier)
/** Vraie base : un -wal de 100 octets à la base et à la copie (rien ailleurs), même sha1 aux deux .db ; `walCopie` : le sha1 du -wal de la copie. */
const trioAuWal2c = (walCopie) => () => ({
  taille: (p) => (memeChemin2b(p, WAL_VRAIE_2C) || memeChemin2b(p, WAL_COPIE_2C) ? 100 : null),
  sha1Fichier: (p) => ({ sha1: memeChemin2b(p, WAL_VRAIE_2C) ? 'b'.repeat(40) : memeChemin2b(p, WAL_COPIE_2C) ? walCopie : 'a'.repeat(40), octets: 1 })
});
test('T64. témoin (2c) : n° 2 (m6) — vraie base, -wal de 100 octets aux deux, même sha1 aux deux .db, sha1 autre au -wal de la copie (l. 248, 261) → code 2, copie-differente, 4 sondes, rien lu, écrit ni exporté (vert par nature)', async () => {
  const x = sansLevee2c(await lancer2c(VRAI_DE_VRAI_2B, {}, trioAuWal2c('c'.repeat(40))), 'n° 2');
  refus(x, 'retrait-joueurs:copie-differente', /le -wal de la copie n.a pas le même sha1/);
  assert.equal(x.w.appels.sondes, 4);
  assert.deepEqual(x.w.appels.lecture, []);
});

test('T64. jumeau (2c) : n° 2 — le -wal de la copie au même sha1 : « Copie : identique à la base », puis la base lue, puis la copie', async () => {
  const x = sansLevee2c(await lancer2c(VRAI_DE_VRAI_2B, {}, trioAuWal2c('b'.repeat(40))), 'n° 2, jumeau');
  assert.equal(x.r.code, 0, x.r.lignes.join('\n'));
  assert.ok(x.r.lignes.some((l) => l.startsWith('Copie : identique à la base')), x.r.lignes.join('\n'));
  const lues = x.w.appels.lecture.map((c) => path.resolve(c).toLowerCase());
  assert.deepEqual(lues.slice(0, 2), [path.resolve(VRAIE).toLowerCase(), path.resolve(COPIE_BASE_2B).toLowerCase()]);
  assert.deepEqual(x.w.appels.ecriture, []);
  assert.equal(x.w.appels.exports, 0);
});

// ------------------------------------------------------- R2c-1 (n° 4, m8) : l'export qui échoue, ou relu autre que l'écrit
test('T64. témoin (2c) : R2c-1 a (n° 4, m8) — l’écriture de l’export note puis lève (ENOSPC), existe(export) vrai ensuite : code 2, export-impossible, la ligne nomme l’export, « un fichier reste à ce chemin », « Rien n’est écrit dans la base », 4 sondes, rien ouvert en écriture', async () => {
  const x = sansLevee2c(await apresLExport2c({ ecrire: () => { throw erreurDeCode2c('ENOSPC', 'ENOSPC: no space left on device, write'); } }), 'R2c-1 a');
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  assert.equal(x.r.refus, 'retrait-joueurs:export-impossible', x.r.lignes.join('\n'));
  const l = ligneDeRefus2b(x.r);
  assert.ok(l.includes(path.resolve(EXPORT)), `la ligne ne nomme pas l’export : ${l}`);
  assert.match(l, /un fichier reste à ce chemin/, l);
  assert.match(l, /Rien n.est écrit dans la base/, l);
  // Lot E2b-2d (amendement C, n° 2, m2 ; outil d165230f l. 309) : deux ajouts, rien d'ôté.
  assert.match(l, /ne pas s.en servir/, l);
  assert.match(l, /autre --export/, l);
  assert.equal(x.w.appels.sondes, 4);
  assert.deepEqual(x.w.appels.ecriture, []);
  assert.equal(x.w.appels.exports, 1);
});

test('T64. témoin (2c) : R2c-1 b — EEXIST sans fichier à ce chemin (un parent qui est un fichier, mkdirSync) : export-impossible sans « existe déjà », le message de l’erreur dit', async () => {
  const message = `EEXIST: file already exists, mkdir '${path.dirname(EXPORT)}'`;
  const x = sansLevee2c(await apresLExport2c({ ecrire: () => { throw erreurDeCode2c('EEXIST', message); }, fichierLa: () => false }), 'R2c-1 b');
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  assert.equal(x.r.refus, 'retrait-joueurs:export-impossible', x.r.lignes.join('\n'));
  const l = ligneDeRefus2b(x.r);
  assert.doesNotMatch(l, /existe déjà/, l);
  assert.ok(l.includes(message), `le message de l’erreur manque : ${l}`);
  assert.equal(x.w.appels.sondes, 4);
  assert.deepEqual(x.w.appels.ecriture, []);
});

test('T64. témoin (2c) : R2c-1 c — l’export écrit, relu par lireExport autre que l’écrit, puis une relecture qui lève : export-impossible, « relu autre que l’écrit », « relecture impossible », 4 sondes, rien ouvert en écriture', async () => {
  for (const [cas, relire, raison] of [
    ['relu autre', () => '{"autre":1}\n', /relu autre que l.écrit/],
    ['relecture qui lève', () => { throw erreurDeCode2c('EIO', 'EIO: i/o error, read'); }, /relecture impossible/]
  ]) {
    const x = sansLevee2c(await apresLExport2c({ relire }), cas);
    assert.equal(x.r.refus, 'retrait-joueurs:export-impossible', `${cas} : ${x.r.lignes.join('\n')}`);
    assert.equal(x.r.code, 2, cas);
    const l = ligneDeRefus2b(x.r);
    assert.match(l, raison, `${cas} : ${l}`);
    assert.equal(x.w.appels.sondes, 4, cas);
    assert.deepEqual(x.w.appels.ecriture, [], cas);
    assert.deepEqual(x.relus.map((p) => path.resolve(p)), [path.resolve(EXPORT)], cas);
  }
});

test('T64. jumeau (2c) : R2c-1 a — l’écriture lève sans rien laisser (existe faux) : export-impossible, la ligne finit par « Rien n’est écrit. », sans « un fichier reste » ni « dans la base »', async () => {
  const x = sansLevee2c(await apresLExport2c({ ecrire: () => { throw erreurDeCode2c('EACCES', 'EACCES: permission denied, open'); }, fichierLa: () => false }), 'R2c-1 a, jumeau');
  assert.equal(x.r.refus, 'retrait-joueurs:export-impossible', x.r.lignes.join('\n'));
  const l = ligneDeRefus2b(x.r);
  assert.match(l, /Rien n.est écrit\.$/, l);
  assert.doesNotMatch(l, /un fichier reste/, l);
  assert.doesNotMatch(l, /dans la base/, l);
  // Lot E2b-2d (amendement C, n° 2, m2) : deux ajouts, rien d'ôté.
  assert.doesNotMatch(l, /ne pas s.en servir/, l);
  assert.doesNotMatch(l, /autre --export/, l);
  assert.equal(x.w.appels.sondes, 4);
  assert.deepEqual(x.w.appels.ecriture, []);
});

test('T64. jumeau (2c) : R2c-1 b — EEXIST, un fichier à ce chemin : « existe déjà »', async () => {
  const x = sansLevee2c(await apresLExport2c({ ecrire: () => { throw erreurDeCode2c('EEXIST', `EEXIST: file already exists, open '${path.resolve(EXPORT)}'`); }, fichierLa: () => true }), 'R2c-1 b, jumeau');
  assert.equal(x.r.refus, 'retrait-joueurs:export-impossible', x.r.lignes.join('\n'));
  assert.match(ligneDeRefus2b(x.r), /existe déjà/);
  assert.equal(x.w.appels.sondes, 4);
  assert.deepEqual(x.w.appels.ecriture, []);
});

test('T64. jumeau (2c) : R2c-1 c — relu égal à l’écrit : 8 sondes, puis le refus de l’ouverture en écriture (l. 315)', async () => {
  const x = sansLevee2c(await apresLExport2c(), 'R2c-1 c, jumeau');
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  assert.equal(x.r.refus, 'retrait-joueurs:base-illisible', x.r.lignes.join('\n'));
  assert.match(ligneDeRefus2b(x.r), /ouverture en écriture/);
  assert.equal(x.w.appels.sondes, 8);
  assert.equal(x.w.appels.ecriture.length, 1);
  assert.equal(x.w.appels.exports, 1);
});

// ------------------------------------------------------------- R2c-2 (n° 5, m9) : « relancer avec un autre --export »
test('T64. témoin (2c) : R2c-2 (n° 5, m9) — après l’export, l. 309 (la 2e sonde répond), l. 315 (l’ouverture en écriture lève), l. 322 (BEGIN IMMEDIATE lève) : « un autre --export », « Rien n’est écrit dans la base »', async () => {
  const vus = [];
  for (const [ou, lancement, motif] of [
    ['l. 309', () => sousTry2c(() => apresLExport2b()), 'retrait-joueurs:serveur-ouvert'],
    ['l. 315', () => sousTry2c(() => apresLExport2b({ sondesFermees: 8 })), 'retrait-joueurs:base-illisible'],
    ['l. 322', () => apresLExport2c({ ouvrirEcriture: () => ecrivainSansBegin2c(vus) }), 'retrait-joueurs:base-illisible']
  ]) {
    const x = sansLevee2c(await lancement(), ou);
    assert.equal(x.r.code, 2, `${ou} : ${x.r.lignes.join('\n')}`);
    assert.equal(x.r.refus, motif, `${ou} : ${x.r.lignes.join('\n')}`);
    const l = ligneDeRefus2b(x.r);
    assert.match(l, /autre --export/, `${ou} : ${l}`);
    assert.match(l, /Rien n.est écrit dans la base/, `${ou} : ${l}`);
  }
});

test('T64. jumeau (2c) : R2c-2 — un port ouvert à la 1re sonde (avant l’export, comme T64 l. 124) : ni « autre --export » ni « dans la base », la ligne finit par « Rien n’est écrit. »', async () => {
  const x = sansLevee2c(await lancer2c(['--base', BASE_DU_BAC], { ports: 'repond' }), 'R2c-2, jumeau');
  refus(x, 'retrait-joueurs:serveur-ouvert');
  const l = ligneDeRefus2b(x.r);
  assert.doesNotMatch(l, /autre --export/, l);
  assert.doesNotMatch(l, /dans la base/, l);
  assert.match(l, /Rien n.est écrit\.$/, l);
});

// --------------------------------------------------------------------- n° 3 (m7) : les branches sans témoin (part C)
test('T64. témoin (2c) : n° 3 a (m7) — vraie base, --copie donnée, le .db de la copie absent (existe faux pour lui seul, l. 241) → code 2, copie-absente, « copier le trio », rien lu (vert par nature)', async () => {
  const x = sansLevee2c(await lancer2c(VRAI_DE_VRAI_2B, {}, () => ({ existe: (p) => !memeChemin2b(p, COPIE_BASE_2B) })), 'n° 3 a');
  refus(x, 'retrait-joueurs:copie-absente', /copier le trio/);
  assert.deepEqual(x.w.appels.lecture, []);
});

test('T64. témoin (2c) : n° 3 b (m7) — vraie base, sha1Fichier qui lève (l. 259) → code 2, base-illisible, « sha1 du .db », rien lu (vert par nature)', async () => {
  const x = sansLevee2c(await lancer2c(VRAI_DE_VRAI_2B, {}, () => ({ sha1Fichier: () => { throw new Error('essai : sha1 impossible (2c)'); } })), 'n° 3 b');
  refus(x, 'retrait-joueurs:base-illisible', /sha1 du \.db/);
  assert.deepEqual(x.w.appels.lecture, []);
});

/** Une ouverture en lecture qui rend lecture2b(tables), notée. */
const lectureAuxTables2c = (tables) => (w) => ({
  ouvrirLecture: async (chemin) => {
    w.appels.lecture.push(chemin);
    return lecture2b(tables);
  }
});
test('T64. témoin (2c) : n° 3 c (m7) — à blanc, une seule des deux tables d’E2b (l’une, puis l’autre, l. 278) → code 2, base-illisible, « une seule des deux tables » (vert par nature)', async () => {
  for (const tables of [['feuilles_joueurs365'], ['extraits_joueurs365']]) {
    const x = sansLevee2c(await lancer2c(['--base', BASE_DU_BAC], {}, lectureAuxTables2c(tables)), tables[0]);
    refus(x, 'retrait-joueurs:base-illisible', /une seule des deux tables/);
  }
});

test('T64. jumeau (2c) : n° 3 c — à blanc, les deux tables : code 0, « À blanc »', async () => {
  const x = sansLevee2c(await lancer2c(['--base', BASE_DU_BAC], {}, lectureAuxTables2c(['extraits_joueurs365', 'feuilles_joueurs365'])), 'n° 3 c, jumeau');
  assert.equal(x.r.code, 0, x.r.lignes.join('\n'));
  assert.ok(x.r.lignes.some((l) => l.startsWith('À blanc')), x.r.lignes.join('\n'));
  assert.deepEqual(x.w.appels.ecriture, []);
});

test('T64. témoin (2c) : n° 3 d (m7) — base du bac, --export --pour-de-vrai --tables-e2b, 8 sondes « ferme », l’export relu égal, un écrivain faux dont BEGIN IMMEDIATE lève (l. 322) → code 2, la ligne nomme l’export, « aucun retrait », une ouverture en écriture (vert par nature)', async () => {
  const vus = [];
  const x = sansLevee2c(await apresLExport2c({ ouvrirEcriture: () => ecrivainSansBegin2c(vus) }), 'n° 3 d');
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  const l = ligneDeRefus2b(x.r);
  assert.match(l, /BEGIN IMMEDIATE sur/, l);
  assert.ok(l.includes(path.resolve(EXPORT)), `la ligne ne nomme pas l’export : ${l}`);
  assert.match(l, /aucun retrait/, l);
  assert.equal(x.w.appels.ecriture.length, 1);
  assert.deepEqual(vus, ['BEGIN IMMEDIATE']);
  assert.equal(x.w.appels.sondes, 8);
  assert.equal(x.w.appels.exports, 1);
});

// n° 3 f : le contrôle final seul (l. 122-128), sur une base fausse qui répond à ses requêtes.
/** Aucune ligne écrite ni marque restante ; `membres`, `extraits` : les comptes des deux tables d'E2b (toutes deux là). */
function baseDuControle2c({ membres = 0, extraits = 0 } = {}) {
  const S = M.SQL_JOUEURS_365;
  const SO = OUTIL.SQL_OUTIL_JOUEURS_365;
  return {
    prepare(sql) {
      if (sql === SO.ecritesRestantes || sql === SO.marquesRestantes) return { all: () => [] };
      if (sql === S.tables) return { all: () => [{ name: 'extraits_joueurs365' }, { name: 'feuilles_joueurs365' }] };
      if (sql === SO.compterMembres) return { get: () => ({ n: membres }) };
      if (sql === 'SELECT COUNT(*) AS n FROM extraits_joueurs365') return { get: () => ({ n: extraits }) };
      throw new Error(`base fausse : requête « ${sql} »`);
    },
    exec(sql) {
      throw new Error(`base fausse : exec « ${sql} »`);
    }
  };
}
const PLAN_DU_CONTROLE_2C = Object.freeze({ horsPorte: [], rangees: [{ match_key: 'a' }, { match_key: 'b' }], lignesEcrites: 6 });
const BILAN_DU_CONTROLE_2C = Object.freeze({ retires: 2, retirees: 3, gardees: 2, absentes: 1, refus: [] });
/** controleFinalJoueurs365 sous try/catch, la levée affirmée nulle : ses fautes. */
function controle2c(quoi, base, bilan, options) {
  let fautes = null;
  let erreur = null;
  try {
    fautes = OUTIL.controleFinalJoueurs365(base, PLAN_DU_CONTROLE_2C, bilan, options);
  } catch (e) {
    erreur = e;
  }
  assert.equal(levee2c(erreur), null, `${quoi} : une levée du contrôle final`);
  return fautes;
}
test('T64. témoin (2c) : n° 3 f (m7) — controleFinalJoueurs365 seul, une faute à la fois (rangées, lignes, refus ; membres puis extraits sous tablesE2b, l. 122-128) : une faute exactement, nommée (vert par nature)', () => {
  for (const [quoi, base, bilan, options, faute] of [
    ['rangées', baseDuControle2c(), { ...BILAN_DU_CONTROLE_2C, retires: 1 }, {}, /^1 rangée\(s\) retirée\(s\) pour 2 au plan$/],
    ['lignes', baseDuControle2c(), { ...BILAN_DU_CONTROLE_2C, retirees: 2 }, {}, /^5 ligne\(s\) vue\(s\) pour 6 au plan$/],
    ['refus', baseDuControle2c(), { ...BILAN_DU_CONTROLE_2C, refus: [{ motif: 'porte-fermee' }] }, {}, /^1 refus du retrait \(porte-fermee\)$/],
    ['membres', baseDuControle2c({ membres: 1 }), BILAN_DU_CONTROLE_2C, { tablesE2b: true }, /^feuilles_joueurs365 non vide$/],
    ['extraits', baseDuControle2c({ extraits: 1 }), BILAN_DU_CONTROLE_2C, { tablesE2b: true }, /^extraits_joueurs365 non vide$/]
  ]) {
    const fautes = controle2c(quoi, base, bilan, options);
    assert.equal(fautes.length, 1, `${quoi} : ${JSON.stringify(fautes)}`);
    assert.match(fautes[0], faute, quoi);
  }
});

test('T64. jumeau (2c) : n° 3 f — plan et bilan cohérents, tables vides : aucune faute (sans, puis avec tablesE2b)', () => {
  for (const options of [{}, { tablesE2b: true }]) assert.deepEqual(controle2c(JSON.stringify(options), baseDuControle2c(), BILAN_DU_CONTROLE_2C, options), []);
});

// ======================================= Lot E2b-2d (consigne e2b/consignes/C-2-amendement-C.md, 24/12/2026) : part C
// Essais seuls (décision 1 : l'outil, MSDB, J, E et M ne changent pas). Verts par nature sur l'outil d165230f (les numéros
// de ligne des noms sont les siens), rougis par leurs mutants (ESSAIS/mutants-e2b2d-chemins.json) par une ASSERTION. § 1
// d'E2b-2c gardé : tout appel de l'outil est sous try/catch, la levée affirmée nulle. Le n° 2 (m2) : deux ajouts au témoin
// R2c-1 a et deux à son jumeau, plus haut.

// ------------------------------------------------ n° 1 (m1) : la fin de la ligne après une relecture ratée (l. 324, 326)
test('T64. témoin (2d) : n° 1 (m1) — l’export écrit, puis une relecture qui lève (l. 324), puis un relu autre que l’écrit (l. 326), un fichier à ce chemin (existe vrai) : code 2, export-impossible, la ligne nomme l’export, « un fichier reste à ce chemin », « ne pas s’en servir », « autre --export », « Rien n’est écrit dans la base », rien ouvert en écriture (vert par nature)', async () => {
  for (const [cas, relire, raison] of [
    ['relecture qui lève (l. 324)', () => { throw erreurDeCode2c('EIO', 'EIO: i/o error, read'); }, /relecture impossible/],
    ['relu autre que l’écrit (l. 326)', () => '{"autre":1}\n', /relu autre que l.écrit/]
  ]) {
    const x = sansLevee2c(await apresLExport2c({ relire, fichierLa: () => true }), cas);
    assert.equal(x.r.code, 2, `${cas} : ${x.r.lignes.join('\n')}`);
    assert.equal(x.r.refus, 'retrait-joueurs:export-impossible', `${cas} : ${x.r.lignes.join('\n')}`);
    const l = ligneDeRefus2b(x.r);
    assert.match(l, raison, `${cas} : ${l}`);
    assert.ok(l.includes(path.resolve(EXPORT)), `${cas} : la ligne ne nomme pas l’export : ${l}`);
    assert.match(l, /un fichier reste à ce chemin/, `${cas} : ${l}`);
    assert.match(l, /ne pas s.en servir/, `${cas} : ${l}`);
    assert.match(l, /autre --export/, `${cas} : ${l}`);
    assert.match(l, /Rien n.est écrit dans la base/, `${cas} : ${l}`);
    assert.deepEqual(x.w.appels.ecriture, [], cas);
    assert.equal(x.w.appels.sondes, 4, cas);
    assert.equal(x.w.appels.exports, 1, cas);
    assert.deepEqual(x.relus.map((p) => path.resolve(p)), [path.resolve(EXPORT)], cas);
  }
});

test('T64. jumeau (2d) : n° 1 — une relecture qui lève, aucun fichier à ce chemin (existe faux) : export-impossible, la ligne finit par « Rien n’est écrit. », sans « dans la base » ni « un fichier reste »', async () => {
  const x = sansLevee2c(await apresLExport2c({ relire: () => { throw erreurDeCode2c('EIO', 'EIO: i/o error, read'); }, fichierLa: () => false }), 'n° 1, jumeau');
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  assert.equal(x.r.refus, 'retrait-joueurs:export-impossible', x.r.lignes.join('\n'));
  const l = ligneDeRefus2b(x.r);
  assert.match(l, /relecture impossible/, l);
  assert.ok(l.includes(path.resolve(EXPORT)), `la ligne ne nomme pas l’export : ${l}`);
  assert.match(l, /Rien n.est écrit\.$/, l);
  assert.doesNotMatch(l, /dans la base/, l);
  assert.doesNotMatch(l, /un fichier reste/, l);
  assert.deepEqual(x.w.appels.ecriture, []);
  assert.equal(x.w.appels.sondes, 4);
  assert.equal(x.w.appels.exports, 1);
  assert.deepEqual(x.relus.map((p) => path.resolve(p)), [path.resolve(EXPORT)]);
});

// ------------------------------- n° 3 (m7) : « recopier le trio » après l'export, sur la vraie base (l. 332, 340, 345)
/** RECOPIER_LE_TRIO, importé de la remise (jamais recopié à la main), sous try/catch, la levée affirmée nulle. */
async function recopierLeTrio2d() {
  let texte = null;
  let erreur = null;
  try {
    texte = (await import(pathToFileURL(path.join(SERVEUR, 'scripts', 'classements365-remise.mjs')).href)).RECOPIER_LE_TRIO;
  } catch (e) {
    erreur = e;
  }
  assert.equal(levee2c(erreur), null, 'l’import de la remise : une levée');
  assert.equal(typeof texte, 'string', 'RECOPIER_LE_TRIO, un texte');
  assert.match(texte, /recopier le trio/i, texte);
  return texte;
}
/**
 * Le monde VRAI_DE_VRAI_2B (la vraie base injectée ; le trio égal par les faux de monde() : taille null, memeFichier au
 * texte du chemin, sha1Fichier 'a'×40), plus --tables-e2b (lecture2b n'a aucune rangée : sans lui, « Rien à faire » avant
 * l'export, l. 298-301) ; `vraie` faux : --base vers la base du bac, le reste de la ligne de commande égal. Sous try/catch.
 * L'export injecté noté, relu égal ; `sondesFermees` sondes « ferme », puis « repond » ; `ouvrirEcriture(chemin)` (après la note).
 */
async function trioPuisExport2d({ vraie = true, sondesFermees = 8, ouvrirEcriture = null } = {}) {
  const ecrits = [];
  const relus = [];
  const argv = ['--base', vraie ? VRAIE : BASE_DU_BAC, ...VRAI_DE_VRAI_2B.slice(2), '--tables-e2b'];
  const x = await lancer2c(argv, {}, (w) => ({
    sonder: async () => {
      w.appels.sondes++;
      return w.appels.sondes <= sondesFermees ? 'ferme' : 'repond';
    },
    existe: (p) => (memeChemin2b(p, EXPORT) ? ecrits.length > 0 : true),
    ouvrirLecture: async (chemin) => {
      w.appels.lecture.push(chemin);
      return lecture2b();
    },
    ecrireExport: (p, texte) => {
      w.appels.exports++;
      ecrits.push([p, texte]);
    },
    lireExport: (p) => {
      relus.push(p);
      const vu = ecrits.find(([q]) => q === p);
      if (!vu) throw new Error(`essai : aucun export écrit à ${p}`);
      return vu[1];
    },
    ...(ouvrirEcriture
      ? {
          ouvrirEcriture: async (chemin) => {
            w.appels.ecriture.push(chemin);
            return ouvrirEcriture(chemin);
          }
        }
      : {})
  }));
  return { ...x, ecrits, relus, argv };
}
/**
 * La mise en place affirmée : la vraie base dite, la copie dite identique, lue trois fois (base, copie, base) ; sur la base
 * du bac : dite, aucune ligne « Copie : », lue une fois ; dans les deux cas, l'export écrit une fois et relu une fois.
 */
function miseEnPlace2d(x, vraie, quoi) {
  const lignes = x.r.lignes.join('\n');
  const lues = x.w.appels.lecture.map((c) => path.resolve(c).toLowerCase());
  if (vraie) {
    assert.ok(x.r.lignes.some((l) => /^Base : la vraie base de l.appli : /.test(l)), `${quoi} : ${lignes}`);
    assert.ok(x.r.lignes.some((l) => l.startsWith('Copie : identique à la base')), `${quoi} : ${lignes}`);
    assert.deepEqual(lues, [VRAIE, COPIE_BASE_2B, VRAIE].map((c) => path.resolve(c).toLowerCase()), quoi);
  } else {
    assert.ok(x.r.lignes.some((l) => /^Base : une base du bac à sable : /.test(l)), `${quoi} : ${lignes}`);
    assert.equal(x.r.lignes.some((l) => l.startsWith('Copie : ')), false, `${quoi} : ${lignes}`);
    assert.deepEqual(lues, [path.resolve(BASE_DU_BAC).toLowerCase()], quoi);
  }
  assert.equal(x.w.appels.exports, 1, quoi);
  assert.deepEqual(x.ecrits.map(([p]) => path.resolve(p)), [path.resolve(EXPORT)], quoi);
  assert.deepEqual(x.relus.map((p) => path.resolve(p)), [path.resolve(EXPORT)], quoi);
}

test('T64. témoin (2d) : n° 3 (m7) — cas a : vraie base (VRAI_DE_VRAI_2B, --tables-e2b), trio égal, l’export écrit et relu égal, la 2e sonde qui répond (l. 332) : code 2, serveur-ouvert, « recopier le trio » (minuscule), « Rien n’est écrit dans la base », « autre --export », la ligne nomme l’export, rien ouvert en écriture (vert par nature)', async () => {
  const x = sansLevee2c(await trioPuisExport2d({ sondesFermees: 4 }), 'n° 3, cas a');
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  assert.equal(x.r.refus, 'retrait-joueurs:serveur-ouvert', x.r.lignes.join('\n'));
  miseEnPlace2d(x, true, 'n° 3, cas a');
  const l = ligneDeRefus2b(x.r);
  assert.match(l, /juste avant l.écriture/, l);
  assert.match(l, /recopier le trio/, l);
  assert.match(l, /Rien n.est écrit dans la base/, l);
  assert.match(l, /autre --export/, l);
  assert.ok(l.includes(path.resolve(EXPORT)), `la ligne ne nomme pas l’export : ${l}`);
  assert.deepEqual(x.w.appels.ecriture, []);
  assert.equal(x.w.appels.sondes, 8);
});

test('T64. témoin (2d) : n° 3 (m7) — cas b : vraie base, même monde, 8 sondes « ferme », BEGIN IMMEDIATE refusé par l’écrivain faux (l. 340, 345) : code 2, la ligne porte RECOPIER_LE_TRIO (importé de la remise), « Rien n’est écrit dans la base », « autre --export », la ligne nomme l’export (vert par nature)', async () => {
  const recopier = await recopierLeTrio2d();
  const vus = [];
  const x = sansLevee2c(await trioPuisExport2d({ ouvrirEcriture: () => ecrivainSansBegin2c(vus) }), 'n° 3, cas b');
  assert.equal(x.r.code, 2, x.r.lignes.join('\n'));
  assert.equal(x.r.refus, 'retrait-joueurs:base-illisible', x.r.lignes.join('\n'));
  miseEnPlace2d(x, true, 'n° 3, cas b');
  const l = ligneDeRefus2b(x.r);
  assert.match(l, /BEGIN IMMEDIATE sur/, l);
  assert.ok(l.includes(recopier), `RECOPIER_LE_TRIO manque : ${l}`);
  assert.match(l, /Rien n.est écrit dans la base/, l);
  assert.match(l, /autre --export/, l);
  assert.ok(l.includes(path.resolve(EXPORT)), `la ligne ne nomme pas l’export : ${l}`);
  assert.deepEqual(x.w.appels.ecriture.map((c) => path.resolve(c).toLowerCase()), [path.resolve(VRAIE).toLowerCase()]);
  assert.deepEqual(vus, ['BEGIN IMMEDIATE']);
  assert.equal(x.w.appels.sondes, 8);
});

test('T64. jumeau (2d) : n° 3 — les cas a et b sur la base du bac (vraie faux, le reste de la ligne de commande égal) : ni « recopier le trio » ni RECOPIER_LE_TRIO, le reste égal', async () => {
  const recopier = await recopierLeTrio2d();
  const vus = [];
  for (const [cas, reglage, motif, raison, ouvertures] of [
    ['cas a, la 2e sonde qui répond', { sondesFermees: 4 }, 'retrait-joueurs:serveur-ouvert', /juste avant l.écriture/, 0],
    ['cas b, BEGIN IMMEDIATE refusé', { ouvrirEcriture: () => ecrivainSansBegin2c(vus) }, 'retrait-joueurs:base-illisible', /BEGIN IMMEDIATE sur/, 1]
  ]) {
    const x = sansLevee2c(await trioPuisExport2d({ vraie: false, ...reglage }), cas);
    assert.equal(x.r.code, 2, `${cas} : ${x.r.lignes.join('\n')}`);
    assert.equal(x.r.refus, motif, `${cas} : ${x.r.lignes.join('\n')}`);
    miseEnPlace2d(x, false, cas);
    const l = ligneDeRefus2b(x.r);
    assert.match(l, raison, `${cas} : ${l}`);
    assert.doesNotMatch(l, /recopier le trio/i, `${cas} : ${l}`);
    assert.equal(l.includes(recopier), false, `${cas} : ${l}`);
    assert.match(l, /Rien n.est écrit dans la base/, `${cas} : ${l}`);
    assert.match(l, /autre --export/, `${cas} : ${l}`);
    assert.ok(l.includes(path.resolve(EXPORT)), `${cas} : la ligne ne nomme pas l’export : ${l}`);
    assert.equal(x.w.appels.ecriture.length, ouvertures, cas);
    assert.equal(x.w.appels.sondes, 8, cas);
  }
  assert.deepEqual(vus, ['BEGIN IMMEDIATE']);
});
