import { defineStore } from 'pinia';
import { matchAiAnalysisApi } from '@/services/matchAiAnalysisApi.js';

export const useMatchAiAnalysisStore = defineStore('matchAiAnalysis', {
  state: () => ({
    // Les analyses OUVERTES (page d'un match, analyse lancée) : matchId -> entry | null. Les pages l'affichent telle quelle :
    // jamais autre chose qu'une réponse du serveur.
    byMatchId: {},
    // Lot V2a de la vitesse (29/12/2026) : le badge « IA » des listes (Matchs, Historique moteur) — matchId -> true pour chaque
    // match qui a une analyse, lu par GET /match-ai-analysis/ids (les seuls identifiants). Avant : toutes les analyses
    // (fetchAll ; le fichier fait 167 Mo) pour ce seul oui/non.
    avecAnalyse: {},
    // La liste demandée au moins une fois : le rafraîchissement la redemande (useDataAutoRefresh), même si la première
    // lecture a échoué (serveur pas encore prêt, ancien serveur sans /ids).
    idsDemandes: false,
    loading: false,
    running: false,
    connected: false // Claude Code (headless) connecté sur ce poste — cf. claudeCodeClient.js
  }),
  actions: {
    async fetchStatus() {
      const { connected } = await matchAiAnalysisApi.getStatus();
      this.connected = connected;
      return connected;
    },
    // Un seul appel pour les badges de TOUS les matchs déjà analysés, plutôt qu'un fetchForMatch par match visible.
    // Une lecture ratée ou sans liste ne change rien : les badges déjà lus restent, aucun n'est inventé.
    async fetchIds() {
      this.idsDemandes = true;
      this.loading = true;
      try {
        const { matchIds } = await matchAiAnalysisApi.ids();
        if (!Array.isArray(matchIds)) throw new Error('liste des analyses illisible');
        const avecAnalyse = Object.fromEntries(matchIds.map((id) => [id, true]));
        // Une analyse ouverte ou lancée depuis la lecture de la liste garde son badge.
        for (const [id, entry] of Object.entries(this.byMatchId)) if (entry) avecAnalyse[id] = true;
        this.avecAnalyse = avecAnalyse;
        return matchIds;
      } finally {
        this.loading = false;
      }
    },
    async fetchForMatch(matchId) {
      this.loading = true;
      try {
        const { entry } = await matchAiAnalysisApi.getForMatch(matchId);
        this.byMatchId = { ...this.byMatchId, [matchId]: entry };
        if (entry) this.avecAnalyse = { ...this.avecAnalyse, [matchId]: true };
        return entry;
      } finally {
        this.loading = false;
      }
    },
    // Lot V2a de la vitesse (29/12/2026) : la page Matchs ne remplit plus byMatchId ; le bouton « Lancer l'analyse IA » d'une
    // page de match peut donc paraître avant que la lecture de SON analyse ait répondu. Le lancement attend alors cette
    // lecture, et ne relance jamais par-dessus une analyse déjà faite (l'appel coûte du quota Claude et remplacerait celle
    // de la passe) : il la rend telle quelle.
    async runPreMatch(matchId, payload) {
      this.running = true;
      try {
        if (!(matchId in this.byMatchId)) {
          const deja = await this.fetchForMatch(matchId);
          if (deja) return deja;
        }
        const entry = await matchAiAnalysisApi.runPreMatch(matchId, payload);
        this.byMatchId = { ...this.byMatchId, [matchId]: entry };
        if (entry) this.avecAnalyse = { ...this.avecAnalyse, [matchId]: true };
        return entry;
      } finally {
        this.running = false;
      }
    },
    async runPostMatch(matchId) {
      this.running = true;
      try {
        const entry = await matchAiAnalysisApi.runPostMatch(matchId);
        this.byMatchId = { ...this.byMatchId, [matchId]: entry };
        if (entry) this.avecAnalyse = { ...this.avecAnalyse, [matchId]: true };
        return entry;
      } finally {
        this.running = false;
      }
    }
  }
});
