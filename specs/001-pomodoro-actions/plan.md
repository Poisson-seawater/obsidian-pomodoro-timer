# Implementation Plan: Actions physiques associées aux pomodoros

**Branch**: `001-pomodoro-actions` | **Date**: 2026-05-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-pomodoro-actions/spec.md`

## Summary

Étendre le plugin Pomodoro Timer pour associer une **action physique à chaque pause** (la pause après le pomodoro N porte l'action de position N), en deux temps : (1) à la fin d'un pomodoro de travail, **annoncer** l'action de la pause qui s'ouvre (notification informative, en plus de la notification de fin existante) ; (2) à la fin de la pause — par écoulement du timer **ou** par « switch to work » manuel — afficher une **invite modale** oui/non « action faite ? ». Chaque confirmation (oui, non, ou non-réponse) est consignée dans un CSV append-only. (3) Suivre une position de cycle 1→16 (configurable) qui n'avance qu'aux pomodoros de travail terminés, persistée pour survivre au redémarrage. (4) Dériver du CSV le total d'actions faites par action — **aucun comptage de pomodoros**.

Approche technique : un nouveau module `PomodoroActions` (au niveau de `Timer`/`Logger`/`TaskTracker`), accroché aux **deux** voies de fin de segment — `Timer.timeup()` (naturelle) et `Timer.toggleMode()` (switch manuel) — via `onSegmentEnd(endedMode)` ; `Timer.reset()` annule une confirmation en attente. La confirmation se fait via une **fenêtre modale Obsidian** (fiable cross-OS, contrairement aux boutons des notifications système). Les définitions vivent dans un `actions.json` éditable du coffre (indexé par action, champ `pauses`) ; l'historique dans un `pomodoro-log.csv` du même dossier dédié ; la position du cycle dans le `data.json` interne. La cadence et les durées des pauses ne sont **pas** modifiées (pause longue 5/5/5/15 hors périmètre).

## Technical Context

**Language/Version**: TypeScript 5.2, Svelte 4 (cible es2018/es2021 via esbuild)

**Primary Dependencies**: API Obsidian (`Modal`, `Vault`, `Notice`, `PluginSettingTab`, `Setting`) ; esbuild + esbuild-svelte ; stores Svelte. Aucune nouvelle dépendance npm requise.

**Storage**:
- `<actionsFolder>/actions.json` — définitions (lu/édité hors-code, par un LLM), via `Vault.read`.
- `<actionsFolder>/pomodoro-log.csv` — historique append-only, via `Vault.append`.
- Position du cycle (`cyclePosition`) — persistée dans le `data.json` du plugin via `loadData`/`saveData` (état runtime, non affiché dans l'UI des réglages).

**Testing**: Aucun framework de test dans le repo. Vérification = `npm run build` (type-check `tsc -noEmit`) + test manuel dans Obsidian (voir quickstart.md). Les fonctions de logique pure (avance de position, lookup d'actions, construction de ligne CSV, agrégation) sont isolées pour rester testables si un runner est ajouté plus tard.

**Target Platform**: Obsidian ≥ 0.15.0. Desktop en priorité ; la modale fonctionne aussi sur mobile (contrairement à la notif système Electron, déjà desktop-only dans le code existant).

**Project Type**: Plugin Obsidian — single project, structure `src/` plate existante.

**Performance Goals**: Traitement uniquement à la fin de session (événementiel) → coût négligeable, aucun impact sur les 60 fps du timer. L'agrégation lit l'intégralité du CSV : acceptable à l'échelle perso (quelques milliers de lignes/an) ; agrégation à la demande, pas à chaque tick.

**Constraints**: Hors-ligne, fichiers locaux, aucune requête réseau. Respecter le style Prettier du repo (4 espaces, pas de semicolons, single quotes), imports relatifs à `src/`. Dégradation gracieuse si `actions.json` absent/invalide (le timer reste pleinement utilisable). Ne pas réécrire l'historique en entier (append seul).

**Scale/Scope**: Mono-utilisateur, un coffre. ~4-6 fichiers source touchés/ajoutés. Pas de migration de données existantes.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

La constitution du projet (`.specify/memory/constitution.md`) n'est **pas ratifiée** (template à placeholders) — aucun principe formel à faire respecter. À défaut, on applique les contraintes du `CLAUDE.md` projet/global comme garde-fous :

| Garde-fou (CLAUDE.md) | Conformité du plan |
|------------------------|--------------------|
| Pas d'over-engineering, YAGNI | ✅ Un seul module + une modale ; pas d'abstraction prématurée. Agrégation simple (lecture CSV). |
| Pas de commentaires triviaux | ✅ À respecter à l'implémentation. |
| Tester l'UI avant « fini » | ✅ quickstart.md décrit le test manuel dans Obsidian. |
| Pas de `.md` de doc générés au hasard | ✅ Seuls les artefacts Spec Kit attendus sont créés. |
| Frontière vault ↔ code | ✅ Code dans le repo ; les fichiers de données (`actions.json`, CSV) vivent dans le coffre Obsidian de l'utilisateur, pas dans le repo. |
| Gabriel n'est pas dev | ✅ quickstart simple, commandes concrètes. |

**Verdict : PASS** (aucune violation, pas de complexité à justifier).

## Project Structure

### Documentation (this feature)

```text
specs/001-pomodoro-actions/
├── plan.md              # Ce fichier
├── research.md          # Phase 0 — décisions techniques
├── data-model.md        # Phase 1 — entités, schémas, transitions de position
├── quickstart.md        # Phase 1 — mise en route + test manuel
├── contracts/           # Phase 1 — schémas de fichiers et API du module
│   ├── actions-json.md  #   schéma de actions.json
│   ├── pomodoro-log-csv.md  # schéma du CSV
│   └── pomodoro-actions-api.md  # API interne du module PomodoroActions
└── tasks.md             # Phase 2 (créé par /speckit-tasks, pas ici)
```

### Source Code (repository root)

Structure existante `src/` plate (pas de sous-dossiers models/services). Les fichiers ajoutés/modifiés :

```text
src/
├── main.ts                 # MODIF : instancier PomodoroActions, l'exposer sur le plugin, le détruire au unload
├── Timer.ts                # MODIF : timeup() ET toggleMode() délèguent onSegmentEnd(endedMode) ; reset() → cancelPending()
├── Settings.ts             # MODIF : nouveaux champs (enableActions, actionsFolder, cyclePosition) + UI toggle/chemin
├── PomodoroActions.ts      # NOUVEAU : onSegmentEnd (annonce à l'entrée en pause, confirmation à la sortie), cancelPending
├── ActionStore.ts          # NOUVEAU : lecture/parse de actions.json + lookup (pause → actions), dégradation gracieuse
├── ActionLog.ts            # NOUVEAU : append CSV + agrégation (totaux par action, done=yes)
└── ActionConfirmModal.ts   # NOUVEAU : Modal Obsidian listant les actions avec un oui/non chacune

# Fichiers de données (créés dans le COFFRE de l'utilisateur, hors repo) :
<actionsFolder>/actions.json
<actionsFolder>/pomodoro-log.csv
```

**Structure Decision**: On conserve la structure `src/` plate du plugin (cohérence avec `Timer.ts`, `Logger.ts`, `TaskTracker.ts`). Logique découpée en 3 responsabilités (`ActionStore` = définitions, `ActionLog` = historique/agrégation, `PomodoroActions` = orchestration de la boucle annonce→confirmation) + une vue (`ActionConfirmModal`). Pas de couche d'abstraction supplémentaire. Les données utilisateur restent dans le coffre, jamais dans le repo (frontière vault ↔ code).

## Complexity Tracking

> Aucune violation de Constitution Check — section sans objet.
