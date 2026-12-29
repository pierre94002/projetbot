import { Router } from 'express';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { getMatchResults, postMatchResult } from '../controllers/matchResults.controller.js';
// Lot V4 de la vitesse (29/12/2026) : les seuls résultats des pronostics (l'historique) et ceux d'un match (la page d'un pronostic).
import { getResultatsDesPronostics, getResultatsDuMatch } from '../controllers/matchResultsDesPronostics.controller.js';

const router = Router();

router.get('/', asyncHandler(getMatchResults));
router.get('/des-pronostics', asyncHandler(getResultatsDesPronostics));
router.get('/match/:matchId', asyncHandler(getResultatsDuMatch));
router.post('/', asyncHandler(postMatchResult));

export default router;
