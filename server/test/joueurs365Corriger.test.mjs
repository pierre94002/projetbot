/**
 * joueurs365Corriger.test.mjs — lot E2b-4 (consigne e2b/consignes/C-4-E2b-4.md § 5, T28b ; liste O) : l'outil à blanc
 * server/scripts/sources365/corriger-joueurs-365.mjs (OC, R106), lancé en processus enfant comme en ligne de commande :
 *   sh essais-tmp/e2b4/lancer.sh <sortie.txt> server/test/joueurs365Corriger.test.mjs      (depuis …\pistes\p-365)
 * Les fichiers lus par OC sont FABRIQUÉS par l'essai dans essais-tmp/e2b4/tmp (C-4 § 6 n° 5 ; créé au début, absent avant,
 * effacé à la fin, vérifié) ; aucun autre fichier n'est écrit ; aucune base ; le processus enfant reçoit un `fetch` qui
 * lève (--import d'une URL data:, comme essaiABlancCal.test.mjs:84) ; celui-ci aussi. Chaque essai commence par son numéro.
 * Au départ OC est muet (un commentaire) : le témoin est rouge par une assertion, le jumeau vert.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.join(ICI, '..');
const CODE = path.join(SERVEUR, '..');
const ESSAIS = path.join(CODE, '..', 'essais-tmp', 'e2b4b'); // Lot E2b-4b (C-4-amendement-B § 4) : e2b4 → e2b4b
const TMP = path.join(ESSAIS, 'tmp');
const OC = path.join(SERVEUR, 'scripts', 'sources365', 'corriger-joueurs-365.mjs');
assert.equal(fs.existsSync(ESSAIS), true, `${ESSAIS} absent`);
assert.equal(fs.existsSync(TMP), false, `${TMP} existe déjà`);
globalThis.fetch = async () => {
  throw new Error('joueurs365Corriger.test : aucun réseau');
};
fs.mkdirSync(TMP);
after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
  assert.equal(fs.existsSync(TMP), false, 'ESSAIS/tmp effacé');
});
const J = await import(pathToFileURL(path.join(SERVEUR, 'src', 'data', 'sources365', 'joueurs365.js')).href);

const SANS_RESEAU = `data:text/javascript,${encodeURIComponent("globalThis.fetch = async () => { throw new Error('joueurs365Corriger : aucun réseau (processus enfant)'); };")}`;
/** OC lancé comme en ligne de commande (depuis code/) : code de sortie et lignes écrites. */
function lancerOC(...args) {
  const r = spawnSync(process.execPath, ['--import', SANS_RESEAU, OC, ...args], { cwd: CODE, encoding: 'utf8', timeout: 120000 });
  const lignes = `${r.stdout ?? ''}${r.stderr ?? ''}`.split(/\r?\n/).filter((l) => l.trim() !== '');
  return { code: r.status, lignes, sortie: r.stdout ?? '', erreur: r.stderr ?? '' };
}
const sha1 = (octets) => crypto.createHash('sha1').update(octets).digest('hex');
/** Un fichier FABRIQUÉ sous ESSAIS/tmp (texte exact), son chemin. */
function fichier(nom, texte) {
  const p = path.join(TMP, nom);
  fs.writeFileSync(p, texte, 'utf8');
  return p;
}
/** L'état du dossier ESSAIS/tmp : chaque fichier, sa taille, sa date et son sha1. */
const etatDuDossier = () => fs.readdirSync(TMP).sort().map((n) => {
  const p = path.join(TMP, n);
  const st = fs.statSync(p);
  return [n, st.size, st.mtimeMs, sha1(fs.readFileSync(p))];
});
const LE = '2026-12-21T10:00:00.000Z';
const ATHLETE = { athleteId: 69601, playerId: 'fotmob-99001', raison: 'essai', le: LE };
const ALIAS = { athleteId: 69602, memeQue: 69601, raison: 'essai', le: LE };
const MEMBRE = { matchKey: '2026-12-20-dom-1-ext-1', side: 'home', membreId: 66424678, playerId: 'fotmob-99002', raison: 'essai', le: LE };
const TROIS_FORMES = [ATHLETE, ALIAS, MEMBRE];
/** Cinq refusées (clé en double, deux fois ; alias sans direct ; deux athleteId au même fotmob-N) et un membre accepté. */
const REFUSEES = [
  { athleteId: 69611, playerId: 'fotmob-99011', raison: 'essai', le: LE },
  { athleteId: 69611, playerId: 'fotmob-99012', raison: 'essai', le: LE },
  { athleteId: 69613, memeQue: 69699, raison: 'essai', le: LE },
  { athleteId: 69614, playerId: 'fotmob-99020', raison: 'essai', le: LE },
  { athleteId: 69615, playerId: 'fotmob-99020', raison: 'essai', le: LE },
  MEMBRE
];
const MOTIFS_REFUSEES = ['cle-en-double', 'cle-en-double', 'alias-sans-direct', 'meme-joueur', 'meme-joueur'];
const DERNIERE = "À blanc : rien n'est écrit."; // R106 (C-4-E2b-4.md:92), mot pour mot
const derniere = (r) => r.lignes[r.lignes.length - 1];
const refus = (r) => r.lignes.find((l) => l.startsWith('Refus ('));

test('T28b. témoin (R106) trois formes : code 0, chemin, taille, sha1 des octets, acceptées par forme, 0 refusée, « À blanc » en dernier, fichier et dossier identiques ; cinq refusées : code 2, chaque motif exact (n°, motif, l’entrée) ; --avant : clés ajoutées, ôtées, changées ; absent, .db, -wal, -shm, .db.gz, plus de 1 Mio, option inconnue ou sans valeur : code 2 ; JSON faux, pas une liste : code 1 ; le texte d’OC sans écriture ni base ni réseau ; l’importer ne fait rien', async () => {
  const texte = `${JSON.stringify(TROIS_FORMES, null, 2)}\n`;
  const p = fichier('trois-formes.json', texte);
  assert.equal(J.lireCorrections(JSON.parse(texte)).refusees.length, 0, 'TÉMOIN : trois formes acceptées par lireCorrections');
  const avant = etatDuDossier();
  const r = lancerOC('--fichier', p);
  assert.ok(r.lignes.includes(`Fichier : ${p}`), JSON.stringify(r.lignes));
  assert.equal(r.code, 0);
  assert.ok(r.lignes.includes(`Taille : ${Buffer.byteLength(texte, 'utf8')} octets`));
  assert.ok(r.lignes.includes(`sha1 : ${sha1(fs.readFileSync(p))}`));
  assert.ok(r.lignes.includes('Acceptées : 3 (athlete 1, alias 1, membre 1)'), JSON.stringify(r.lignes));
  assert.ok(r.lignes.includes('Refusées : 0'));
  assert.equal(derniere(r), DERNIERE);
  assert.deepEqual(etatDuDossier(), avant, 'fichier et dossier identiques');

  const q = fichier('refusees.json', JSON.stringify(REFUSEES));
  assert.deepEqual(J.lireCorrections(REFUSEES).refusees.map((x) => x.motif), MOTIFS_REFUSEES, 'TÉMOIN : les motifs de lireCorrections');
  const avantQ = etatDuDossier();
  const rq = lancerOC('--fichier', q);
  assert.equal(rq.code, 2, JSON.stringify(rq.lignes));
  assert.ok(rq.lignes.includes('Acceptées : 1 (athlete 0, alias 0, membre 1)'), JSON.stringify(rq.lignes));
  assert.ok(rq.lignes.includes('Refusées : 5'));
  MOTIFS_REFUSEES.forEach((motif, i) => assert.ok(rq.lignes.includes(`Refusée n° ${i + 1} : ${motif} : ${JSON.stringify(REFUSEES[i]).slice(0, 300)}`), `${i + 1} : ${JSON.stringify(rq.lignes)}`));
  assert.equal(derniere(rq), DERNIERE);
  assert.deepEqual(etatDuDossier(), avantQ, 'rien d’écrit');

  const ancien = fichier('ancien.json', JSON.stringify([{ ...ATHLETE, playerId: 'fotmob-99009' }, MEMBRE]));
  const neuf = fichier('neuf.json', JSON.stringify([ATHLETE, ALIAS]));
  const ra = lancerOC('--fichier', neuf, '--avant', ancien);
  assert.equal(ra.code, 0);
  assert.ok(ra.lignes.includes('clés ajoutées : athlete|69602'), JSON.stringify(ra.lignes));
  assert.ok(ra.lignes.includes('clés ôtées : membre|2026-12-20-dom-1-ext-1|home|66424678'));
  assert.ok(ra.lignes.includes('clés changées : athlete|69601'));
  const rs = lancerOC('--fichier', neuf, '--avant', neuf);
  assert.deepEqual(['ajoutées', 'ôtées', 'changées'].map((m) => rs.lignes.includes(`clés ${m} : aucune`)), [true, true, true]);

  const gros = fichier('gros.json', `[${' '.repeat(1024 * 1024)}]`);
  const cas = [
    ['sans --fichier', [], 'corriger:fichier-absent'],
    ['introuvable', ['--fichier', path.join(TMP, 'absent.json')], 'corriger:fichier-absent'],
    ['.db', ['--fichier', path.join(TMP, 'jamais.db')], 'corriger:pas-un-json'],
    ['.db.gz', ['--fichier', path.join(TMP, 'jamais.db.gz')], 'corriger:pas-un-json'],
    ['-wal', ['--fichier', path.join(TMP, 'jamais.db-wal')], 'corriger:pas-un-json'],
    ['-shm', ['--fichier', path.join(TMP, 'jamais.db-shm')], 'corriger:pas-un-json'],
    ['plus de 1 Mio', ['--fichier', gros], 'corriger:trop-gros'],
    ['option inconnue', ['--fichier', p, '--ecrire'], 'corriger:option'],
    ['option sans valeur', ['--fichier'], 'corriger:option'],
    ['--avant sans valeur', ['--fichier', p, '--avant'], 'corriger:option'],
    // Temps (c), pour des mutants survivants : un dossier, une option en double, une option inconnue avec sa valeur, une
    // option suivie d'une autre option.
    ['un dossier', ['--fichier', TMP], 'corriger:fichier-absent'],
    ['option en double', ['--fichier', p, '--fichier', p], 'corriger:option'],
    ['option inconnue avec valeur', ['--fichier', p, '--ecrire', 'oui'], 'corriger:option'],
    ['--avant suivi d’une option', ['--fichier', p, '--avant', '--fichier'], 'corriger:option']
  ];
  for (const [nom, args, motif] of cas) {
    const x = lancerOC(...args);
    assert.equal(x.code, 2, `${nom} : ${JSON.stringify(x.lignes)}`);
    assert.ok(refus(x)?.startsWith(`Refus (${motif})`), `${nom} : ${JSON.stringify(x.lignes)}`);
    assert.ok(!x.lignes.some((l) => l.startsWith('Acceptées')), `${nom} : rien lu de plus`);
  }
  for (const [nom, contenu] of [['JSON faux', '[{"athleteId": 1,'], ['pas une liste', '{"athleteId": 1}']]) {
    const x = lancerOC('--fichier', fichier(`${nom.replace(/\s/g, '-')}.json`, contenu));
    assert.equal(x.code, 1, `${nom} : ${JSON.stringify(x.lignes)}`);
    assert.ok(refus(x)?.startsWith('Refus (corriger:illisible)'), `${nom} : ${JSON.stringify(x.lignes)}`);
  }
  for (const n of ['jamais.db', 'jamais.db.gz', 'jamais.db-wal', 'jamais.db-shm', 'absent.json']) assert.equal(fs.existsSync(path.join(TMP, n)), false, `${n} jamais créé`);

  const source = fs.readFileSync(OC, 'utf8');
  assert.doesNotMatch(source, /\b(writeFile|writeFileSync|appendFile|appendFileSync|rename|renameSync|copyFile|copyFileSync|mkdir|mkdirSync|rm|rmSync|rmdir|rmdirSync|unlink|unlinkSync)\s*\(/);
  assert.doesNotMatch(source, /node:sqlite/);
  assert.doesNotMatch(source, /\bfetch\b/);
  const ecrits = [];
  const ecrire = process.stdout.write;
  process.stdout.write = (...a) => {
    ecrits.push(String(a[0]));
    return true;
  };
  try {
    await import(`${pathToFileURL(OC).href}?import-seul`);
  } finally {
    process.stdout.write = ecrire;
  }
  assert.deepEqual(ecrits, [], 'importé, OC ne fait rien (estLance)');
});

test('T28b. jumeau (R106) le fichier sans les entrées refusées (le membre seul ; les trois formes) : code 0, et rien d’écrit', () => {
  for (const [nom, liste] of [['membre', [MEMBRE]], ['trois formes', TROIS_FORMES]]) {
    const p = fichier(`jumeau-${nom.replace(/\s/g, '-')}.json`, JSON.stringify(liste));
    const avant = etatDuDossier();
    const r = lancerOC('--fichier', p);
    assert.equal(r.code, 0, `${nom} : ${JSON.stringify(r.lignes)}`);
    assert.deepEqual(etatDuDossier(), avant, `${nom} : rien d’écrit`);
  }
});

// ==================================================================================================== Lot E2b-4b
// Lot E2b-4b (24/12/2026 ; consigne e2b/consignes/C-4-amendement-B.md § 2, m11 et m12 ; § 3, m13) : les témoins d'OC. Au
// départ (OC c3218b95), m11 et m12 rouges par une assertion ; m13 (sans code) vert, rougi par ses mutants.

/** m11 : la ligne neuve après « Refusées : » (C-4-amendement-B.md:61, mot pour mot). */
const SANS_FUSIONS = "Sans les fusions de l'annuaire : l'appli peut en refuser d'autres (même joueur).";

test('T28b. témoin (4b) (m11) trois formes : juste après « Refusées : 0 », « Sans les fusions de l’annuaire : l’appli peut en refuser d’autres (même joueur). » ; « À blanc » reste la dernière (départ : absente)', () => {
  const p = fichier('m11-trois-formes.json', JSON.stringify(TROIS_FORMES));
  const r = lancerOC('--fichier', p);
  assert.equal(r.code, 0, `TÉMOIN : trois formes acceptées (${JSON.stringify(r.lignes)})`);
  const i = r.lignes.indexOf('Refusées : 0');
  assert.ok(i >= 0, `TÉMOIN : la ligne des refusées (${JSON.stringify(r.lignes)})`);
  assert.equal(r.lignes[i + 1], SANS_FUSIONS, JSON.stringify(r.lignes));
  assert.equal(derniere(r), DERNIERE);
});

test('T28b. jumeau (4b) (m11) un refus d’option : code 2, la ligne des fusions absente, « À blanc » la dernière', () => {
  const p = fichier('m11-option.json', JSON.stringify(TROIS_FORMES));
  const r = lancerOC('--fichier', p, '--ecrire');
  assert.equal(r.code, 2, JSON.stringify(r.lignes));
  assert.ok(refus(r)?.startsWith('Refus (corriger:option)'), JSON.stringify(r.lignes));
  assert.equal(r.lignes.includes(SANS_FUSIONS), false, JSON.stringify(r.lignes));
  assert.equal(derniere(r), DERNIERE);
});

/** m12 : OC importé dans ce processus (jugerCorrections, sans lancement : estLance faux) ; un fichier d'un athlète. */
async function ocEnProcessus(nom) {
  const OCM = await import(`${pathToFileURL(OC).href}?m12-${nom}`);
  const p = fichier(`m12-${nom}.json`, JSON.stringify([ATHLETE]));
  const r = OCM.jugerCorrections(['--fichier', p]);
  assert.equal(r.code, 0, `TÉMOIN ${nom} : sans mock, le fichier accepté (${JSON.stringify(r.lignes)})`);
  assert.ok(r.lignes.includes('Acceptées : 1 (athlete 1, alias 0, membre 0)'), `TÉMOIN ${nom} : ${JSON.stringify(r.lignes)}`);
  return { OCM, p, cible: path.resolve(p) };
}
/** m12 : un readFileSync FABRIQUÉ pour le seul fichier `cible` (`faire(n, lire)`, n = rang de la lecture) ; les autres, vrais. */
function lecturesFabriquees(t, cible, faire) {
  const lire = fs.readFileSync;
  const vu = { n: 0 };
  vu.mock = t.mock.method(fs, 'readFileSync', function readFileSyncEssai(p, ...reste) {
    const vrai = () => lire.call(fs, p, ...reste);
    if (typeof p !== 'string' || path.resolve(p) !== cible) return vrai();
    vu.n += 1;
    return faire(vu.n, vrai, reste);
  });
  return vu;
}

test('T28b. témoin (4b) (m12) a. jugerCorrections importé, readFileSync qui lève sur le fichier (FABRIQUÉ) : ne lève pas, code 1, « Refus (corriger:illisible) », « À blanc » la dernière (départ : la levée sort)', async (t) => {
  const { OCM, p, cible } = await ocEnProcessus('a');
  const vu = lecturesFabriquees(t, cible, () => {
    throw Object.assign(new Error('essai : readFileSync lève (EIO)'), { code: 'EIO' });
  });
  assert.throws(() => fs.readFileSync(p), /essai : readFileSync lève/, 'TÉMOIN : la lecture FABRIQUÉE lève');
  let r = null;
  assert.doesNotThrow(() => {
    r = OCM.jugerCorrections(['--fichier', p]);
  });
  vu.mock.mock.restore();
  assert.equal(r.code, 1, JSON.stringify(r.lignes));
  assert.ok(refus(r)?.startsWith('Refus (corriger:illisible)'), JSON.stringify(r.lignes));
  assert.equal(derniere(r), DERNIERE);
});

test('T28b. témoin (4b) (m12) b. deux lectures du fichier qui diffèrent (FABRIQUÉ : la 1re, le vrai fichier d’un athlète ; les suivantes, « [] ») : la liste vient des octets lus (une lecture), « Acceptées : 1 (athlete 1, alias 0, membre 0) » (départ : relu, 0)', async (t) => {
  const { OCM, p, cible } = await ocEnProcessus('b');
  const vu = lecturesFabriquees(t, cible, (n, vrai, reste) => {
    if (n === 1) return vrai();
    return typeof reste[0] === 'string' || reste[0]?.encoding ? '[]' : Buffer.from('[]', 'utf8');
  });
  const r = OCM.jugerCorrections(['--fichier', p]);
  vu.mock.mock.restore();
  assert.ok(vu.n >= 1, 'TÉMOIN : le fichier lu par la lecture FABRIQUÉE');
  assert.ok(r.lignes.includes(`sha1 : ${sha1(fs.readFileSync(p))}`), `TÉMOIN : les octets de la 1re lecture (${JSON.stringify(r.lignes)})`);
  assert.ok(r.lignes.includes('Acceptées : 1 (athlete 1, alias 0, membre 0)'), JSON.stringify(r.lignes));
  assert.equal(vu.n, 1, 'une lecture');
});

test('T28b. témoin (4b) (m12) c. le chemin réel (fs.realpathSync.native FABRIQUÉ) en .db : « Refus (corriger:pas-un-json) », code 2, rien lu (départ : accepté, code 0)', async (t) => {
  const { OCM, p } = await ocEnProcessus('c');
  const vraie = path.join(TMP, 'vraie-m12.db');
  const mk = t.mock.method(fs.realpathSync, 'native', () => vraie);
  assert.equal(fs.realpathSync.native(p), vraie, 'TÉMOIN : le chemin réel FABRIQUÉ');
  const r = OCM.jugerCorrections(['--fichier', p]);
  mk.mock.restore();
  assert.equal(r.code, 2, JSON.stringify(r.lignes));
  assert.ok(refus(r)?.startsWith('Refus (corriger:pas-un-json)'), JSON.stringify(r.lignes));
  assert.ok(!r.lignes.some((l) => l.startsWith('Taille')), JSON.stringify(r.lignes));
  assert.equal(fs.existsSync(vraie), false, 'jamais créé');
});

test('T28b. témoin (4b) sans code (m13) --avant sur un .db, un absent, un gros : refusés ; « JAMAIS.DB » : corriger:pas-un-json ; 1 048 576 octets : lu, code 0 ; un present-texte.db qui existe (FABRIQUÉ) : refusé, sans « Taille »', () => {
  const p = fichier('m13-trois-formes.json', JSON.stringify(TROIS_FORMES));
  const base = lancerOC('--fichier', p, '--avant', p);
  assert.equal(base.code, 0, `TÉMOIN : --avant sur un fichier lisible, accepté (${JSON.stringify(base.lignes)})`);
  const gros = fichier('m13-gros.json', `[${' '.repeat(1024 * 1024)}]`);
  const present = fichier('present-texte.db', '[]');
  const cas = [
    ['--avant .db', ['--fichier', p, '--avant', path.join(TMP, 'jamais-m13.db')], 'corriger:pas-un-json'],
    ['--avant absent', ['--fichier', p, '--avant', path.join(TMP, 'absent-m13.json')], 'corriger:fichier-absent'],
    ['--avant gros', ['--fichier', p, '--avant', gros], 'corriger:trop-gros'],
    ['JAMAIS.DB', ['--fichier', path.join(TMP, 'JAMAIS.DB')], 'corriger:pas-un-json'],
    ['present-texte.db', ['--fichier', present], 'corriger:pas-un-json']
  ];
  for (const [nom, args, motif] of cas) {
    const x = lancerOC(...args);
    assert.equal(x.code, 2, `${nom} : ${JSON.stringify(x.lignes)}`);
    assert.ok(refus(x)?.startsWith(`Refus (${motif})`), `${nom} : ${JSON.stringify(x.lignes)}`);
    assert.ok(!x.lignes.some((l) => l.startsWith('Taille') || l.startsWith('Acceptées')), `${nom} : rien lu`);
    assert.equal(derniere(x), DERNIERE, nom);
  }
  const unMio = fichier('m13-un-mio.json', `[${' '.repeat(1024 * 1024 - 2)}]`);
  assert.equal(fs.statSync(unMio).size, 1024 * 1024, 'TÉMOIN : 1 048 576 octets');
  const u = lancerOC('--fichier', unMio);
  assert.equal(u.code, 0, JSON.stringify(u.lignes));
  assert.ok(u.lignes.includes('Taille : 1048576 octets'), JSON.stringify(u.lignes));
  for (const n of ['jamais-m13.db', 'absent-m13.json', 'JAMAIS.DB']) assert.equal(fs.existsSync(path.join(TMP, n)), false, `${n} jamais créé`);
});
