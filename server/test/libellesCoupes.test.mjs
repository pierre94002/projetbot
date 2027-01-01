/**
 * Lot L3-8 des libellés (01/01/2027 ; rapport de préparation L3-8) : deux textes de l'écran, et rien d'autre.
 *   1. L'onglet « Coupes » d'un championnat, quand sa liste est vide (ui/src/components/matches/CupPanel.vue) : le titre
 *      « Aucune coupe en magasin » reste ; la description dit la vraie raison et la vraie source. La liste vient de
 *      GET /api/match-stats/cups : les coupes que la table leagueCups.js relie au championnat, gardées seulement si le
 *      magasin local a au moins un de leurs matchs (FotMob jusqu'au 01/12, puis 365Scores).
 *   2. Les chiffres des joueurs d'un match dont un club n'est pas reconnu (ui/src/utils/joueursABlanc.js, etatDit) :
 *      deux clubs disent « par leur identifiant FotMob » ; la phrase d'un seul club ne change pas, à l'octet.
 *
 *   node --test test/libellesCoupes.test.mjs        (depuis server/)
 *
 * L'apostrophe courbe est écrite par son code (les outils d'écriture la changeaient).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { UI, imp } from './aides/rendu.mjs';

const CODE = path.resolve(UI, '..');
const lire = (relatif) => fs.readFileSync(path.join(CODE, relatif), 'utf8');
const fois = (texte, t) => texte.split(t).length - 1;
const APOS = String.fromCharCode(0x2019);

const COUPES = 'ui/src/components/matches/CupPanel.vue';
const JOUEURS = 'ui/src/utils/joueursABlanc.js';
const ESSAI_JOUEURS = 'server/test/joueursEcran.test.mjs';
const ESSAI = 'server/test/libellesCoupes.test.mjs';

const U = await imp(path.join(CODE, JOUEURS));

// ============================================================ 1. l'onglet « Coupes », liste vide

/** Le texte d'aujourd'hui et le texte neuf, écrits ici sans passer par le fichier. */
const ANCIEN = "FotMob ne publie pas de relevés pour les coupes de ce championnat, ou elles n'ont pas encore été importées.";
const NEUF = `Aucune coupe n${APOS}est reliée à ce championnat dans l${APOS}appli, ou le magasin local (FotMob jusqu${APOS}au 01/12, puis 365Scores) n${APOS}a encore aucun match de ses coupes.`;
/** Le bloc de la liste vide, entier : sa condition, son icône, son titre (inchangé), puis le texte neuf. */
const BLOC = ['  <EmptyState', '    v-else-if="cups.list.length === 0"', '    icon="matches"', '    title="Aucune coupe en magasin"', `    description="${NEUF}"`, '  />', ''].join('\n');

test("a) l'onglet Coupes, liste vide : le texte neuf une fois, dans le bloc de la liste vide sous le titre inchangé ; l'ancien texte nulle part", () => {
  const texte = lire(COUPES);
  assert.equal(fois(texte, NEUF), 1, 'le texte neuf, une fois');
  assert.equal(fois(texte, `description="${NEUF}"`), 1, 'le texte neuf, en description');
  assert.equal(fois(texte, BLOC), 1, 'le bloc de la liste vide : le titre « Aucune coupe en magasin », puis le texte neuf');
  assert.equal(fois(texte, 'title="Aucune coupe en magasin"'), 1, 'le titre reste, une fois');
  assert.equal(fois(texte, ANCIEN), 0, "l'ancien texte");
  assert.equal(fois(texte, 'FotMob ne publie pas de relevés'), 0, "le début de l'ancien texte");
  assert.equal(fois(texte, "elles n'ont pas encore été importées"), 0, "la fin de l'ancien texte");
});

// ============================================================ 2. les chiffres des joueurs, clubs non reconnus

const FIN = ` (l${APOS}appli ne rapproche jamais deux noms qui se ressemblent).`;
const RECOIT = `l${APOS}équipe qui reçoit`;
const SE_DEPLACE = `l${APOS}équipe qui se déplace`;
const dit = (texte) => ({ cle: 'clubs-inconnus', titre: 'Chiffres indisponibles', texte, ton: 'is-warning' });

test('b) deux clubs non reconnus : « ne sont pas reconnus par leur identifiant FotMob », jamais « par son »', () => {
  const cas = [
    [{ home: { id: null, nom: 'Club 7001' }, away: { id: null, nom: 'Club 7002' } }, 'Club 7001 et Club 7002'],
    [{ home: { id: null, nom: 'Port' }, away: { id: null, nom: null } }, `Port et ${SE_DEPLACE}`],
    [{ home: { id: null, nom: null }, away: { id: null, nom: 'Portsmouth' } }, `${RECOIT} et Portsmouth`],
    [undefined, `${RECOIT} et ${SE_DEPLACE}`]
  ];
  for (const [clubs, noms] of cas) {
    const etat = U.etatDit({ etat: 'clubs-inconnus', raison: 'les-deux', clubs });
    assert.deepEqual(etat, dit(`Chiffres indisponibles : ${noms} ne sont pas reconnus par leur identifiant FotMob${FIN}`), noms);
    assert.equal(fois(etat.texte, 'par son'), 0, `${noms} : « par son »`);
  }
});

/** La phrase d'un seul club, telle qu'avant le lot L3-8, écrite ici sans passer par la règle. */
const UN_CLUB = (nom) => `Chiffres indisponibles : ${nom} n${APOS}est pas reconnu par son identifiant FotMob${FIN}`;

test("c) un seul club non reconnu (à domicile ou à l'extérieur, nommé ou non) : la phrase d'avant le lot, à l'octet", () => {
  const cas = [
    ['domicile', { home: { id: null, nom: 'Port' }, away: { id: 7002, nom: 'Portsmouth' } }, 'Port'],
    ['exterieur', { home: { id: 7001, nom: 'Port' }, away: { id: null, nom: 'Portsmouth' } }, 'Portsmouth'],
    ['exterieur', { away: { nom: 'Port' } }, 'Port'],
    ['domicile', { home: { id: null, nom: null }, away: { id: 7002, nom: 'Portsmouth' } }, RECOIT],
    ['exterieur', { home: { id: 7001, nom: 'Port' }, away: { id: null, nom: null } }, SE_DEPLACE],
    ['domicile', undefined, RECOIT],
    ['exterieur', undefined, SE_DEPLACE]
  ];
  for (const [raison, clubs, nom] of cas) {
    const etat = U.etatDit({ etat: 'clubs-inconnus', raison, clubs });
    const attendu = UN_CLUB(nom);
    assert.deepEqual(etat, dit(attendu), `${raison} : ${nom}`);
    assert.deepEqual(Buffer.from(etat.texte, 'utf8'), Buffer.from(attendu, 'utf8'), `${raison} : ${nom}, à l'octet`);
  }
});

// ============================================================ les octets

test("d) les octets : CupPanel.vue et les autres fichiers du lot en LF seulement, UTF-8 sans BOM ; cet essai n'écrit pas l'apostrophe courbe telle quelle", () => {
  for (const f of [COUPES, JOUEURS, ESSAI_JOUEURS, ESSAI]) {
    const octets = fs.readFileSync(path.join(CODE, f));
    assert.ok(!octets.includes(13), `${f} : CR`);
    assert.ok(!(octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf), `${f} : BOM`);
    assert.doesNotThrow(() => new TextDecoder('utf-8', { fatal: true }).decode(octets), `${f} : UTF-8`);
  }
  assert.ok(!lire(ESSAI).includes(APOS), `${ESSAI} : l'apostrophe courbe écrite telle quelle`);
});
