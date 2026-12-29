import { defineStore } from 'pinia';
import { predictionsApi } from '@/services/predictionsApi.js';

export const usePredictionsStore = defineStore('predictions', {
  state: () => ({
    entries: [],
    loading: false,
    error: null,
    // Échec du dernier enregistrement d'un scan, affiché dans Mes paris.
    recordError: null,
    // Lot V4 de la vitesse (29/12/2026) : le nombre de pages ouvertes qui montrent le journal (l'historique, la page d'un
    // pronostic) ; aucune : un changement de données oublie le journal au lieu de le re-télécharger (6,8 Mo).
    pagesOuvertes: 0
  }),
  actions: {
    async fetchPredictions() {
      this.loading = true;
      this.error = null;
      try {
        const { entries } = await predictionsApi.list();
        this.entries = entries;
      } catch (error) {
        this.error = error.message;
      } finally {
        this.loading = false;
      }
    },

    // Journaliser les pronostics ne doit jamais bloquer ni faire échouer le
    // scan lui-même — mais un échec s'affiche (`recordError`) : avalé en
    // silence, il a laissé l'historique vide du 20 au 30/09/2026 sans que
    // personne ne le voie. Par paquets : le serveur refuse une requête de plus
    // de 100 Ko (express.json), et un scan d'une semaine en envoie 200 Ko.
    async recordFindings(entries) {
      if (!entries.length) return;
      const TAILLE_PAQUET = 100;
      this.recordError = null;
      try {
        for (let i = 0; i < entries.length; i += TAILLE_PAQUET) {
          await predictionsApi.recordCourt(entries.slice(i, i + TAILLE_PAQUET));
        }
        // Lot V4 de la vitesse (29/12/2026) : le journal n'est plus renvoyé à chaque paquet (6,8 Mo chacun). Une page qui
        // le montre est ouverte : il est relu (GET, avec le masque des buts et les « à vérifier ») ; sinon il est oublié,
        // et la prochaine page qui en a besoin le relira à son montage.
        if (this.pagesOuvertes > 0) await this.fetchPredictions();
        else this.oublier();
      } catch (error) {
        this.recordError = error.message;
      }
    },

    async updateStatus(entryId, status) {
      const updated = await predictionsApi.updateStatus(entryId, status);
      this.entries = this.entries.map((e) => (e.id === entryId ? updated : e));
      return updated;
    },

    // Lot V4 de la vitesse (29/12/2026) : les pages qui montrent le journal se signalent à leur montage et à leur démontage.
    ouvrirUnePage() {
      this.pagesOuvertes += 1;
    },

    fermerUnePage() {
      this.pagesOuvertes = Math.max(0, this.pagesOuvertes - 1);
    },

    oublier() {
      this.entries = [];
    },

    async removeEntry(entryId) {
      await predictionsApi.remove(entryId);
      this.entries = this.entries.filter((e) => e.id !== entryId);
    }
  }
});
