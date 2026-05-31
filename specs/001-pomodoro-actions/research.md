# Phase 0 — Research & Decisions

Feature: Actions physiques associées aux pomodoros (`001-pomodoro-actions`)

Modèle (issu de `/speckit-clarify`) : **toutes les actions sont des actions de pause**. L'action de position N se fait pendant la pause qui suit le pomodoro N. Boucle en **deux temps** : annonce à la fin du pomodoro, confirmation oui/non à la fin de la pause. On ne compte **que** les actions faites (done=yes), jamais les pomodoros.

---

## D1 — Boucle en deux temps (annonce → confirmation)

**Decision**:
- **Annonce** (fin d'un pomodoro WORK, entrée en pause) : notification informative listant la/les action(s) de la pause qui s'ouvre. Pas de oui/non. S'ajoute à la notification de fin existante de `Timer.notify()`.
- **Confirmation** (fin de la pause) : fenêtre **modale Obsidian** avec un oui/non par action. C'est la seule étape journalisée.

**Rationale**: correspond exactement au comportement décrit par l'utilisateur (« 1ʳᵉ notif à la fin du pomodoro, 2ᵈᵉ après les 5 min de pause ou au switch to work »). La modale est fiable cross-OS (les boutons des notifications système Electron ne le sont pas).

**Alternatives**: confirmation unique au début de pause (rejetée : l'action n'est pas encore faite) ; notification système à boutons (rejetée : fiabilité OS).

---

## D2 — Points d'accroche dans `Timer`

La fin d'une pause survient par **deux voies**, toutes deux passant par `Timer.endSession()` :
1. Écoulement naturel → `Timer.timeup()` → `endSession()`.
2. Bascule manuelle « switch to work » (clic sur le libellé Work/Break dans `TimerViewComponent`) → `Timer.toggleMode()` → `endSession()`.

**Decision**: Capturer le **mode de la session qui se termine** dans `timeup()` ET dans `toggleMode()` (avant `endSession`), puis, après l'`update`, appeler `this.plugin.actions?.onSegmentEnd(endedMode)`.

`PomodoroActions.onSegmentEnd(endedMode)` :
- `endedMode === 'WORK'` (on **entre** en pause) → avancer la position P (persister) ; calculer les actions de la pause P ; si non vide : **annoncer** (Notice) et mémoriser une « pause en attente » `{ pos: P, actions }`.
- `endedMode === 'BREAK'` (on **sort** d'une pause) → s'il existe une pause en attente avec actions : ouvrir la **modale** de confirmation, journaliser, puis vider la pause en attente.

`reset()` (qui ne passe pas par `endSession`) → appeler `this.plugin.actions?.cancelPending()` pour abandonner silencieusement (FR-014).

**Rationale**: `endSession` est le point unifié des deux voies de fin de pause ; mais comme c'est une fonction quasi-pure appelée dans `this.update(...)`, on déclenche l'async (Notice/modale/fichier) depuis `timeup()`/`toggleMode()` après l'update, comme le fait déjà `processLog` (fire-and-forget), sans bloquer la machine d'état.

**Edge**: si `breakLen === 0`, `endSession` garde le mode WORK (pas de pause) → `onSegmentEnd('WORK')` annoncerait sans qu'aucune pause ne suive. On garde alors la feature inerte quand `breakLen === 0` (test explicite).

---

## D3 — Position du cycle

**Decision**: `cyclePosition` (P) = numéro de la **pause courante** = numéro du dernier pomodoro WORK terminé (0 = aucun, sinon 1..cycleLength). Avance uniquement à l'entrée en pause (fin d'un WORK), via `P = (P % cycleLength) + 1`. Persistée dans le `data.json` du plugin. Clamp au chargement si `P > cycleLength`.

**Rationale**: `(P % L) + 1` depuis 0 donne 1..16 puis reset à 1 sans cas particulier. La pause hérite naturellement de P (pas d'incrément en sortie de pause) → FR-008.

---

## D4 — Format et emplacement des données

**Decision**:
- **Définitions** : `<actionsFolder>/actions.json`, indexé par identifiant d'action, chaque action portant `label` et `pauses: number[]` (numéros de pause 1..cycleLength). `cycleLength` à la racine. Plus de distinction work/break.
- **Historique** : `<actionsFolder>/pomodoro-log.csv`, append-only, colonnes `date,time,pause_pos,action_id,action_label,done`. **Pas de colonne `mode`** (toutes les lignes concernent des pauses).
- **Emplacement** : dossier dédié du coffre, réglage `actionsFolder` (défaut `Pomodoro`). Fichiers créés à la demande.

**Rationale**: JSON pour le many-to-many des définitions, CSV append pour la série temporelle (analysable Dataview/tableur). Distinct du `Logger` Markdown (FR-013).

---

## D5 — Identité des actions et agrégation

**Decision**: le CSV consigne `action_id` (clé stable) **et** `action_label`. Les totaux s'agrègent sur `action_id`, en ne comptant que `done == yes`.

**Rationale**: FR-004/FR-011/SC-004 — renommer un libellé ne fragmente pas les totaux ; le libellé garde le CSV lisible.

---

## D6 — Réglages et activation

**Decision**: ajouter à `Settings` :
- `enableActions: boolean` (défaut `false`) — toggle UI (FR-015).
- `actionsFolder: string` (défaut `Pomodoro`) — champ texte.
- `cyclePosition: number` (défaut `0`) — **persisté, non affiché** (état runtime).

Écriture de `cyclePosition` via `updateSettings({ cyclePosition })` (réutilise le store persistant existant).

---

## D7 — Base d'actions initiale

**Decision**: pas d'actions par défaut. Si `actions.json` est absent au premier besoin, le créer **vide mais valide** (`{ "cycleLength": 16, "actions": {} }`) + Notice indiquant où le remplir. Contenu peuplé par l'utilisateur / un LLM (US3).

---

## D8 — Consultation des totaux (US4, P3)

**Decision**: v1 minimale — commande « Pomodoro Actions: show totals » qui lit le CSV, agrège les `done=yes` par `action_id`, et affiche une `Notice`. **Pas** de comptage de pomodoros (retiré). Extensible plus tard (panneau dans `TimerView`).

---

## Récapitulatif des fichiers source

| Fichier | Action | Rôle |
|---------|--------|------|
| `src/PomodoroActions.ts` | nouveau | `onSegmentEnd(mode)`, `cancelPending()`, avance position, annonce, ouverture modale, écriture CSV. |
| `src/ActionStore.ts` | nouveau | Lecture/parse `actions.json`, map `pause → actions[]`, dégradation gracieuse. |
| `src/ActionLog.ts` | nouveau | `append(pos, results)` CSV, `totals()` (agrégation done=yes par id). |
| `src/ActionConfirmModal.ts` | nouveau | `Modal` listant les actions, un oui/non chacune, résout une promesse. |
| `src/Timer.ts` | modif | `timeup()` ET `toggleMode()` délèguent à `plugin.actions?.onSegmentEnd(endedMode)` ; `reset()` appelle `cancelPending()`. |
| `src/Settings.ts` | modif | champs `enableActions`, `actionsFolder`, `cyclePosition` + UI. |
| `src/main.ts` | modif | instancier/exposer/détruire `PomodoroActions`. |
