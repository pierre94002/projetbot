/**
 * Lot C-1 du branchement 365Scores (03/12/2026), conception C-E1 § 5.1 et annexe G.5 (point 1) : LES 72 COMPÉTITIONS SUIVIES.
 *
 * Une ligne par compétition du magasin :
 *  - `league` : son nom au magasin (il remplit la colonne `league` de la rangée E1, § 5.1) ;
 *  - `id365`, `ids365` : son identifiant 365Scores, et tous ses identifiants (la Ligue des champions et la Ligue Europa ont
 *    aussi celui de leurs qualifications : 332 et 596). Les 73 identifiants de TABLE_COMPETITIONS (scores365Odds.js),
 *    plus la Russie (89 : 365Scores publie ses matchs, Bet365 ne les cote pas) ;
 *  - `slugEspn`, `idEspn`, `qualif`, `finEspn` : pris dans ESPN_ODDS_SLUGS (espnOdds.js), à l'identique ; `qualif` porte
 *    les tours de qualification européens chez ESPN (19874, 19887, 20221), que la porte ESPN doit lire aussi ;
 *  - `controleEspn` : la colonne « contrôle ESPN » de tableau-competitions.md — 53 « oui », 19 « non ». Une compétition
 *    est contrôlée si ESPN la publie ENCORE : Irlande, Israël, Roumanie et Suisse sont « non » (ESPN a cessé, `finEspn`).
 *
 * Les lignes sont écrites par un outil (scratchpad, source-365/travail-C0-C1/generer-competitions365.mjs) qui lit les trois
 * sources ; competitions365.test.mjs les compare aux deux modules à chaque passage.
 *
 * Module pur : aucun import, aucun réseau, aucun fichier, aucune base.
 */

const TABLE = [
  { league: 'EPL', ids365: [7], slugEspn: 'eng.1', idEspn: '700', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Championship', ids365: [1], slugEspn: 'eng.2', idEspn: '3914', qualif: null, finEspn: null, controleEspn: true },
  { league: 'League 1', ids365: [2], slugEspn: 'eng.3', idEspn: '3915', qualif: null, finEspn: null, controleEspn: true },
  { league: 'League 2', ids365: [3], slugEspn: 'eng.4', idEspn: '3916', qualif: null, finEspn: null, controleEspn: true },
  { league: 'EFL Cup', ids365: [9], slugEspn: 'eng.league_cup', idEspn: '3920', qualif: null, finEspn: null, controleEspn: true },
  { league: 'La Liga - Spain', ids365: [11], slugEspn: 'esp.1', idEspn: '740', qualif: null, finEspn: null, controleEspn: true },
  { league: 'La Liga 2 - Spain', ids365: [12], slugEspn: 'esp.2', idEspn: '3921', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Serie A - Italy', ids365: [17], slugEspn: 'ita.1', idEspn: '730', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Serie B - Italy', ids365: [18], slugEspn: 'ita.2', idEspn: '3931', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Bundesliga - Germany', ids365: [25], slugEspn: 'ger.1', idEspn: '720', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Bundesliga 2 - Germany', ids365: [26], slugEspn: 'ger.2', idEspn: '3927', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Ligue 1 - France', ids365: [35], slugEspn: 'fra.1', idEspn: '710', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Ligue 2 - France', ids365: [36], slugEspn: 'fra.2', idEspn: '3926', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Premier League - Russia', ids365: [89], slugEspn: 'rus.1', idEspn: '3939', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Super League - China', ids365: [150], slugEspn: 'chn.1', idEspn: '8376', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Premiership - Scotland', ids365: [61], slugEspn: 'sco.1', idEspn: '735', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Super League - Greece', ids365: [84], slugEspn: 'gre.1', idEspn: '3955', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Turkey Super League', ids365: [78], slugEspn: 'tur.1', idEspn: '3946', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Primeira Liga - Portugal', ids365: [73], slugEspn: 'por.1', idEspn: '715', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Belgium First Div', ids365: [98], slugEspn: 'bel.1', idEspn: '3901', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Dutch Eredivisie', ids365: [57], slugEspn: 'ned.1', idEspn: '725', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Ekstraklasa - Poland', ids365: [153], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Austrian Football Bundesliga', ids365: [111], slugEspn: 'aut.1', idEspn: '3907', qualif: null, finEspn: null, controleEspn: true },
  { league: 'HNL - Croatia', ids365: [158], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'First League - Czechia', ids365: [117], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Denmark Superliga', ids365: [119], slugEspn: 'den.1', idEspn: '3913', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Veikkausliiga - Finland', ids365: [126], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Besta deildin - Iceland', ids365: [143], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'League of Ireland', ids365: [68], slugEspn: 'irl.1', idEspn: '3930', qualif: null, finEspn: '2025-11-30', controleEspn: false },
  { league: "Ligat ha'Al - Israel", ids365: [42], slugEspn: 'isr.1', idEspn: '10750', qualif: null, finEspn: '2025-06-30', controleEspn: false },
  { league: 'Virsliga - Latvia', ids365: [165], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Eliteserien - Norway', ids365: [131], slugEspn: 'nor.1', idEspn: '3960', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Superliga - Romania', ids365: [136], slugEspn: 'rou.1', idEspn: '10747', qualif: null, finEspn: '2025-09-30', controleEspn: false },
  { league: 'Super Liga - Serbia', ids365: [628], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Swiss Superleague', ids365: [95], slugEspn: 'sui.1', idEspn: '3944', qualif: null, finEspn: '2025-09-30', controleEspn: false },
  { league: 'Nike Liga - Slovakia', ids365: [145], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Allsvenskan - Sweden', ids365: [122], slugEspn: 'swe.1', idEspn: '3945', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Primera División - Argentina', ids365: [72], slugEspn: 'arg.1', idEspn: '745', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Primera División - Bolivia', ids365: [5055], slugEspn: 'bol.1', idEspn: '620', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Brazil Série A', ids365: [113], slugEspn: 'bra.1', idEspn: '630', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Canadian Premier League', ids365: [5620], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Primera División - Chile', ids365: [135], slugEspn: 'chi.1', idEspn: '640', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Primera A - Colombia', ids365: [620], slugEspn: 'col.1', idEspn: '650', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Serie A - Ecuador', ids365: [5062], slugEspn: 'ecu.1', idEspn: '660', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Liga MX', ids365: [141], slugEspn: 'mex.1', idEspn: '760', qualif: null, finEspn: null, controleEspn: true },
  { league: 'División Profesional - Paraguay', ids365: [621], slugEspn: 'par.1', idEspn: '3934', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Liga 1 - Peru', ids365: [583], slugEspn: 'per.1', idEspn: '670', qualif: null, finEspn: null, controleEspn: true },
  { league: 'MLS', ids365: [104], slugEspn: 'usa.1', idEspn: '770', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Primera División - Venezuela', ids365: [634], slugEspn: 'ven.1', idEspn: '3949', qualif: null, finEspn: null, controleEspn: true },
  { league: 'FA Cup - England', ids365: [8], slugEspn: 'eng.fa', idEspn: '3918', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Copa del Rey - Spain', ids365: [13], slugEspn: 'esp.copa_del_rey', idEspn: '3951', qualif: null, finEspn: null, controleEspn: true },
  { league: 'DFB Pokal - Germany', ids365: [28], slugEspn: 'ger.dfb_pokal', idEspn: '3954', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Coppa Italia - Italy', ids365: [20], slugEspn: 'ita.coppa_italia', idEspn: '3956', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Coupe de France', ids365: [37], slugEspn: 'fra.coupe_de_france', idEspn: '3952', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Taça de Portugal', ids365: [75], slugEspn: 'por.taca.portugal', idEspn: '20922', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Taça da Liga - Portugal', ids365: [76], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'KNVB Cup - Netherlands', ids365: [59], slugEspn: 'ned.cup', idEspn: '3957', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Türkiye Kupası', ids365: [80], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Copa do Brasil', ids365: [115], slugEspn: 'bra.copa_do_brazil', idEspn: '8306', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Copa Argentina', ids365: [640], slugEspn: 'arg.copa', idEspn: '8107', qualif: null, finEspn: null, controleEspn: true },
  { league: 'US Open Cup', ids365: [348], slugEspn: 'usa.open', idEspn: '5337', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Copa Libertadores', ids365: [102], slugEspn: 'conmebol.libertadores', idEspn: '783', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Copa Sudamericana', ids365: [389], slugEspn: 'conmebol.sudamericana', idEspn: '5454', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Leagues Cup', ids365: [7242], slugEspn: 'concacaf.leagues.cup', idEspn: '19425', qualif: null, finEspn: null, controleEspn: true },
  { league: 'UEFA Champions League', ids365: [572, 332], slugEspn: 'uefa.champions', idEspn: '775', qualif: { slug: 'uefa.champions_qual', id: '19874' }, finEspn: null, controleEspn: true },
  { league: 'UEFA Europa League', ids365: [573, 596], slugEspn: 'uefa.europa', idEspn: '776', qualif: { slug: 'uefa.europa_qual', id: '19887' }, finEspn: null, controleEspn: true },
  { league: 'UEFA Europa Conference League', ids365: [7685], slugEspn: 'uefa.europa.conf', idEspn: '20296', qualif: { slug: 'uefa.europa.conf_qual', id: '20221' }, finEspn: null, controleEspn: true },
  { league: 'Copa Chile', ids365: [593], slugEspn: 'chi.copa_chi', idEspn: '8312', qualif: null, finEspn: null, controleEspn: true },
  { league: 'Canadian Championship', ids365: [6246], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Coupe de Grèce', ids365: [87], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Coupe de Belgique', ids365: [100], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false },
  { league: 'Coupe de Chine', ids365: [5510], slugEspn: null, idEspn: null, qualif: null, finEspn: null, controleEspn: false }
];

const geler = (l) =>
  Object.freeze({
    league: l.league,
    id365: l.ids365[0],
    ids365: Object.freeze([...l.ids365]),
    slugEspn: l.slugEspn,
    idEspn: l.idEspn,
    qualif: l.qualif ? Object.freeze({ ...l.qualif }) : null,
    finEspn: l.finEspn,
    controleEspn: l.controleEspn
  });

/** Les 72 lignes, gelées, dans l'ordre de tableau-competitions.md. */
export const COMPETITIONS_365 = Object.freeze(TABLE.map(geler));

const PAR_ID_365 = new Map(COMPETITIONS_365.flatMap((c) => c.ids365.map((id) => [id, c])));
const PAR_LEAGUE = new Map(COMPETITIONS_365.map((c) => [c.league, c]));
const PAR_LIGUE_ESPN = new Map(COMPETITIONS_365.flatMap((c) => [...(c.idEspn ? [[c.idEspn, c]] : []), ...(c.qualif ? [[c.qualif.id, c]] : [])]));

/** Un identifiant entier positif (nombre ou texte de chiffres), sinon null : « 7a », « 07 », 7.5, 0 ne sont pas des identifiants. */
const entier = (v) => {
  const s = typeof v === 'number' ? (Number.isSafeInteger(v) ? String(v) : '') : String(v ?? '').trim();
  return /^[1-9]\d{0,11}$/.test(s) ? Number(s) : null;
};

/** La compétition d'un identifiant de compétition 365Scores (`competitionId` d'un match), ou null hors des 72. */
export function competitionDe365(id) {
  const n = entier(id);
  return n === null ? null : PAR_ID_365.get(n) ?? null;
}

/** La ligne d'une compétition du magasin (`league`), ou null. */
export function competitionDuMagasin(league) {
  return PAR_LEAGUE.get(String(league ?? '')) ?? null;
}

/** La compétition d'un identifiant de ligue ESPN (uid « ~l:NNN », qualifications européennes comprises), ou null. */
export function competitionDeLigueEspn(ligueId) {
  const n = entier(ligueId);
  return n === null ? null : PAR_LIGUE_ESPN.get(String(n)) ?? null;
}
