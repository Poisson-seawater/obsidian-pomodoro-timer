# Phase 1 — Data Model

Feature: `001-pomodoro-actions`

Modèle : toutes les actions sont des **actions de pause**, rattachées à une position 1..cycleLength (la pause après le pomodoro N). Boucle en deux temps : annonce (fin pomodoro) → confirmation (fin pause). On compte uniquement les actions faites.

## Entités

### Action (définition)

| Champ | Type | Contraintes | Notes |
|-------|------|-------------|-------|
| `id` | string | clé de l'objet `actions` ; non vide ; **stable** | sert à l'agrégation des totaux |
| `label` | string | non vide | texte affiché ; modifiable sans casser les totaux |
| `pauses` | number[] | entiers dans `[1..cycleLength]` ; peut être vide/absent | numéros de pause où l'action s'applique |

Règles :
- Many-to-many : une action peut couvrir plusieurs pauses (`pauses: [1,5,6]`).
- `pauses` absent/vide ⇒ action inerte (jamais annoncée), toléré.
- Numéro hors `[1..cycleLength]` ⇒ ignoré (console.warn), non bloquant.

### ActionSet (base d'actions = `actions.json`)

| Champ | Type | Défaut | Contraintes |
|-------|------|--------|-------------|
| `cycleLength` | number | `16` | entier ≥ 1 ; si absent/invalide → 16 |
| `actions` | map<id, Action> | `{}` | clés = `id` |

État dégradé (FR-012) : fichier absent / JSON invalide / structure inattendue ⇒ `ActionSet` vide (`cycleLength=16`, `actions={}`) + Notice ; le timer continue.

### LogEntry (entrée d'historique = ligne CSV)

Append-only, jamais modifiée/supprimée par le plugin. **Pas de colonne `mode`** (toujours une pause).

| Colonne | Type | Exemple | Notes |
|---------|------|---------|-------|
| `date` | `YYYY-MM-DD` | `2026-05-29` | date locale de la fin de pause |
| `time` | `HH:mm` | `09:55` | heure locale |
| `pause_pos` | number | `1` | position de la pause (1..cycleLength) |
| `action_id` | string | `pushups` | clé stable |
| `action_label` | string | `5 push-ups` | libellé au moment du log (échappé RFC 4180) |
| `done` | `yes` \| `no` | `yes` | `no` aussi pour une non-réponse (FR-016) |

### CycleState (état runtime persistant)

| Champ | Type | Défaut | Persistance | Notes |
|-------|------|--------|-------------|-------|
| `cyclePosition` | number | `0` | `data.json` du plugin (via Settings) | numéro de la pause courante ; 0 = aucun pomodoro encore terminé |

### PendingPause (état runtime éphémère, en mémoire)

Mémorise la pause annoncée en attente de confirmation. Non persisté (un redémarrage en pleine pause annule la confirmation — acceptable).

| Champ | Type | Notes |
|-------|------|-------|
| `pos` | number | position de la pause annoncée |
| `actions` | Action[] | actions annoncées à confirmer |

## Transitions de la position du cycle

P = `cyclePosition`, L = `cycleLength` :

```
État initial : P = 0

Entrée en pause (fin d'un pomodoro WORK) :
    P ← (P mod L) + 1          # 0→1, …, L→1 (reset)
    actions = ActionSet.actions où  P ∈ action.pauses
    si actions non vide : annoncer(actions) ; pending = { pos: P, actions }

Sortie de pause (fin de pause : timer écoulé OU switch to work) :
    si pending && pending.actions non vide :
        results = confirmer(pending.actions)   # modale ; fermeture ⇒ tout 'no'
        log.append(pending.pos, results)
    pending = null
    P inchangé

Reset pendant une pause :
    pending = null              # abandon silencieux (FR-014)

Au chargement (clamp) :
    si P > L → P ← L ;  si P < 0 → P ← 0
```

Invariants :
- Seule l'entrée en pause (fin WORK) modifie P (FR-005, FR-008).
- Après la pause L, on repart à 1 (FR-006).
- `breakLen === 0` ⇒ pas de pause ⇒ feature inerte (pas d'annonce ni confirmation).

## Flux de fin de segment (vue d'ensemble)

```
Timer.timeup()  (écoulement naturel)         Timer.toggleMode()  (switch manuel)
   └─ endedMode = state.mode (avant flip)        └─ endedMode = state.mode (avant flip)
   └─(après update)→ actions.onSegmentEnd(endedMode)   └─(après update)→ actions.onSegmentEnd(endedMode)

PomodoroActions.onSegmentEnd(endedMode):
    if !settings.enableActions: return
    if endedMode == 'WORK':                  # on entre en pause
        if breakLen == 0: return             # pas de pause
        P = advance(P, cycleLength)          # persiste
        set = ActionStore.load()
        acts = set.byPause(P)
        if acts non vide: announce(acts); pending = {P, acts}
    else:                                    # endedMode == 'BREAK' : on sort de pause
        if pending && pending.actions non vide:
            results = await ActionConfirmModal.open(pending.actions)   # fermeture ⇒ 'no'
            await ActionLog.append(pending.pos, results)
        pending = null

PomodoroActions.cancelPending():             # appelé par Timer.reset()
    pending = null
```

## Dérivations (lecture seule)

À partir du seul CSV (FR-011, SC-004) :
- **Total d'une action** = `COUNT(*) WHERE action_id = X AND done = yes`.
- Aucun comptage de pomodoros (explicitement retiré).
