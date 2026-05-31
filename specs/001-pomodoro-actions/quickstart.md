# Quickstart — Actions physiques associées aux pomodoros

Mise en route et test manuel de la feature dans Obsidian. Modèle : actions **de pause** ; annonce à la fin du pomodoro, confirmation oui/non à la fin de la pause.

## 1. Build du plugin

```bash
npm install        # une seule fois
npm run dev        # build watch (recompile à chaque sauvegarde)
```

`main.js` est produit à la racine. Pour qu'Obsidian le charge : `main.js` + `manifest.json` + `styles.css` dans `<vault>/.obsidian/plugins/pomodoro-timer/` (symlink recommandé). Recharger le plugin après build.

## 2. Activer la feature

Réglages → Pomodoro Timer :
- **Enable pomodoro actions** : ON.
- **Actions folder** : `Pomodoro` (défaut) — dossier du coffre des fichiers `actions.json` et `pomodoro-log.csv`.

À la première entrée en pause après activation, si `Pomodoro/actions.json` n'existe pas, il est créé vide + une Notice indique où le remplir.

## 3. Définir des actions (de pause)

Éditer `Pomodoro/actions.json` (ou demander à un LLM) :

```json
{
  "cycleLength": 16,
  "actions": {
    "pushups": { "label": "5 push-ups", "pauses": [1, 5, 11] },
    "forearm": { "label": "Étirement des avant-bras", "pauses": [2, 7] },
    "hydrate": { "label": "Boire un grand verre d'eau", "pauses": [4, 8, 12, 16] }
  }
}
```

Pas de redémarrage : la prochaine pause relit le fichier.

## 4. Tester le flux (manuel)

Astuce : mettre `workLen` et `breakLen` à 1 minute pour itérer vite. **Important** : `breakLen` > 0 (sinon pas de pause, feature inerte).

| Étape | Attendu |
|-------|---------|
| Laisser un pomodoro WORK se terminer (position passe à 1) | La notif de fin habituelle **+** une notification « Pendant la pause : 5 push-ups » (annonce, sans oui/non). |
| Laisser la pause de 1 min s'écouler | Une **modale** « Pause 1 — action faite ? » avec « 5 push-ups » et oui/non. |
| Répondre « oui » → Valider | Ligne dans `pomodoro-log.csv` : `…,1,pushups,5 push-ups,yes`. |
| Refaire et cliquer « switch to work » (libellé Break) avant la fin de la pause | La modale de confirmation apparaît aussi (fin de pause anticipée). |
| Fermer la modale sans répondre (Échap) | Ligne(s) écrites avec `done=no`. |
| Pause sans action assignée à sa position | Ni annonce ni modale ; timer normal. |
| Enchaîner jusqu'à la pause 16 puis un pomodoro de plus | La position repart à 1 (vérifier les actions annoncées). |
| Fermer/rouvrir Obsidian entre deux pomodoros | La position reprend où elle était. |
| `reset` pendant une pause | Pas de modale, aucune ligne CSV (confirmation abandonnée). |
| Désactiver la feature | Plus d'annonce ni de modale ; timer comme avant. |
| Deux actions sur la même pause (ex. `pauses: [4]` pour deux actions) | Une seule modale listant les deux, un oui/non chacune, **deux** lignes CSV. |

## 5. Vérifier les totaux

Commande (palette) : **« Pomodoro Actions: show totals »** → Notice avec le total par action (confirmations « oui »). Pas de comptage de pomodoros.

Ou ouvrir le CSV en tableur / requête Dataview.

## 6. Vérification technique avant « fini »

```bash
npm run build      # tsc -noEmit doit passer sans erreur de type
```

Puis re-dérouler le tableau d'étape 4 dans Obsidian (pas de « ça devrait marcher »).

## Pièges connus

- `cyclePosition` est de l'état interne (`data.json` du plugin), **pas** dans le coffre.
- `actions.json` invalide → Notice + aucune action ; corriger le JSON.
- `breakLen = 0` (pas de pause) → la feature ne fait rien.
- Un redémarrage **en pleine pause** annule la confirmation de cette pause (l'état « pause en attente » n'est pas persisté) — par conception.
