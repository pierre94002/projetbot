/**
 * fusionFactice365.mjs — une fausse fusion des résultats pour fusion365.test.mjs (reprise 1 du lot C-5) : les mêmes
 * arguments que scripts/merge-daily-results.mjs (<match-results.json> <tampon>), mais elle n'écrit RIEN. Elle lit le
 * tampon, attend 200 ms (le temps de voir le drapeau levé), puis rend un bilan ; un « ECHEC » dans les noms la fait échouer.
 */
import fs from 'node:fs';

const [, , , tampon] = process.argv;
const entrees = JSON.parse(fs.readFileSync(tampon, 'utf8'));
await new Promise((r) => setTimeout(r, 200));
if (entrees.some((e) => e?.homeName === 'ECHEC')) {
  console.error('fusion factice en échec (essai)');
  process.exit(1);
}
console.log(JSON.stringify({ created: entrees.length, conflicts: 0, conflictsList: [] }));
