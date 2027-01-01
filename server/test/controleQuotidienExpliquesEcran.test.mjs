/**
 * Lot CQ-3 (01/2027, oui de Pierre le 31/12/2026) — la carte « Contrôle quotidien » SE REND avec les constats déjà
 * expliqués : à part, en gris, avec leur raison et leur preuve ; jamais orange ni rouge, jamais parmi les contrôles en
 * échec ; et le bilan de la liste (explication changée, arrivée à son terme, sans constat).
 *   node --test test/controleQuotidienExpliquesEcran.test.mjs        (depuis server/)
 *
 * La réponse de GET /api/health/checks est celle du VRAI serveur : la phase « expliques » de
 * test/aides/script-controle-quotidien.mjs (copie isolée rangée dans un bac simulé) garde une passe faite avec une liste
 * d'essai, puis la lit par la vraie route. Le rendu est fait côté serveur (test/aides/rendu.mjs) : `fetch` remplacé,
 * toute autre lecture refusée et comptée, rien d'écrit dans ui/.
 *
 * 2e tour (relecture du 01/01/2027, constat 1, mutants X14 et M7) : une entrée sans constat ne dit plus « pourra être
 * retirée du code » (le contrôle n'a peut-être pas regardé) ; une entrée dont le contrôle est en panne ou pas fait est
 * montrée à part, « non contrôlée », sans orange ; une passe avec des expliqués et un bilan sans changé, expiré, sans
 * constat ni non contrôlé montre bien la section grise ; une entrée sans mesure, sans « Mesure ».
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SERVEUR } from './aides/isolement.mjs';
import { preparerCopieDeBac, executerDansLeBac } from './aides/bacSimule.mjs';
import { UI, imp, interfacePrete, optionsDuRendu, ouvrirLeRendu, texteDe } from './aides/rendu.mjs';

const options = optionsDuRendu;
const U = await imp(path.join(UI, 'src', 'utils', 'controleQuotidien.js'));
const ROUTE = /\/api\/health\/checks$/;
const CARTE = path.join(UI, 'src', 'components', 'settings', 'DailyChecksPanel.vue');
const RIEN = { enVigueur: 0, appliquees: 0, changees: [], expirees: [], sansConstat: [], nonControlees: [] };

/** La phase « expliques » du script d'essai, dans une copie neuve rangée dans un bac simulé (scripts du serveur compris). */
function reponsesDuServeur() {
  const copie = preparerCopieDeBac({});
  try {
    fs.cpSync(path.join(SERVEUR, 'scripts'), path.join(copie.serveur, 'scripts'), { recursive: true });
    const r = executerDansLeBac(copie, path.join(SERVEUR, 'test', 'aides', 'script-controle-quotidien.mjs'), { args: ['expliques'], timeout: 300_000 });
    assert.equal(r.code, 0, r.erreurs.slice(-3000));
    assert.equal(r.reseau, false);
    return r.json;
  } finally {
    copie.nettoyer();
  }
}

let serveur;
let rendu;
let Carte;
before(async () => {
  serveur = reponsesDuServeur();
  if (!interfacePrete) return;
  rendu = await ouvrirLeRendu({ cibles: /DailyChecksPanel\.vue$/, heure: '2026-10-05T12:00:00.000Z' });
  Carte = (await rendu.charger('/src/components/settings/DailyChecksPanel.vue')).default;
});
after(async () => {
  await rendu?.fermer();
});

const carte = (reponse) => rendu.rendre(Carte, {}, [[ROUTE, reponse]]);
const avecClasses = (html, ...classes) => [...html.matchAll(/class="([^"]*)"/g)].filter((m) => classes.every((c) => m[1].split(/\s+/).includes(c))).length;
const compter = (texte, motif) => (texte.match(motif) ?? []).length;
/** Le HTML d'une section de la carte : de son titre au titre de la section suivante (sans les commentaires du gabarit). */
const sansCommentaires = (html) => html.replace(/<!--[\s\S]*?-->/g, '');
const section = (html, titre, suivant) => {
  const apres = sansCommentaires(html).split(titre);
  assert.equal(apres.length, 2, `le titre « ${titre} » une fois`);
  const bloc = apres[1].split(suivant);
  assert.equal(bloc.length, 2, `le titre « ${suivant} » une fois, après « ${titre} »`);
  return bloc[0];
};
const EXPLIQUES = 'Les constats déjà expliqués';
const ECHECS = 'Les contrôles en échec';
const TOUS = 'Tous les contrôles, famille par famille';
const lignesExpliquees = (html) => [...html.matchAll(/<li\b[^>]*\bdata-explique(?:="")?(?=[\s>])[^>]*>([\s\S]*?)<\/li>/g)].map((m) => texteDe(m[1]));
const lignesDuBilan = (html) => [...html.matchAll(/<li\b[^>]*\bdata-explique-etat="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => [m[1], texteDe(m[2])]);

test('la carte, une passe avec des constats expliqués : la section grise, avec la raison et la preuve, le bilan de la liste, et le constat hors des échecs et des comptes — sans un avertissement de Vue', options, async () => {
  const p = serveur.route.corps;
  const [E1, E2, , E4, E5, E6] = serveur.liste;
  assert.equal(serveur.route.code, 200);
  assert.equal(p.etat, 'pret');
  const { html, texte, avertissements } = await carte({ code: 200, corps: p });
  assert.deepEqual(avertissements, [], 'aucun avertissement de Vue');
  assert.deepEqual(rendu.interdits, [], 'aucune autre lecture que la route de la carte');
  // 1. La section grise : le constat, son contrôle, sa sorte, la date de l'explication, la raison, la preuve, la mesure, son âge.
  const x = p.controles.find((c) => c.cle === 'score-football-data').expliques[0];
  assert.equal(x.id, E1.cle);
  const gris = section(html, EXPLIQUES, TOUS);
  assert.deepEqual(lignesExpliquees(gris), [
    `Score différent de football-data — ${x.texte} Vrai score, confirmé par ESPN — expliqué le 01/10/2026 : ${E1.raison} Preuve : ${E1.preuve} Mesure du 02/10/2026 : Résultat d’essai. Vu depuis le ${U.quand(x.trouveLe)}.`
  ]);
  assert.deepEqual(lignesDuBilan(gris), [
    ['change', `Expliqué le 01/10/2026, mais le constat a changé : il est revenu parmi les constats à regarder. Raison notée : ${E2.raison}`],
    ['change', `Expliqué le 01/10/2026, mais le constat a changé : il est revenu parmi les constats à regarder. Raison notée : ${E6.raison}`],
    ['expiree', `Explication du 01/09/2026 arrivée à son terme le 05/10/2026 : le constat, s’il est encore là, est revenu parmi les constats à regarder. À revoir. Raison notée : ${E4.raison}`],
    // 2e tour (relecture du 01/01/2027, constat 1 a) : le contrôle n'a peut-être pas regardé ; jamais « pourra être retirée du code ».
    ['sans-constat', `Explication du 01/10/2026 : le contrôle n’a pas retrouvé ce constat à cette passe (championnat sans match dans les 30 derniers jours, match sorti de la fenêtre, ou corrigé). À retirer du code seulement après avoir vérifié que c’est corrigé. Raison notée : ${E5.raison}`]
  ]);
  assert.ok(texteDe(gris).includes('Σ 1 constat(s) expliqué(s) : ni orange ni rouge, pas comptés dans les constats du tableau.'));
  assert.equal(avecClasses(gris, 'cq__liste', 'cq__expliques'), 1, 'la liste grise');
  // Jamais une couleur d'alerte dans la section grise : ni puce, ni bloc d'échec, ni tableau.
  assert.doesNotMatch(gris, /cm-chip|cq__echec|<table|is-danger|is-warning/);
  // 2. Le constat expliqué n'est pas parmi les contrôles en échec, ni compté dans le tableau.
  const echecs = section(html, ECHECS, EXPLIQUES);
  assert.ok(!echecs.includes(x.texte), 'le constat expliqué n’est pas parmi les échecs');
  assert.ok(!texteDe(echecs).includes('Score différent de football-data'), 'son contrôle n’est plus en échec');
  assert.equal(texte.split(x.texte).length - 1, 1, 'le texte du constat une fois, dans la section grise');
  const tous = sansCommentaires(html).split(TOUS)[1].split('</table>')[0];
  const ligne = tous.split(/<tr\b/).slice(1).map((r) => texteDe(`<tr${r}`)).find((r) => r.startsWith('Score différent de football-data '));
  assert.ok(ligne, 'la ligne du contrôle au tableau');
  assert.ok(ligne.endsWith(' Vert Aucun score différent de football-data sans explication. 1 constat déjà expliqué, montré à part. 0'), ligne);
  // 3. Les couleurs : celles du serveur, le constat expliqué ne compte pas.
  const comptes = U.compter(p.controles);
  assert.deepEqual([comptes.vert, comptes.orange, comptes.rouge, comptes['non-fait']], [p.compte.vert, p.compte.orange, p.compte.rouge, p.compte.nonFait], 'écran = serveur');
  assert.equal(avecClasses(html, 'cm-chip', 'is-danger'), comptes.rouge * 2 + p.historique.filter((h) => h.feu === 'rouge').length);
  assert.equal(avecClasses(html, 'cm-chip', 'is-warning'), comptes.orange * 2);
  assert.doesNotMatch(html, /vbadge|is-value/);
  // Les contrôles dont l'explication ne tient plus (E2, E6) restent en orange, avec leur constat, parmi les échecs.
  for (const e of [E2, E6]) {
    const c = p.controles.find((k) => k.cle === e.controle);
    assert.ok(['orange', 'rouge'].includes(c.statutLe), `${e.controle} : ${c.statutLe}`);
    assert.ok(texteDe(echecs).includes(c.libelle), `${e.controle} : parmi les échecs`);
  }
});

test('la carte, une passe sans constat expliqué, jamais contrôlée, ou le serveur en panne : la section reste, et dit pourquoi elle est vide', options, async () => {
  const vide = structuredClone(serveur.route.corps);
  for (const c of vide.controles) delete c.expliques;
  vide.notes.expliques = structuredClone(RIEN);
  const sans = await carte({ code: 200, corps: vide });
  assert.deepEqual(sans.avertissements, []);
  const gris = section(sans.html, EXPLIQUES, TOUS);
  assert.deepEqual(lignesExpliquees(gris), []);
  assert.deepEqual(lignesDuBilan(gris), []);
  assert.ok(texteDe(gris).endsWith('Aucun constat expliqué à cette passe.'), texteDe(gris).slice(-200));
  assert.ok(!texteDe(gris).includes('Σ'));
  assert.equal(serveur.jamais.corps.etat, 'jamais');
  const jamais = await carte({ code: 200, corps: serveur.jamais.corps });
  assert.deepEqual(jamais.avertissements, []);
  assert.ok(texteDe(section(jamais.html, EXPLIQUES, TOUS)).endsWith('Pas encore de contrôle des données.'));
  const panne = await carte({ code: 500, corps: { error: 'Erreur interne du serveur.' } });
  assert.deepEqual(panne.avertissements, []);
  assert.ok(texteDe(section(panne.html, EXPLIQUES, TOUS)).endsWith('Liste indisponible : contrôle non lu.'));
  assert.deepEqual(rendu.interdits, []);
});

test('la carte : écrite en LF sans BOM ; la section grise n’ajoute ni couleur en dur, ni appel au serveur, ni terme au guide', () => {
  const brut = fs.readFileSync(CARTE);
  assert.notEqual(brut[0], 0xef, 'pas de BOM');
  const vue = brut.toString('utf8');
  assert.equal(compter(vue, /\r/g), 0, 'fins de ligne LF, aucun retour chariot');
  // La section grise et son style.
  assert.equal(compter(vue, /class="cq__liste cq__expliques"/g), 1);
  assert.match(vue, /\.cq__expliques \.cq__item,\n\.cq__expliques \.cq__petit \{\n {2}color: var\(--cm-text-muted\);\n\}/);
  // Son « ? » : un titre et un texte, jamais un terme nouveau du guide.
  const aide = vue.split(EXPLIQUES)[1].split('</h4>')[0];
  assert.match(aide, /<HelpTip\s+titre="Ce qu’est un constat expliqué"\s+texte="[^"]+"\s*\/>/);
  assert.doesNotMatch(aide, /\bterme=/);
  // Toujours une seule lecture : celle de la carte.
  assert.equal(compter(vue, /healthApi\.\w+\(/g), 1);
  assert.match(vue, /healthApi\.checks\(\)/);
});

// ---------------------------------------------------------------- 2e tour (relecture du 01/01/2027)

test('2e tour (T2-B, X14 et M7) : une passe avec des constats expliqués et un bilan sans changé, expiré, sans constat ni non contrôlé — la section grise montre chaque expliqué, sa raison et sa preuve, sans « Mesure » pour une entrée qui n’en a pas', options, async () => {
  const p = serveur.route6.corps;
  assert.equal(serveur.route6.code, 200);
  assert.equal(p.etat, 'pret');
  assert.deepEqual(p.notes.expliques, { enVigueur: 2, appliquees: 2, changees: [], expirees: [], sansConstat: [], nonControlees: [] }, 'le bilan : rien d’autre que les deux appliquées');
  const zeros = p.controles.find((c) => c.cle === 'zeros-non-releves');
  // Les deux expliqués, dans l'ordre où le contrôle les trouve (pas celui du tableau) : comparés sans l'ordre.
  assert.deepEqual(zeros.expliques.map((x) => x.id).sort(), serveur.liste6.map((e) => e.cle).sort());
  const entreeDe = (x) => serveur.liste6.find((e) => e.cle === x.id);
  assert.ok(serveur.liste6.every((e) => !('mesure' in e)), 'des entrées sans mesure');
  const { html, avertissements } = await carte({ code: 200, corps: p });
  assert.deepEqual(avertissements, [], 'aucun avertissement de Vue');
  assert.deepEqual(rendu.interdits, [], 'aucune autre lecture que la route de la carte');
  const gris = section(html, EXPLIQUES, TOUS);
  // Chaque expliqué : son contrôle, son texte, sa sorte, la date de l'explication, la raison, la preuve, son âge ; pas de mesure.
  assert.deepEqual(
    lignesExpliquees(gris),
    zeros.expliques.map((x) => `${zeros.libelle} — ${x.texte} Match arrêté — expliqué le 01/10/2026 : ${entreeDe(x).raison} Preuve : ${entreeDe(x).preuve} Vu depuis le ${U.quand(x.trouveLe)}.`)
  );
  assert.ok(!texteDe(gris).includes('Mesure'), 'sans « Mesure »');
  assert.deepEqual(lignesDuBilan(gris), [], 'aucune ligne de bilan');
  assert.ok(texteDe(gris).includes('Σ 2 constat(s) expliqué(s) : ni orange ni rouge, pas comptés dans les constats du tableau.'));
  assert.ok(!texteDe(gris).includes('Aucun constat expliqué à cette passe.'));
  assert.equal(avecClasses(gris, 'cq__liste', 'cq__expliques'), 1, 'la liste grise');
  assert.doesNotMatch(gris, /cm-chip|cq__echec|<table|is-danger|is-warning/);
  // Au tableau, la ligne du contrôle dit ses quinze constats à regarder, puis les deux expliqués.
  const tous = sansCommentaires(html).split(TOUS)[1].split('</table>')[0];
  const ligne = tous.split(/<tr\b/).slice(1).map((r) => texteDe(`<tr${r}`)).find((r) => r.startsWith(`${zeros.libelle} `));
  assert.ok(ligne, 'la ligne du contrôle au tableau');
  assert.ok(ligne.endsWith(` ${zeros.constat} 15`), ligne.slice(-200));
  assert.ok(zeros.constat.endsWith(' 2 constats déjà expliqués, montrés à part.'), zeros.constat.slice(-80));
});

test('2e tour (constat 1 b) : une passe dont la fenêtre ne se lit pas — les entrées de la liste sont « non contrôlées », à part, sans orange, avec leur date et leur raison ; jamais « sans constat » ni « pourra être retirée du code »', options, async () => {
  const p = serveur.route8.corps;
  assert.equal(serveur.route8.code, 200);
  assert.equal(p.etat, 'pret');
  const { html, texte, avertissements } = await carte({ code: 200, corps: p });
  assert.deepEqual(avertissements, [], 'aucun avertissement de Vue');
  assert.deepEqual(rendu.interdits, []);
  const gris = section(html, EXPLIQUES, TOUS);
  assert.deepEqual(lignesExpliquees(gris), []);
  assert.deepEqual(
    lignesDuBilan(gris),
    p.notes.expliques.nonControlees.map((e) => ['non-controlee', `Explication du 31/12/2026 : contrôle en panne ou pas fait à cette passe, on ne sait pas. Raison notée : ${e.raison}`])
  );
  assert.equal(lignesDuBilan(gris).length, 3, 'les trois entrées du code');
  assert.ok(lignesDuBilan(gris)[0][1].endsWith('le classement officiel le compte déjà.'), lignesDuBilan(gris)[0][1].slice(-80));
  assert.ok(!texteDe(gris).includes('Σ'));
  assert.ok(!texte.includes('pourra être retirée du code'));
  assert.ok(!texte.includes('sans constat à cette passe'));
  assert.doesNotMatch(gris, /cm-chip|cq__echec|<table|is-danger|is-warning/, 'aucune couleur d’alerte dans la section grise');
});

test('2e tour : plus jamais la phrase « l’entrée pourra être retirée du code » dans la carte', () => {
  const vue = fs.readFileSync(CARTE, 'utf8');
  assert.ok(!vue.includes('pourra être retirée du code'));
  assert.equal(compter(vue, /etat: 'non-controlee'/g), 1);
  assert.equal(compter(vue, /À retirer du code seulement après avoir vérifié que c’est corrigé\./g), 1);
});
