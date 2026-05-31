# Contract — API interne des modules

Signatures TypeScript indicatives. Style Prettier du repo : imports relatifs à `src/`, pas de semicolons, 4 espaces.

## `PomodoroActions` (orchestration)

Instancié dans `main.ts`, exposé en `plugin.actions`.

```ts
class PomodoroActions {
    constructor(plugin: PomodoroTimerPlugin)

    // Appelé par Timer.timeup() ET Timer.toggleMode() après le bloc update().
    // endedMode = mode du segment qui vient de se terminer (avant le flip de endSession).
    onSegmentEnd(endedMode: 'WORK' | 'BREAK'): Promise<void>

    // Appelé par Timer.reset() : abandonne la confirmation en attente sans rien écrire.
    cancelPending(): void

    destroy(): void
}
```

Comportement de `onSegmentEnd` :
1. si `!settings.enableActions` → retour.
2. si `endedMode === 'WORK'` (**entrée en pause**) :
   - si `settings.breakLen === 0` → retour (pas de pause).
   - `cyclePosition = advance(cyclePosition, cycleLength)` (persiste via `updateSettings`).
   - `acts = store.byPause(set, cyclePosition)`.
   - si `acts.length > 0` → `announce(acts)` (Notice informative) ; `this.pending = { pos: cyclePosition, actions: acts }`.
3. sinon (`endedMode === 'BREAK'`, **sortie de pause**) :
   - si `this.pending?.actions.length` → `results = await modal.open(this.pending.actions)` (fermeture ⇒ tout `done=false`) ; `await log.append(this.pending.pos, results)`.
   - `this.pending = null`.

## `ActionStore` (définitions)

```ts
type ActionDef = { id: string; label: string; pauses: number[] }
type ActionSet = { cycleLength: number; actions: Record<string, ActionDef> }

class ActionStore {
    constructor(plugin: PomodoroTimerPlugin)

    // Lit <folder>/actions.json. Crée une base vide si absente. Tolérant aux erreurs.
    load(): Promise<ActionSet>

    byPause(set: ActionSet, pos: number): ActionDef[]
}
```

## `ActionLog` (historique + agrégation)

```ts
type LogResult = { id: string; label: string; done: boolean }

class ActionLog {
    constructor(plugin: PomodoroTimerPlugin)

    // Crée le fichier + en-tête si absent, puis append une ligne par résultat.
    append(pausePos: number, results: LogResult[]): Promise<void>

    // Lit tout le CSV et agrège les done=yes par action_id.
    totals(): Promise<Record<string, number>>
}
```

## `ActionConfirmModal` (vue)

```ts
class ActionConfirmModal extends Modal {
    constructor(app: App, actions: ActionDef[])

    // Résout avec un résultat par action ; fermeture sans valider ⇒ tous done=false.
    open(): Promise<LogResult[]>
}
```

UI : titre court (ex. « Pause 1 — action faite ? »), une ligne par action (`label` + oui/non), bouton « Valider ». Échap / croix / clic extérieur ⇒ résout avec tout `done=false`.

## Fonctions pures (testables)

```ts
function advance(p: number, cycleLength: number): number   // (p % L) + 1
function clampPosition(p: number, cycleLength: number): number
function csvEscape(field: string): string                  // RFC 4180
```

## Modifications de signatures existantes

- `Timer.timeup()` : capturer `endedMode = state.mode` avant `endSession`, puis après l'`update` appeler `this.plugin.actions?.onSegmentEnd(endedMode)`.
- `Timer.toggleMode()` : idem — capturer le mode courant avant `endSession`, appeler `onSegmentEnd(endedMode)` après.
- `Timer.reset()` : appeler `this.plugin.actions?.cancelPending()`.
- `Settings` : `enableActions: boolean`, `actionsFolder: string`, `cyclePosition: number` ajoutés à l'interface + `DEFAULT_SETTINGS`. Toggle + champ texte rendus ; `cyclePosition` non rendu.
- `main.ts` : `this.actions = new PomodoroActions(this)` dans `onload`, `this.actions?.destroy()` dans `onunload`.

> Note : `timeup()` ET `toggleMode()` appellent tous deux `onSegmentEnd`. Un même événement ne doit déclencher qu'un seul appel (ne pas appeler depuis `endSession` lui-même pour éviter le double-déclenchement).
