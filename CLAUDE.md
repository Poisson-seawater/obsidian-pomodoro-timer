# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Contexte du fork

Fork personnel du plugin Obsidian **Pomodoro Timer** (`eatgrass/obsidian-pomodoro-timer`). Objectif des modifications de Gabriel : à la fin de chaque pomodoro, afficher l'**action** à effectuer (ex. « 5 push-ups » après le 1er pomodoro, « étirement avant-bras » au 7e), via une notification native Obsidian qui demande de confirmer oui/non si l'action a été faite. Le compte des actions/pomodoros du jour doit être persisté hors `.md` (CSV ou autre). Les actions sont assignées à un numéro de pomodoro (1→16) et aux breaks (tous les 4 pomodoros), avec reset après un cycle de 4×4.

Implications :
- Le point d'ancrage des modifs est le flux **fin de session → notification** (voir `Timer.timeup()` → `Timer.notify()`).
- Le numéro de pomodoro courant n'est **pas** suivi aujourd'hui : `TimerState` ne compte pas les sessions consécutives. Il faudra l'ajouter (state + persistance) pour mapper action ↔ n° de pomodoro et gérer le reset à 16.
- La base d'actions et le compteur de complétions doivent vivre hors du système de log `.md` existant (le `Logger` n'écrit que dans des notes Markdown). Prévoir un fichier dédié (data.json du plugin via `loadData`/`saveData`, ou un CSV dans le vault).

## Commandes

```bash
npm install          # installer les dépendances
npm run dev          # build watch (esbuild, non-minifié, sourcemaps inline)
npm run build        # type-check (tsc -noEmit) + build production minifié → main.js
```

Pas de framework de tests dans ce repo (aucun `test`/`jest`/`vitest`). Vérification = `npm run build` (type-check) + test manuel dans Obsidian.

**Tester dans Obsidian** : le build produit `main.js` à la racine (gitignoré). Pour charger le plugin, `main.js` + `manifest.json` + `styles.css` doivent être dans `<vault>/.obsidian/plugins/pomodoro-timer/`. Lier ce dossier au vault (symlink) puis relancer `npm run dev`, et recharger le plugin dans Obsidian.

## Architecture

Plugin Obsidian en **TypeScript + Svelte 4**, bundlé par esbuild. Les imports utilisent des chemins relatifs à `src/` (baseUrl), pas de `./`. État réactif via les **stores Svelte** (`writable`/`derived`).

### Points d'entrée et objets racine

`main.ts` (`PomodoroTimerPlugin`) instancie au `onload()` quatre objets exposés publiquement et partagés par référence :
- `timer: Timer` — machine d'état du chronomètre, source de vérité du décompte.
- `tasks: Tasks` — collecte/parse les tâches des notes.
- `tracker: TaskTracker` — la tâche actuellement « en focus » (suivie sur `active-leaf-change`), utilisée pour incrémenter le compteur de pomodoros de la tâche.
- `settingTab: PomodoroSettings` — onglet de réglages + store statique des settings.

La vue latérale `TimerView` (Svelte) et la `StatusBar` consomment le store du `Timer`.

### Boucle du timer (`Timer.ts` + `clock.worker.ts`)

Le décompte tourne dans un **Web Worker** (`clock.worker.ts`) pour rester précis même quand l'onglet n'a pas le focus. Le worker poste des ticks ; `Timer.tick()` accumule `elapsed`. Le worker reçoit `lowFps` pour réduire la fréquence (option CPU).

Flux de fin de session — **c'est ici qu'arrivent les modifs d'actions** :
`tick()` détecte `elapsed >= count` → `timeup()` → `processLog(ctx)` (incrémente l'« actual » de la tâche si mode WORK, écrit le log, puis `notify()`) → `endSession()` (bascule WORK↔BREAK, réinitialise) → `start()` si `autostart`.

`Timer.notify()` construit le message de fin. Deux chemins selon `useSystemNotification` : `electron.Notification` (notif système, `click` ouvre le fichier de log) ou `Notice` Obsidian (fragment cliquable). C'est le hook naturel pour afficher l'action et un choix oui/non.

`TimerState` (le state persistant du store) contient `mode`, `elapsed`, `count`, `duration`, `workLen`, `breakLen`, `running`, `inSession`, `autostart`, `startTime`. **Il n'y a pas de compteur de pomodoros consécutifs** — à ajouter pour la feature actions.

### Logging (`Logger.ts`)

`Logger.log(ctx)` résout un fichier `.md` cible selon les settings (`logFile` : `DAILY`/`WEEKLY`/`FILE`/`NONE`, ou note focus si `logFocused`), formate le log (`SIMPLE`/`VERBOSE`/`CUSTOM`) et **append** au fichier. Le format `CUSTOM` passe par Templater si présent. Ce système est dédié au journal Markdown — **ne pas y greffer** le compteur d'actions CSV.

### Tâches et sérialisation (`Tasks.ts`, `TaskTracker.ts`, `src/serializer/`)

Les pomodoros d'une tâche sont stockés inline dans le Markdown via le champ `🍅:: actual/expected` (regex `POMODORO_REGEX`). Deux formats de tâche supportés (`Settings.taskFormat`) avec un deserializer chacun : `DefaultTaskSerializer` (plugin Tasks) et `DataviewTaskSerializer`. `TaskTracker.updateActual()` réécrit le champ `🍅` dans la note après chaque session WORK.

### Settings (`Settings.ts`)

`PomodoroSettings` étend `PluginSettingTab` et expose un store statique `PomodoroSettings.settings`. Toute souscription persiste automatiquement via `plugin.saveData()` et relance `timer.setupTimer()`. **Pour persister les données d'actions** (base + compteur), `loadData`/`saveData` (→ `data.json`, gitignoré) est le mécanisme déjà en place ; un nouveau fichier CSV dans le vault est l'alternative si on veut un format lisible/éditable par un LLM.

### Composants Svelte

`TimerViewComponent`, `TimerSettingsComponent`, `TasksComponent`, `TaskItemComponent`, `StatusBarComponent`. Le style global vit dans `styles.css` (racine, chargé par Obsidian).

## Conventions

- Prettier : 4 espaces, pas de semicolons, single quotes, pas de trailing comma (`.prettierrc`). Le fichier `Settings.ts` mélange tabs/espaces par endroits — suivre le style **local** du bloc qu'on édite.
- Imports sans extension, relatifs à `src/` (ex. `import Timer from 'Timer'`).
- `main.js`, `data.json` et `*.map` sont gitignorés (build/runtime, jamais commités).
- Release : `npm version` lance `version-bump.mjs` (met à jour `manifest.json` + `versions.json`) ; `main.js` est publié dans les releases GitHub, pas dans le repo.

<!-- SPECKIT START -->
Active feature plan: `specs/001-pomodoro-actions/plan.md`
(spec, research, data-model, contracts, quickstart in the same folder).
For technologies, project structure, and design decisions, read that plan.
<!-- SPECKIT END -->
