---
description: "Task list — Actions physiques associées aux pomodoros"
---

# Tasks: Actions physiques associées aux pomodoros

**Input**: Design documents from `specs/001-pomodoro-actions/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: AUCUNE tâche de test générée — le repo n'a pas de framework de test et la spec ne demande pas de TDD. Vérification = `npm run build` (type-check `tsc -noEmit`) + test manuel dans Obsidian (quickstart.md).

**Organization**: Tâches groupées par user story. Modèle : actions **de pause**, boucle annonce (fin pomodoro) → confirmation (fin pause / switch-to-work). On compte uniquement les actions faites.

## Format: `[ID] [P?] [Story] Description`

- **[P]** : parallélisable (fichiers différents, pas de dépendance bloquante).
- **[Story]** : US1..US4. Phases Setup/Foundational/Polish : sans label.

## Path Conventions

Plugin Obsidian, structure `src/` plate existante. Imports relatifs à `src/` (pas de `./`), style Prettier (4 espaces, pas de semicolons, single quotes). Fichiers de données créés dans le coffre, hors repo.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Baseline de build avant modifications.

- [X] T001 Vérifier la baseline : `npm install` puis `npm run dev` compilent le plugin sans erreur (et `npm run build` passe `tsc -noEmit`) avant toute modification.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infrastructure partagée par toutes les user stories. **Aucune story ne peut commencer avant.**

**⚠️ CRITICAL**: à compléter avant les phases user stories.

- [X] T002 [P] Ajouter les champs `enableActions: boolean` (défaut `false`), `actionsFolder: string` (défaut `'Pomodoro'`) et `cyclePosition: number` (défaut `0`) à l'interface `Settings` et à `DEFAULT_SETTINGS` dans `src/Settings.ts`.
- [X] T003 Ajouter dans `PomodoroSettings.display()` (`src/Settings.ts`) un toggle « Enable pomodoro actions » lié à `enableActions` et un champ texte « Actions folder » lié à `actionsFolder` ; NE PAS rendre de contrôle pour `cyclePosition`.
- [X] T004 [P] Créer `src/actionUtils.ts` avec les fonctions pures `advance(p: number, cycleLength: number): number` (`(p % L) + 1`), `clampPosition(p: number, cycleLength: number): number`, et `csvEscape(field: string): string` (RFC 4180).
- [X] T005 [P] Créer `src/ActionStore.ts` : types `ActionDef` (`id`, `label`, `pauses: number[]`) et `ActionSet` (`cycleLength`, `actions`), méthode `load(): Promise<ActionSet>` (lecture `<actionsFolder>/actions.json` via `Vault`, parse tolérant : `cycleLength` défaut 16, ignore actions sans `label` et numéros hors `[1..cycleLength]`) et `byPause(set, pos): ActionDef[]`. Conforme à `contracts/actions-json.md`.
- [X] T006 [P] Créer `src/ActionLog.ts` : type `LogResult` (`id`, `label`, `done`), méthode `append(pausePos: number, results: LogResult[]): Promise<void>` (crée le fichier + en-tête `date,time,pause_pos,action_id,action_label,done` si absent, une ligne par résultat, `done` = `yes`/`no`, échappement via `csvEscape`) et `totals(): Promise<Record<string, number>>` (compte `done=yes` par `action_id`). Conforme à `contracts/pomodoro-log-csv.md`.
- [X] T007 Créer le squelette `src/PomodoroActions.ts` : `constructor(plugin)`, champ `pending: { pos: number; actions: ActionDef[] } | null`, méthodes `cancelPending(): void`, `destroy(): void`, et stub `onSegmentEnd(endedMode: 'WORK' | 'BREAK'): Promise<void>`. Instancie un `ActionStore` et un `ActionLog`.
- [X] T008 Câbler `src/main.ts` : déclarer `public actions?: PomodoroActions`, l'instancier (`this.actions = new PomodoroActions(this)`) dans `onload()` après les settings, et appeler `this.actions?.destroy()` dans `onunload()`.

**Checkpoint**: réglages, stockage, utilitaires et squelette d'orchestration en place — les user stories peuvent commencer.

---

## Phase 3: User Story 1 - Annoncer puis confirmer une action de pause (Priority: P1) 🎯 MVP

**Goal**: À la fin d'un pomodoro, annoncer l'action de la pause ; à la fin de la pause (ou switch-to-work), demander oui/non et journaliser.

**Independent Test**: avec une action assignée à la pause 1, laisser un pomodoro se terminer (annonce visible) puis la pause se terminer (modale oui/non), et vérifier qu'une ligne est écrite dans `pomodoro-log.csv` pour « oui » comme pour « non ».

### Implementation for User Story 1

- [X] T009 [P] [US1] Créer `src/ActionConfirmModal.ts` (`extends Modal`) : titre court (ex. « Pause N — action faite ? »), une ligne par action (`label` + choix oui/non), bouton « Valider » ; `open(): Promise<LogResult[]>` qui résout au clic Valider ; fermeture (Échap/croix/clic extérieur) ⇒ résout avec tous `done=false`. Conforme à `contracts/pomodoro-actions-api.md`.
- [X] T010 [US1] Implémenter la branche `onSegmentEnd('WORK')` dans `src/PomodoroActions.ts` : retour si `!enableActions` ou `settings.breakLen === 0` ; sinon `cyclePosition = advance(cyclePosition, cycleLength)` persisté via `updateSettings({ cyclePosition })` ; `set = await store.load()` ; `acts = store.byPause(set, cyclePosition)` ; si `acts.length > 0` → afficher une `Notice` d'annonce listant les libellés et mémoriser `this.pending = { pos: cyclePosition, actions: acts }`.
- [X] T011 [US1] Implémenter la branche `onSegmentEnd('BREAK')` dans `src/PomodoroActions.ts` : si `this.pending?.actions.length` → `results = await new ActionConfirmModal(app, pending.actions).open()` puis `await log.append(pending.pos, results)` ; dans tous les cas `this.pending = null`.
- [X] T012 [US1] Accrocher `src/Timer.ts` `timeup()` : capturer `const endedMode = state.mode` AVANT `endSession`, puis après le bloc `this.update(...)` appeler `this.plugin.actions?.onSegmentEnd(endedMode)` (fire-and-forget, comme `processLog`).
- [X] T013 [US1] Accrocher `src/Timer.ts` `toggleMode()` : capturer le mode courant avant `endSession`, et après l'`update` appeler `this.plugin.actions?.onSegmentEnd(endedMode)`. S'assurer qu'un même événement ne déclenche qu'un seul appel (ne PAS appeler depuis `endSession`).
- [X] T014 [US1] Accrocher `src/Timer.ts` `reset()` : appeler `this.plugin.actions?.cancelPending()` (abandon de la confirmation en attente, FR-014).
- [X] T015 [P] [US1] Ajouter dans `styles.css` les styles de la modale (lignes d'action, boutons oui/non, bouton Valider) cohérents avec le thème Obsidian.

**Checkpoint**: la boucle annonce → confirmation → écriture CSV fonctionne de bout en bout. **MVP livrable.**

---

## Phase 4: User Story 2 - Progression et reset du cycle de 16 (Priority: P1)

**Goal**: La position 1→16 avance uniquement aux pomodoros de travail, se réinitialise après 16, survit au redémarrage, et n'est pas affectée par la fin d'une pause.

**Independent Test**: enchaîner des pomodoros et vérifier 1→2→…→16→1 ; fermer/rouvrir Obsidian au milieu et vérifier la reprise ; vérifier qu'une fin de pause ou un switch-to-work n'incrémente pas la position.

### Implementation for User Story 2

- [X] T016 [US2] Au démarrage de `PomodoroActions` (constructeur ou première utilisation), lire `cyclePosition` depuis les settings et appliquer `clampPosition(cyclePosition, cycleLength)` (corrige une position au-delà d'un `cycleLength` réduit) ; persister si modifié.
- [X] T017 [US2] Confirmer que l'avance de position (T010) est bien persistée via le store de settings (`saveData`) et restaurée au chargement — vérifier qu'aucun autre chemin ne réinitialise `cyclePosition` involontairement (notamment `setupTimer`).
- [X] T018 [US2] Garantir que seule la branche `WORK` de `onSegmentEnd` modifie `cyclePosition` (la branche `BREAK` ne touche jamais la position) — ajouter un commentaire d'invariant et vérifier le code des deux branches.

**Checkpoint**: la position est correcte, persistante et bornée ; US1 + US2 fonctionnent ensemble.

---

## Phase 5: User Story 3 - Maintenir la base d'actions (Priority: P2)

**Goal**: La base d'actions est éditable hors-code (par un LLM/l'utilisateur), avec création automatique et dégradation gracieuse.

**Independent Test**: supprimer/renommer `actions.json` → vérifier la recréation vide + Notice ; mettre un JSON invalide → vérifier Notice d'erreur sans blocage et sans écrasement ; ajouter une action et vérifier sa prise en compte à la pause suivante.

### Implementation for User Story 3

- [X] T019 [US3] Dans `src/ActionStore.ts`, créer le dossier `actionsFolder` s'il n'existe pas (`Vault.createFolder`, en ignorant l'erreur « existe déjà ») avant toute lecture/écriture.
- [X] T020 [US3] Dans `ActionStore.load()`, si `actions.json` est absent : créer `{ "cycleLength": 16, "actions": {} }` et afficher une `Notice` indiquant le chemin à remplir (D7).
- [X] T021 [US3] Dans `ActionStore.load()`, si le JSON est invalide ou de structure inattendue : retourner une base vide (`cycleLength=16`, `actions={}`), afficher une `Notice` d'erreur non bloquante, et NE PAS réécrire/écraser le fichier existant (FR-012).

**Checkpoint**: la base d'actions vit indépendamment du code, robuste aux erreurs d'édition.

---

## Phase 6: User Story 4 - Consulter les totaux par action (Priority: P3)

**Goal**: Voir le total d'actions faites par action depuis l'historique.

**Independent Test**: avec un CSV contenant plusieurs `yes`/`no`, lancer la commande et vérifier que la Notice affiche le total des `yes` par action (les `no` exclus).

### Implementation for User Story 4

- [X] T022 [US4] Ajouter dans `src/main.ts` une commande `id: 'show-action-totals'`, `name: 'Pomodoro Actions: show totals'` qui appelle `this.actions` → `ActionLog.totals()` et affiche le résultat (libellés + compte) dans une `Notice`. Aucun comptage de pomodoros.

**Checkpoint**: toutes les user stories sont fonctionnelles indépendamment.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: finitions transverses.

- [X] T023 Exécuter `npm run build` et corriger toute erreur de type (`tsc -noEmit`).
- [x] T024 Dérouler intégralement le tableau de test de `quickstart.md` dans Obsidian (annonce, confirmation, switch-to-work, fermeture sans réponse, reset pendant pause, reset à 16, persistance au redémarrage, multi-actions, désactivation). Pas de « ça devrait marcher ».
- [X] T025 [P] Vérifier la conformité Prettier des fichiers créés/modifiés (`src/PomodoroActions.ts`, `ActionStore.ts`, `ActionLog.ts`, `ActionConfirmModal.ts`, `actionUtils.ts`, `Timer.ts`, `Settings.ts`, `main.ts`, `styles.css`) : 4 espaces, pas de semicolons, single quotes, imports relatifs à `src/`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** : aucune dépendance.
- **Foundational (Phase 2)** : dépend du Setup — **bloque toutes les user stories**.
- **US1 (Phase 3)** : dépend de Foundational. C'est le MVP.
- **US2 (Phase 4)** : dépend de Foundational ; chevauche US1 (la persistance/clamp consolide le `cyclePosition` utilisé par US1).
- **US3 (Phase 5)** : dépend de Foundational ; affine `ActionStore` (T005). Indépendamment testable.
- **US4 (Phase 6)** : dépend de Foundational (T006 `ActionLog`). Indépendamment testable.
- **Polish (Phase 7)** : après les stories visées.

### Within Each User Story

- Modules (Store/Log/Modal) avant l'orchestration `onSegmentEnd`.
- Orchestration avant l'accroche dans `Timer`.
- Implémentation avant le test manuel.

### Parallel Opportunities

- **Foundational** : T002, T004, T005, T006 sont [P] (fichiers distincts). T003 dépend de T002 ; T007 dépend de T004–T006 ; T008 dépend de T007.
- **US1** : T009 et T015 [P] (modale / styles) en parallèle de la logique ; T010 dépend de T004/T005 ; T011 dépend de T006/T009 ; T012–T014 (mêmes fichier `Timer.ts`) en série.
- **US3 / US4** modifient des fichiers distincts (`ActionStore.ts` / `main.ts`) → parallélisables entre elles une fois Foundational fait.

---

## Parallel Example: Foundational

```text
# Lancer en parallèle (fichiers distincts) :
T002 Champs Settings           → src/Settings.ts (interface + defaults)
T004 Fonctions pures           → src/actionUtils.ts
T005 ActionStore               → src/ActionStore.ts
T006 ActionLog                 → src/ActionLog.ts
# Puis séquentiel : T003 (UI, après T002) → T007 (après T004-T006) → T008 (après T007)
```

---

## Implementation Strategy

### MVP (User Story 1 + position minimale)

1. Phase 1 Setup → Phase 2 Foundational.
2. Phase 3 US1 (la boucle annonce→confirmation→CSV utilise `advance()` pour la position).
3. **STOP & VALIDATE** : test manuel de la boucle dans Obsidian.

### Incrémental

1. Foundational → fondations prêtes.
2. US1 → test → MVP démontrable.
3. US2 → durcit la persistance/clamp de la position.
4. US3 → robustesse de la base d'actions.
5. US4 → totaux.
6. Polish (build + quickstart + Prettier).

---

## Notes

- Pas de framework de test : la validation passe par `tsc` + quickstart manuel.
- `cyclePosition` est de l'état runtime persisté dans `data.json` (pas dans le coffre).
- Ne pas appeler `onSegmentEnd` depuis `endSession` (double-déclenchement) — uniquement depuis `timeup()` et `toggleMode()`.
- Pas de commit/push sans demande explicite (convention projet).
- Commit conseillé après chaque tâche ou groupe logique.
