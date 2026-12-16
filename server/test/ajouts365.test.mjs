/**
 * Lot C-0 du branchement 365Scores (03/12/2026), conception C-E1 § 2.3, annexes B.4 et C.1 [rel-32] — LE TÉMOIN D'AJOUT PUR.
 *   node --test server/test/ajouts365.test.mjs        (depuis le dossier du code)
 * Sans réseau, sans base, sans rien écrire : des fichiers lus et des sha1.
 *   A1 sha1-depart-365.txt (racine du dossier du code, posé avant tout lot) est bien formé et nomme les fichiers à blocs ;
 *   A2 les 9 fichiers à blocs (fotMobProvider.js, matchStatsAutoRefresh.js, matchStatsDb.js, sourceHealth.js ; puis, lot C-6,
 *      matchResults.controller.js, enregistreurs/etat.js, recette/classerLesEvenements.js et journalDeLaRecette.js ; puis, lot
 *      D-2a, sources365/client365.js) : sans leurs blocs « [365, séance 1 : ajout pur] », le sha1 de départ, à l'octet ; marques bien formées ;
 *   A3 fotMobCommentaire.js (hors des listes de gel, blocs marqués de la même façon) : même contrôle ;
 *   A4 le rouge connu, rejoué sur le texte du jour : un octet changé HORS bloc fait tomber l'égalité ; changé DANS un bloc,
 *      non ; des marques mal formées (bloc jamais fermé, fin sans début, début dans un bloc) laissent le texte tel quel.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { FICHIERS_AJOUTS_365, MARQUE_DEBUT_365, MARQUE_FIN_365, blocsRetires365, sansBlocs365, sansLesAjoutsDe365, octetsSansLesAjoutsDe365, lireSha1Depart365 } from './aides/ajouts365.mjs';

const CODE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEPART = path.join(CODE, 'sha1-depart-365.txt');
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const lire = (chemin) => fs.readFileSync(path.join(CODE, ...chemin.split('/')));
const depuisCode = (f) => `server/src/${f}`;
const COMMENTAIRE = 'data/providers/fotMobCommentaire.js';

const departs = () => {
  assert.ok(fs.existsSync(DEPART), `${DEPART} absent : le témoin d'ajout pur n'a pas de référence`);
  return lireSha1Depart365(fs.readFileSync(DEPART, 'utf8'));
};

// Lot C-6 (03/12/2026) : 8 fichiers à blocs (les 4 gelés, puis matchResults.controller.js, etat.js et les deux de la recette) ; lot D-2a (14/12/2026) : 9, avec client365.js.
test('A1 — sha1-depart-365.txt : bien formé ; il nomme les 9 fichiers à blocs et fotMobCommentaire.js', () => {
  const d = departs();
  assert.equal(FICHIERS_AJOUTS_365.length, 9);
  for (const f of [...FICHIERS_AJOUTS_365, COMMENTAIRE]) assert.ok(d.has(depuisCode(f)), `${depuisCode(f)} absent de sha1-depart-365.txt`);
});

for (const f of FICHIERS_AJOUTS_365) {
  test(`A2 — ${f} : sans ses blocs de la séance 1, le sha1 de départ à l'octet ; marques bien formées`, (t) => {
    const octets = lire(depuisCode(f));
    const r = blocsRetires365(octets.toString('utf8'));
    assert.equal(r.faute, undefined, `${f} : marques mal formées (${r.faute})`);
    t.diagnostic(`${f} : ${r.blocs} bloc(s) ; sha1 du jour ${sha1(octets)}`);
    assert.equal(sha1(octetsSansLesAjoutsDe365(f, octets)), departs().get(depuisCode(f)), `${f} : hors des blocs marqués, quelque chose a changé`);
    // Le chemin « server/src/… » de sha1-depart-365.txt est accepté aussi.
    assert.equal(sansLesAjoutsDe365(depuisCode(f), octets.toString('utf8')), sansLesAjoutsDe365(f, octets.toString('utf8')));
  });
}

test('A3 — fotMobCommentaire.js (hors gel, blocs marqués de la même façon) : sans ses blocs, le sha1 de départ', (t) => {
  const texte = lire(depuisCode(COMMENTAIRE)).toString('utf8');
  const r = blocsRetires365(texte);
  assert.equal(r.faute, undefined, `marques mal formées (${r.faute})`);
  t.diagnostic(`${COMMENTAIRE} : ${r.blocs} bloc(s)`);
  assert.equal(sha1(Buffer.from(r.texte, 'utf8')), departs().get(depuisCode(COMMENTAIRE)));
  // Hors de la liste des fichiers gelés à blocs : sansLesAjoutsDe365 le rend tel quel.
  assert.equal(sansLesAjoutsDe365(COMMENTAIRE, texte), texte);
});

test('A4 — rouge connu, rejoué sur le texte du jour : un octet changé hors bloc fait tomber l’égalité ; dans un bloc, non ; marques mal formées : texte tel quel', () => {
  const d = departs();
  for (const f of [...FICHIERS_AJOUTS_365, COMMENTAIRE]) {
    const texte = lire(depuisCode(f)).toString('utf8');
    const attendu = d.get(depuisCode(f));
    const retirer = (t) => sha1(Buffer.from(sansBlocs365(t), 'utf8'));
    const autre = (c) => (c === '#' ? '@' : '#');
    assert.equal(retirer(texte), attendu, `${f} : le texte du jour doit d'abord être vert`);
    // Un octet hors bloc : le premier caractère du fichier (l'en-tête, jamais dans un bloc), puis le dernier.
    assert.notEqual(retirer(`${autre(texte[0])}${texte.slice(1)}`), attendu, `${f} : un octet changé hors bloc n'est pas vu`);
    assert.notEqual(retirer(`${texte.slice(0, -1)}${autre(texte.at(-1))}`), attendu, `${f} : le dernier octet changé n'est pas vu`);
    // Un octet changé DANS un bloc déjà posé (s'il y en a) : toujours le départ.
    const lignes = texte.split('\n');
    const i = lignes.findIndex((l) => l.trim() === MARQUE_DEBUT_365);
    if (i >= 0) {
      lignes[i + 1] = `${lignes[i + 1]}#`;
      assert.equal(retirer(lignes.join('\n')), attendu, `${f} : un octet changé dans un bloc doit se retirer avec lui`);
    }
    // Un bloc mal formé, ajouté à la fin : jamais fermé ; une fin sans début ; un début dans un bloc.
    assert.notEqual(retirer(`${texte}${MARQUE_DEBUT_365}\nx\n`), attendu, `${f} : bloc jamais fermé accepté`);
    assert.notEqual(retirer(`${texte}${MARQUE_FIN_365}\n`), attendu, `${f} : fin sans début acceptée`);
    assert.notEqual(retirer(`${texte}${MARQUE_DEBUT_365}\n${MARQUE_DEBUT_365}\n${MARQUE_FIN_365}\n`), attendu, `${f} : début dans un bloc accepté`);
    // Une marque portée par une ligne de code n'est pas une marque : la ligne reste.
    assert.notEqual(retirer(`${texte}${MARQUE_DEBUT_365}\nx(); ${MARQUE_FIN_365}\n`), attendu, `${f} : marque sur une ligne de code prise pour une marque`);
    // Un bloc BIEN formé ajouté à la fin (indenté, quel que soit son contenu) : retiré avec les autres, le départ revient.
    assert.equal(retirer(`${texte}  ${MARQUE_DEBUT_365}\n  const y = 1;\n  ${MARQUE_FIN_365}\n`), attendu, `${f} : un bloc bien formé ajouté à la fin doit se retirer`);
  }
});
