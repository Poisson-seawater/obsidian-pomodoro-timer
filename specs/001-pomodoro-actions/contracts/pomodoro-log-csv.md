# Contract — `pomodoro-log.csv`

Journal d'historique append-only. Écrit par le plugin via `Vault.append`. Emplacement : `<actionsFolder>/pomodoro-log.csv` (défaut `Pomodoro/pomodoro-log.csv`). Jamais réécrit ni purgé par le plugin.

Chaque ligne = une action **confirmée à la fin d'une pause**. Pas de colonne `mode` (toutes les lignes sont des pauses).

## En-tête (écrit une fois, à la création)

```csv
date,time,pause_pos,action_id,action_label,done
```

## Colonnes

| Colonne | Type | Format | Exemple |
|---------|------|--------|---------|
| `date` | date locale | `YYYY-MM-DD` | `2026-05-29` |
| `time` | heure locale | `HH:mm` | `09:55` |
| `pause_pos` | entier | `1..cycleLength` | `1` |
| `action_id` | string | clé stable | `pushups` |
| `action_label` | string | libellé à l'instant t (échappé RFC 4180 si besoin) | `5 push-ups` |
| `done` | enum | `yes` \| `no` | `yes` |

## Exemple

```csv
date,time,pause_pos,action_id,action_label,done
2026-05-29,09:55,1,pushups,5 push-ups,yes
2026-05-29,10:25,2,forearm,Étirement des avant-bras,no
2026-05-29,11:30,4,hydrate,Boire un grand verre d'eau,yes
2026-05-29,11:30,4,walk,Marcher 2 minutes,no
```

## Règles

- **Une ligne par action présentée** (FR-003a) : N actions sur une pause ⇒ N lignes pour cette pause (même `date,time,pause_pos`).
- `done=no` couvre la réponse explicite « non » **et** la non-réponse / fermeture de modale (FR-016).
- Échappement : champ contenant `,`, `"` ou `\n` → entouré de `"`, guillemets internes doublés (`"` → `""`).
- Reste valide CSV (RFC 4180) → ouvrable en tableur, requêtable par Dataview.

## Dérivation attendue (lecture seule, FR-011 / SC-004)

- Total d'une action : `COUNT(*) WHERE action_id = X AND done = yes`.

> On ne compte **pas** les pomodoros effectués (retiré du périmètre). La seule métrique est le nombre d'actions faites pendant les pauses.
