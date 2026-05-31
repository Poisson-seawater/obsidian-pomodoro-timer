# Contract — `actions.json`

Fichier de définitions, éditable par un humain ou un LLM. Lu par le plugin via `Vault.read` + `JSON.parse`. Emplacement : `<actionsFolder>/actions.json` (défaut `Pomodoro/actions.json`).

Modèle : toutes les actions sont des **actions de pause**, rattachées à un ou plusieurs numéros de pause (1..cycleLength).

## Schéma

```jsonc
{
  "cycleLength": 16,            // entier ≥ 1, optionnel (défaut 16)
  "actions": {                 // map id → définition
    "<action_id>": {           // id = clé stable, non vide (sert aux totaux)
      "label": "string",       // texte affiché, non vide
      "pauses": [1, 5, 6]      // numéros de pause (entiers 1..cycleLength)
    }
  }
}
```

## Exemple

```json
{
  "cycleLength": 16,
  "actions": {
    "pushups":  { "label": "5 push-ups",                 "pauses": [1, 5, 11] },
    "forearm":  { "label": "Étirement des avant-bras",   "pauses": [2, 7] },
    "squats":   { "label": "10 squats",                  "pauses": [3, 9, 13] },
    "hydrate":  { "label": "Boire un grand verre d'eau", "pauses": [4, 8, 12, 16] },
    "walk":     { "label": "Marcher 2 minutes",          "pauses": [4, 8, 12, 16] }
  }
}
```

> Les pauses 4/8/12/16 (pauses « longues » du Pomodoro classique) sont de simples numéros comme les autres : on y assigne les actions voulues. La durée réelle des pauses reste gérée par le timer (hors périmètre).

## Règles de validation (tolérant)

| Situation | Comportement |
|-----------|--------------|
| Fichier absent | Créer `{ "cycleLength": 16, "actions": {} }`, Notice informant l'utilisateur. Timer continue. |
| JSON invalide | Base vide, Notice d'erreur non bloquante. Ne PAS écraser le fichier. |
| `cycleLength` absent/invalide | Utiliser 16. |
| `label` manquant/vide | Action ignorée (console.warn). |
| numéro de pause hors `[1..cycleLength]` | Ce numéro est ignoré pour l'action. |
| `pauses` absent | Traité comme `[]` (action inerte). |

## Garanties

- Le plugin **lit** ce fichier ; il ne le réécrit que pour créer la version vide initiale. Les éditions ultérieures ne sont jamais écrasées.
- Une modification est prise en compte à la pause suivante (relecture, pas de redémarrage requis).
