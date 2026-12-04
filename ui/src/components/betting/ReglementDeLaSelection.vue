<script setup>
/**
 * Sous une sélection de Mes paris : comment elle a été réglée (« Réglé sur le score à la 90e… ») ou pourquoi elle attend
 * encore (correctif du règlement, 02/11/2026). La phrase vient toute faite du serveur (`reglement` de GET /api/bets,
 * calculé à la lecture du carnet, jamais écrit) ; rien n'est affiché quand le serveur n'a rien à dire.
 * Lot C-7 du branchement 365Scores (03/12/2026, annexe E.3) : une 2e ligne facultative, `controle.texte` (« Réglé sur le
 * résultat de 365Scores, non contrôlé par ESPN. », ESPN qui contredit après coup…), en couleur d'avertissement avec
 * l'icône « info » ; rien pour un résultat confirmé par ESPN.
 * Reprise 1 : avec deux racines, le rendu côté serveur mettait la classe dynamique avant « reglement-selection » ; les
 * deux classes de la 1re ligne sont donc données ensemble, dans leur ordre d'avant.
 */
import AppIcon from '@/components/common/AppIcon.vue';

defineProps({
  /** { etat: 'regle-a-la-90e' | 'en-attente', code, texte } ou rien. */
  reglement: { type: Object, default: null },
  /** { etat: 'non-controle' | 'divergent' | 'espn-90e' | 'trou-prolongation' | 'corrige', texte } ou rien (lot C-7). */
  controle: { type: Object, default: null }
});
</script>

<template>
  <p v-if="reglement?.texte" :class="['reglement-selection', `is-${reglement.etat}`]" :data-code="reglement.code">
    <AppIcon :name="reglement.etat === 'regle-a-la-90e' ? 'check' : 'info'" :size="11" class="reglement-selection__icone" />
    <span>{{ reglement.texte }}</span>
  </p>
  <p v-if="controle?.texte" class="reglement-selection is-non-controle" :data-controle="controle.etat">
    <AppIcon name="info" :size="11" class="reglement-selection__icone" />
    <span>{{ controle.texte }}</span>
  </p>
</template>

<style scoped>
.reglement-selection {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 2px 0 0;
  font-size: 11px;
  line-height: 1.4;
  color: var(--cm-text-muted);
  white-space: normal;
}

.reglement-selection.is-non-controle {
  color: var(--cm-warning);
}

.reglement-selection__icone {
  flex: none;
  margin-top: 2px;
}
</style>
