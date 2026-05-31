# Feature Specification: Actions physiques associées aux pomodoros

**Feature Branch**: `001-pomodoro-actions`

**Created**: 2026-05-29

**Status**: Draft

**Input**: User description: "À la fin de chaque pomodoro, le plugin indique une action physique à faire (ex. 5 push-ups) et demande de confirmer oui/non si elle a été faite. Les actions sont assignées à des numéros de pomodoro dans un cycle de 16 (4×4), reset à 1 après le 16e. Les breaks (tous les 4 pomodoros) ont aussi des actions. Une base d'actions (maintenue par un LLM) mappe action → numéros de pomodoro ; un historique enregistre chaque confirmation pour pouvoir compter combien de fois chaque action a été faite."

## Clarifications

### Session 2026-05-29

- Q: La fonctionnalité « actions » doit-elle pouvoir être activée/désactivée ? → A: Réglage on/off ; désactivée, le timer se comporte exactement comme avant (aucune invite, suivi ni écriture).
- Q: Si l'utilisateur ne répond pas à l'invite (fermée/ignorée), que faire ? → A: Enregistrer l'action comme « pas fait » (done = non).
- Q: Cadence des breaks — le plugin fait un break après chaque pomodoro, le modèle parle de « tous les 4 ». → A: Cadence Pomodoro classique conservée (pause courte après chaque pomodoro, pause longue après chaque 4e — positions 4/8/12/16). La feature n'altère PAS la cadence du timer ; le « tous les 4 » est un choix de contenu (on assigne les actions de pause longue aux positions 4/8/12/16).
- Q: Gérer la pause longue de 15 min vs courte de 5 min fait-il partie de cette feature ? → A: Hors périmètre. La feature ajoute uniquement le mapping action→numéro, l'invite oui/non et le suivi CSV ; la/les durée(s) de pause restent gérées par la configuration existante du timer. Le support natif d'une pause longue distincte (5/5/5/15) est une feature future séparée.
- Q: Forme de l'action enregistrée dans l'historique CSV ? → A: ID stable + libellé (deux colonnes) ; les totaux s'agrègent sur l'ID, le libellé garde le CSV lisible.
- Q: Que devient la notification de fin existante (« 🍅 You have been working… ») quand une action existe ? → A: Conservée — l'invite d'action s'ajoute en plus de la notification de fin habituelle (pas de remplacement).
- Q: Plusieurs actions sur le même numéro de pomodoro — comment les présenter ? → A: Une seule invite groupée listant toutes les actions, chacune avec son propre oui/non ; une ligne d'historique par action.
- Q: Y a-t-il des actions « pendant le travail », ou toutes les actions se font pendant les pauses ? → A: **Tout en pause.** Une seule notion : l'action de position N se fait pendant la pause qui suit le pomodoro N. On supprime la distinction work/break ; chaque action est rattachée à une pause numérotée 1→16.
- Q: Quand apparaît le oui/non « action faite ? » ? → A: **Deux temps.** (1) À la fin du pomodoro de travail, une première notification (celle du plugin) annonce l'action à faire pendant la pause. (2) À la fin de la pause (timer écoulé) **ou** quand l'utilisateur clique « switch to work » pour repasser en travail, une seconde invite demande le oui/non « action faite ? ». C'est cette seconde invite qui est journalisée.
- Q: Que compte-t-on ? → A: **Uniquement les actions faites pendant les pauses** (confirmations « oui »). On ne compte PAS les pomodoros effectués. Toute notion de « nombre de pomodoros du jour » est retirée.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Annoncer puis confirmer une action de pause (Priority: P1)

Quand un pomodoro de travail se termine, l'utilisateur voit l'action physique à faire pendant la pause qui commence. À la fin de la pause (ou quand il repasse en travail), il indique d'un geste simple si l'action a été faite. Sa réponse est enregistrée.

**Why this priority**: C'est le cœur de la fonctionnalité — sans la boucle « annoncer l'action → confirmer en fin de pause → enregistrer », rien d'autre n'a de valeur. À elle seule, cette story transforme le timer en assistant d'habitudes physiques.

**Independent Test**: Avec une base d'actions contenant au moins une action assignée à la pause courante, laisser un pomodoro se terminer (annonce), puis terminer la pause, et vérifier que l'invite oui/non s'affiche, que les deux réponses sont possibles, et qu'une ligne d'historique est écrite dans les deux cas.

**Acceptance Scenarios**:

1. **Given** une base où « 5 push-ups » est assignée à la pause 1 et la position courante est 1, **When** le pomodoro de travail se termine, **Then** une notification annonce « Pendant la pause : 5 push-ups » (informatif, sans oui/non).
2. **Given** la pause 1 en cours avec « 5 push-ups » annoncée, **When** la pause se termine (timer écoulé) **ou** l'utilisateur clique « switch to work », **Then** une invite affiche « 5 push-ups » avec un choix oui/non.
3. **Given** l'invite oui/non affichée, **When** l'utilisateur répond « oui », **Then** une entrée d'historique est enregistrée pour cette action avec done = oui, datée et horodatée.
4. **Given** l'invite oui/non affichée, **When** l'utilisateur répond « non » (ou ferme l'invite), **Then** une entrée d'historique est enregistrée avec done = non (suivi d'adhérence).
5. **Given** la pause courante ne correspond à aucune action définie, **When** le pomodoro puis la pause se terminent, **Then** le comportement habituel du timer est conservé et aucune annonce ni invite n'est imposée.
6. **Given** plusieurs actions sont assignées à la même pause, **When** la pause se termine, **Then** toutes les actions concernées sont présentées dans une invite unique groupée.

---

### User Story 2 - Progression et reset du cycle de 16 (Priority: P1)

Le système suit la position de l'utilisateur dans un cycle de 16 pauses. Chaque pomodoro de travail terminé fait avancer la position (et définit la pause qui s'ouvre) ; après le 16e, la position revient à 1. L'action annoncée puis confirmée dépend de cette position.

**Why this priority**: Sans suivi correct de la position, la bonne action ne peut pas être associée à la bonne pause ; c'est indissociable de la story 1 pour livrer de la valeur.

**Independent Test**: Faire se succéder des pomodoros et vérifier que la position avance 1 → 2 → … → 16 → 1, et que la position survit à une fermeture/réouverture de l'application.

**Acceptance Scenarios**:

1. **Given** la position courante est N (N < 16), **When** un pomodoro de travail se termine, **Then** la position passe à N+1 et la pause qui s'ouvre porte les actions de la position N+1.
2. **Given** la position courante est 16, **When** un pomodoro de travail se termine, **Then** la position revient à 1.
3. **Given** une position courante enregistrée, **When** l'application est fermée puis rouverte, **Then** la position reprend à la valeur enregistrée (pas de reset involontaire).
4. **Given** une pause en cours, **When** cette pause se termine, **Then** la position n'est PAS incrémentée (seul un pomodoro de travail terminé l'incrémente).

---

### User Story 3 - Maintenir la base d'actions (Priority: P2)

Une personne (ou un LLM agissant pour elle) définit et fait évoluer la liste des actions et leur assignation aux numéros de pause, dans un fichier lisible et éditable, sans toucher au code du plugin.

**Why this priority**: La fonctionnalité doit pouvoir vivre et s'enrichir sans intervention de développeur ; mais une base initiale minimale suffit pour livrer les stories P1, d'où P2.

**Independent Test**: Modifier le fichier de définitions (ajouter une action, changer une assignation), et vérifier que la nouvelle assignation est prise en compte à la pause suivante.

**Acceptance Scenarios**:

1. **Given** le fichier de définitions, **When** une action y est ajoutée avec une liste de numéros de pause, **Then** cette action apparaît aux pauses correspondantes sans modification du code.
2. **Given** une action assignée à plusieurs pauses (ex. 1, 5, 6), **When** chacune de ces pauses survient, **Then** l'action est présentée à chaque occurrence.
3. **Given** un fichier de définitions absent, vide ou mal formé, **When** une pause se termine, **Then** le plugin n'empêche pas le déroulement du timer et signale l'absence/erreur de manière non bloquante.

---

### User Story 4 - Consulter combien de fois une action a été faite (Priority: P3)

L'utilisateur veut savoir combien de fois au total il a réalisé chaque action pendant ses pauses (ex. « j'ai fait 247 séries de push-ups »).

**Why this priority**: Motivant et utile, mais secondaire par rapport à la boucle de confirmation et au suivi du cycle. Le total est dérivable de l'historique, donc cette story est surtout de la lecture/agrégation.

**Independent Test**: À partir d'un historique contenant plusieurs confirmations, vérifier que le total par action (confirmations « oui ») est calculable sans donnée supplémentaire.

**Acceptance Scenarios**:

1. **Given** un historique avec N confirmations « oui » pour une action donnée, **When** on agrège l'historique, **Then** le total de cette action vaut N.
2. **Given** un historique mêlant « oui » et « non », **When** on agrège, **Then** seules les confirmations « oui » sont comptées dans le total.

---

### Edge Cases

- **Reset manuel pendant une pause** : la confirmation en attente est abandonnée silencieusement (aucune ligne d'historique) ; la position du cycle n'avance pas. Cohérent avec « rien d'imposé pour une session non terminée ».
- **« Switch to work » manuel pendant une pause** : équivaut à la fin de pause → déclenche l'invite oui/non de la pause en cours.
- **Aucune action assignée à la pause courante** : ni annonce ni invite ; le timer continue normalement.
- **Plusieurs actions sur la même pause** : toutes présentées dans une invite groupée (ordre stable et prévisible).
- **Fichier de définitions corrompu ou introuvable** : dégradation gracieuse, le timer reste utilisable, l'utilisateur est informé sans blocage.
- **L'utilisateur ignore/ferme l'invite sans répondre** : enregistré `done = non` (FR-015) — pas d'état ambigu.
- **Pauses désactivées dans le timer (`breakLen = 0`)** : il n'y a pas de pause → la feature n'a rien à annoncer ni confirmer (inerte).
- **Changement de `cycleLength`** alors que la position courante dépasse la nouvelle longueur : la position est ramenée dans les bornes valides.
- **Dossier de données absent** au premier lancement : il doit être créé sans erreur.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Toutes les actions sont des **actions de pause** : l'action de position N se fait pendant la pause qui suit le pomodoro N. Il n'existe pas d'action « pendant le travail ».
- **FR-002**: À la fin d'un **pomodoro de travail** terminé, si la pause qui s'ouvre porte une ou plusieurs actions, le système MUST **annoncer** ces actions à l'utilisateur (notification informative, sans choix oui/non), en s'ajoutant à la notification de fin de session existante.
- **FR-003**: À la **fin d'une pause** — qu'elle s'achève par l'écoulement du timer **ou** par un passage manuel en travail (« switch to work ») — le système MUST présenter une **invite de confirmation** oui/non pour chaque action annoncée de cette pause.
- **FR-003a**: Lorsque plusieurs actions sont associées à la même pause, le système MUST les présenter dans une invite unique groupée, chaque action ayant son propre choix oui/non, et générer une entrée d'historique distincte par action.
- **FR-004**: Le système MUST enregistrer chaque action confirmée dans un historique persistant, en consignant au minimum la date, l'heure, la position de la pause, l'**identifiant stable** de l'action, son **libellé** affichable et le résultat (fait/pas fait), y compris lorsque la réponse est « pas fait ». L'agrégation des totaux MUST s'appuyer sur l'identifiant stable (le renommage d'un libellé ne doit pas fragmenter les totaux).
- **FR-005**: Le système MUST maintenir une position courante dans un cycle de longueur configurable (par défaut 16) et la faire progresser de 1 à chaque pomodoro de travail terminé ; la pause qui s'ouvre porte les actions de la nouvelle position.
- **FR-006**: Le système MUST réinitialiser la position à 1 une fois la fin du cycle atteinte (après la position égale à `cycleLength`).
- **FR-007**: Le système MUST persister la position courante de façon à la conserver entre deux ouvertures de l'application.
- **FR-008**: La fin d'une pause NE MUST PAS faire avancer la position du cycle (seul un pomodoro de travail terminé l'incrémente).
- **FR-008a**: La feature NE MUST PAS modifier la cadence ni la/les durée(s) des pauses gérées par le timer ; la distinction pause courte (5 min) / pause longue (15 min) tous les 4 pomodoros est **hors périmètre** (la cadence Pomodoro classique reste assurée par la configuration existante du timer ou une feature future).
- **FR-009**: Le système MUST lire les définitions d'actions depuis une source éditable par un humain ou un LLM, sans modification du code, indexée par action (une entrée par action listant les numéros de pause auxquels elle s'applique).
- **FR-010**: Le système MUST permettre qu'une même action soit assignée à plusieurs pauses.
- **FR-011**: Le système MUST permettre de dériver, à partir du seul historique, le nombre total de fois où chaque action a été confirmée « faite ». L'historique est l'unique source de vérité des comptes (pas de compteur séparé à maintenir). Le système NE compte PAS les pomodoros effectués.
- **FR-012**: Le système MUST se dégrader gracieusement si les définitions sont absentes, vides ou invalides : le timer reste pleinement utilisable et l'utilisateur est informé sans interruption bloquante.
- **FR-013**: Le système MUST stocker les données de la fonctionnalité (définitions et historique) dans un emplacement dédié, distinct du journal Markdown existant du plugin.
- **FR-014**: Le système MUST n'imposer aucune annonce ni confirmation pour une session non terminée par les voies prévues. En particulier, un **reset** pendant une pause MUST abandonner silencieusement la confirmation en attente (aucune écriture).
- **FR-015**: La fonctionnalité MUST être activable/désactivable via un réglage du plugin ; désactivée, le comportement historique du timer MUST être inchangé (aucune annonce, invite, suivi de cycle ni écriture).
- **FR-016**: Lorsque l'utilisateur n'apporte pas de réponse explicite à l'invite de confirmation (invite fermée ou ignorée), le système MUST enregistrer l'action comme « pas fait » (done = non), afin de refléter fidèlement l'adhérence réelle.

### Key Entities *(include if feature involves data)*

- **Action** : une activité physique à réaliser pendant une pause, portant un **identifiant stable** (clé invariante servant à l'agrégation, ex. `pushups`) et un **libellé affichable** modifiable (ex. « 5 push-ups »). Possède une liste de numéros de **pause** (1 → `cycleLength`) auxquels elle est associée.
- **Base d'actions** : l'ensemble des actions et la configuration du cycle (notamment `cycleLength`). Éditable hors-code, indexée par action.
- **Entrée d'historique** : trace d'une action confirmée à la fin d'une pause — date, heure, position de la pause, identifiant stable de l'action, libellé de l'action, résultat (fait/pas fait). Append-only.
- **Position du cycle** : état courant (1 → `cycleLength`) indiquant la pause en cours ; avance à chaque pomodoro de travail terminé ; persistant.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Lorsqu'une action est assignée à la pause courante, elle est annoncée à la fin du pomodoro puis présentée pour confirmation à la fin de la pause, à 100 % des pauses concernées.
- **SC-002**: 100 % des réponses de confirmation (fait comme pas fait, y compris non-réponse) donnent lieu à exactement une entrée d'historique par action, sans perte ni doublon.
- **SC-003**: Après le 16e pomodoro de travail, la position revient à 1 dans 100 % des cas, et la position est correctement restaurée après redémarrage de l'application.
- **SC-004**: Le total de réalisations par action calculé depuis l'historique correspond exactement aux confirmations « oui » réellement données (écart de 0).
- **SC-005**: En l'absence ou en cas d'erreur de la base d'actions, le timer reste utilisable sans aucune interruption bloquante (0 blocage observé).
- **SC-006**: Une action peut être ajoutée ou réassignée sans modifier le code, et est prise en compte dès la pause suivante.

## Assumptions

- L'utilisateur principal est une seule personne sur son propre coffre (vault) Obsidian, sur poste de bureau.
- La base d'actions est maintenue par un LLM ou par l'utilisateur dans un fichier lisible ; le format retenu privilégie la lisibilité et l'édition hors-code.
- L'historique est conservé sans limite de durée (pas de purge automatique) afin de permettre les totaux cumulés.
- Le cycle par défaut est de 16 pauses (4 blocs de 4), suivant la philosophie Pomodoro classique : une pause après chaque pomodoro de travail, la pause des positions 4/8/12/16 jouant le rôle de « pause longue ». La longueur du cycle est configurable.
- La cadence et les durées des pauses sont gouvernées par la configuration existante du timer ; gérer une durée de pause longue distincte (5/5/5/15) est hors périmètre de cette feature.
- Seuls les pomodoros de travail terminés font progresser le cycle ; la fin d'une pause n'incrémente pas la position.
- Le fichier de définitions et l'historique vivent dans un dossier dédié du coffre, séparés du système de journal Markdown existant du plugin.
- L'annonce de fin de pomodoro réutilise/complète la notification de fin existante ; la confirmation oui/non s'appuie sur une fenêtre modale Obsidian (plus fiable que les boutons des notifications système, variables selon l'OS).
