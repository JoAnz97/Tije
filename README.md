# Arcade TV

PWA de salon : **la télévision affiche le plateau**, **les téléphones servent de manettes**. Les secrets (rôles, main, choix) restent sur le téléphone ; ce que tout le monde doit voir passe sur la TV.

Trois jeux sont implémentés :

| Jeu | Genre | Joueurs | Écrans |
|---|---|---|---|
| **Pleine Lune** | Déduction sociale (loup-garou) | 5 à 16, dont au moins 1 humain | TV + téléphones uniquement |
| **Ti-Sèt** | Cartes « tirer ou rester » (Flip 7) | 3 à 8, dont au moins 1 humain | TV + téléphones, ou un seul écran |
| **Gran Bouk** | Rôles secrets et construction | 3 à 7, dont au moins 1 humain | TV + téléphones uniquement |

Un redémarrage du serveur **efface les salles en cours**.

---

## Lancer

```bash
cd Tije
npm install
npm run dev
```

Sur la TV, ouvrir l’**adresse IP locale** de la machine, pas `localhost` (sinon le QR des téléphones ne pointe pas vers le bon appareil) :

```text
http://<ip-locale>:3000
```

L’IP Wi-Fi du Mac :

```bash
ipconfig getifaddr en0
```

Exemple : `http://192.168.1.24:3000`

**BrowseHere (TV TCL)** : autoriser les sites non sécurisés (HTTP) ou le bloqueur de pubs peut empêcher la page / Socket.IO. La voix de salon est un **clip audio** (bouton **Activer la voix** sur la TV), pas la saisie vocale du navigateur.

1. Sur la TV : **Héberger sur la TV**.
2. Sur chaque téléphone : scanner le QR (ou **Rejoindre une salle** + code à 4 caractères), choisir un pseudo et un avatar, entrer.
3. Le premier joueur humain est **VIP** : il choisit le jeu, règle la composition, ajoute des bots si besoin, puis lance.
4. Les autres voient le salon et attendent.

**Jouer en solo** (accueil) n’héberge pas encore de partie : Ti-Sèt peut se jouer en **un seul écran** via le flux d’hébergement adapté, pas via ce bouton.

### Production

Une machine toujours allumée. `fly.toml` garde l’instance éveillée et sonde `GET /health`.

```bash
PUBLIC_URL=https://votre-domaine.example npm start
```

---

## Fonctionnement de la plateforme

### Deux modes d’écran

- **Double écran (TV + téléphones)** — mode salon. La TV n’est pas un joueur. Chaque humain a son téléphone. **Pleine Lune**, **Ti-Sèt** et **Gran Bouk**.
- **Un seul écran** — le navigateur est à la fois plateau et manette du VIP. **Ti-Sèt seulement** (les rôles secrets de Pleine Lune n’ont pas de place).

### Rôles dans la salle

- **VIP** : premier humain connecté. Choisit le jeu, les options, les bots, lance la partie, peut ramener le salon après une fin de partie. S’il se déconnecte plus de **30 secondes**, le VIP passe à un autre humain encore connecté.
- **Joueurs** : pseudo (16 caractères max), avatar. Pendant une partie, un VIP peut **remplacer un humain absent par un bot**.
- **Bots** : deux niveaux, **Novice** et **Tactique**. Ils jouent aux délais du moteur (nuits, votes, tirer/rester).

### Cycle d’une soirée

1. **Salon** — code, QR, liste des présents.
2. **Configuration** — le VIP a choisi un jeu : composition, objectif, bots.
3. **En partie** — le moteur du jeu pilote TV et manettes.
4. **Après-partie** — le VIP peut revenir au salon et relancer (même salle).

Les salles vides sont nettoyées (salon ~15 min sans humain, partie ~5 min, âge max ~3 h).

---

## Pleine Lune

Jeu de déduction : **Village** contre **Prédateurs**, avec un troisième camp possible, **les Liés**. Inspiré du loup-garou : identités secrètes sur le téléphone, narration et morts sur la TV.

### But

- **Village** : plus aucun Prédateur « actif » (voir [Les Liés](#les-liés)).
- **Prédateurs** : autant ou plus de Prédateurs actifs que d’autres vivants.
- **Liés** : seuls deux amants encore en vie, liés l’un à l’autre.

La partie s’arrête dès qu’un camp gagne, **après** l’aube ou **après** le vote du jour (et les éventuelles vengeances).

### Joueurs et options (VIP)

- **5 à 16** participants. Places restantes = **Habitants** (aucun pouvoir de nuit).
- Au moins **1 Prédateur**. Les rôles spéciaux ne peuvent pas dépasser le nombre de joueurs.

Composition par défaut : 2 Prédateurs, 1 Oracle, 1 Alchimiste, 1 Vengeur. Noueur et Sentinelle à 0 (le VIP peut les ajouter).

Autres réglages :

- **Durée du débat** : 60 à 600 s (défaut 180).
- **Vote secret** : les compteurs n’apparaissent sur la TV qu’à la proclamation (sinon ils bougent pendant le vote).
- **Voix sur la TV** : lecture de la narration.

### Rôles

| Rôle | Camp | Pouvoir |
|---|---|---|
| **Habitant** | Village | Aucun pouvoir de nuit. Observe, discute, vote. |
| **Prédateur** | Prédateurs | Chaque nuit, la meute désigne une **proie** (pas un autre Prédateur). |
| **Oracle** | Village | Chaque nuit, inspecte un **autre** vivant et voit son rôle exact. |
| **Alchimiste** | Village | Une fiole de **guérison** et une de **poison**, chacune **unique**. |
| **Vengeur** | Village | À sa mort, tire encore sur un vivant. |
| **Noueur** | Village | **Première nuit seulement** : lie deux joueurs (lui compris). |
| **Sentinelle** | Village | Chaque nuit, protège un vivant contre les **Prédateurs**. Pas la même cible **deux nuits de suite**. Peut se protéger. |

Le rôle s’affiche sur le téléphone (toucher pour voir / masquer). Personne ne lance la première nuit tant que **tous les humains** n’ont pas validé **J’ai compris**. Les bots sont déjà prêts.

Les morts : le rôle est révélé sur la TV. Les vivants restent masqués jusqu’à la fin de partie.

### Déroulement d’un cycle

```text
Rôles (tous valident)
  → Nuit (pouvoirs dans l’ordre ci-dessous)
  → Aube (morts de la nuit)
  → [Vengeur s’il vient de mourir]
  → Débat
  → Vote
  → Résultat du vote
  → [Vengeur]
  → Nuit suivante…
```

#### Nuit (ordre)

Les phases absentes de la composition sont sautées. Les autres joueurs « dorment » sur leur téléphone.

1. **Noueur** (nuit 1 seulement, 25 s) — deux cibles, puis un court battement « deux destins se lient ». Sans choix, le lien est tiré au hasard.
2. **Sentinelle** (20 s) — une protection. Bloque **uniquement** l’attaque des Prédateurs, pas le poison, pas le vote, pas le chagrin.
3. **Oracle** (20 s) — une inspection ; le résultat s’affiche sur **son** téléphone.
4. **Prédateurs** (30 s) — chaque Prédateur vivant voit ses complices, qui **regarde** ou **verrouille** quelle proie. Dès que **tous** verrouillent **la même** personne, la nuit avance. Au délai : une voix au hasard parmi les votes posés. Cible protégée par la Sentinelle → aucune victime de meute.
5. **Alchimiste** (25 s) — voit le **nom** de la victime de meute (ou l’absence de victime). Peut :
   - utiliser la **guérison** si une victime de meute existe encore (annule cette mort) ;
   - et/ou verser le **poison** sur un autre vivant.
   Les deux fioles sont à usage unique, sur toute la partie. On peut passer sans rien faire.

Sans action dans le temps, le pouvoir est sauté (sauf Noueur : lien aléatoire).

#### Aube

Morts résolues dans cet ordre :

1. Victime des Prédateurs, sauf si guérie.
2. Poison(s).
3. **Chagrin** : si un Lié meurt, l’autre meurt aussi (cause « chagrin »), ce qui peut enchaîner un Vengeur.

La TV nomme les morts, leur rôle et la cause (Prédateurs, poison, chagrin, Vengeur, vote).

#### Vengeur

S’il meurt (nuit, poison, chagrin ou vote) et n’a pas encore tiré : 20 s pour choisir un vivant. Sans choix, tir aléatoire. Plusieurs Vengeurs : à la file. Un tir peut tuer l’autre Lié par chagrin, et éventuellement un autre Vengeur.

#### Jour

- **Débat** (durée réglée) : discussion à voix haute. Si **plus de la moitié** des humains encore en vie tapent **Passer au vote**, il ne reste que 3 secondes.
- **Vote** (30 s) : un vivant, ou **vote blanc**. On ne vote pas pour soi. Quand tout le monde a voté, on n’attend pas la fin du timer.
- **Résultat** : le plus de voix **sans égalité** est éliminé (rôle révélé). Égalité en tête, ou seulement des blancs → **personne** ne meurt.

Puis nouvelle nuit (`jour + 1`). Le Noueur ne rejoue pas.

### Les Liés

Le Noueur unit deux âmes. Si l’un meurt, l’autre meurt de chagrin.

**Camp mixte** : un Prédateur lié à un non-Prédateur **n’est plus un Prédateur actif** pour la condition de victoire (il ne fait plus gonfler le camp Prédateurs, et sa mort ne « vide » pas non plus la meute de la même façon). Si les **deux derniers vivants** sont le couple lié → victoire **Liés**.

---

## Ti-Sèt

Adaptation salon de **Flip 7** : empiler des **nombres tous différents**, sans jamais tirer deux fois le même chiffre. Trop gourmand, on saute (0 point). Trop prudent, on laisse les autres marquer.

### But

Le plus haut **score total** quand, **en fin de manche**, au moins un joueur a atteint l’objectif (défaut **200**, réglable 100–300 par pas de 50).

Égalité en tête au-dessus de l’objectif → **manche supplémentaire** jusqu’à un seul leader.

### Joueurs et options

- **3 à 8** joueurs, bots autorisés.
- **Score à atteindre** (VIP).
- Délai de décision interne : **15 s** (tirer / rester / choisir une cible). Sans action : **rester** si le joueur a déjà au moins une carte, sinon **tirer**.

### Matériel (94 cartes)

**Nombres 0 à 12** — plus le chiffre est haut, plus il y a d’exemplaires : une carte `1`, deux `2`, … douze `12`, et **une seule** carte `0` (0 point, mais compte comme un chiffre distinct pour la septaine).

**Bonus**

- `+2`, `+4`, `+6`, `+8`, `+10` (une de chaque)
- `×2` (une) : double **uniquement** la somme des nombres, pas les `+N` ni le +15

**Actions** (3 de chaque)

| Carte (Ti-Sèt) | Flip 7 | Effet |
|---|---|---|
| **Stop** (Gel) | Freeze | Le joueur ciblé **quitte la manche** et **garde** ses points. |
| **Triple** | Flip Three | Le ciblé reçoit **3 cartes d’affilée**. |
| **Sursis** | Second Chance | Bouclier : le prochain doublon est **jeté** (avec le sursis), on ne saute pas. |

### Mise en place d’une manche

1. Premier **donneur** tiré au hasard (ensuite, le donneur passe à gauche).
2. Une carte **face visible** à chacun, en commençant **à gauche du donneur**, sens horaire, donneur en dernier.
3. Une action pendant la distribution : on **pause**, on la résout, on reprend.

La pioche restante passe au donneur suivant. Cartes de la manche → **défausse** (pas remélangées tant que la pioche n’est pas vide). Pioche vide en cours de manche : on mélange la défausse.

### Tour : « Rester » ou « Tirer »

On joue dans le même ordre que la distribution (à gauche du donneur). Seulement les joueurs encore **actifs**.

**Rester** — on sécurise la ligne pour la fin de manche. Interdit si on n’a **aucune** carte devant soi (un sursis seul compte : on peut rester pour 0 point).

**Tirer** — une carte :

- **Nouveau nombre** → il s’ajoute à la ligne.
- **Nombre déjà présent** → **OUT** (saut) : 0 point cette manche. La carte doublon reste visible avec le badge OUT.
- **Bonus ou action** → au-dessus de la ligne, effet tout de suite.

### Septaine (Flip 7)

**7 nombres différents** devant soi :

- la manche **s’arrête pour tout le monde** ;
- **+15** pour ce joueur, en plus de sa ligne ;
- tous ceux qui n’ont **pas sauté** marquent aussi ce qu’ils ont (y compris gelés et encore actifs).

### Actions en détail

On choisit un joueur **encore actif**, **soi compris**. S’il ne reste qu’un actif, on se cible soi-même.

**Stop** — le ciblé est gelé : plus de cartes, **points conservés**.

**Triple** — 3 cartes une par une. Doublon ou septaine avant la 3ᵉ : on **arrête** de lui donner des cartes. Les Stop / Triple **piochés pendant** ces 3 cartes sont mis de côté, puis joués dans l’ordre **sauf** saut ou septaine : dans ce cas ils sont **défaussés**. Un Sursis pendant le triple s’applique tout de suite.

**Sursis** — une seule par joueur. Au doublon : on jette le doublon **et** le sursis, **on ne pioche pas** de carte de remplacement, on reste en lice. Deuxième sursis : **obligatoirement donné** à un autre actif qui n’en a pas (sinon défaussé). Inutilisé : défaussé en fin de manche.

### Score d’une manche (si on n’a pas sauté)

1. Somme des **nombres** (le `0` ajoute 0).
2. Si `×2` : **doubler cette somme**.
3. Ajouter les `+2` … `+10`.
4. Ajouter **+15** si septaine.

Exemples : `11 + 5 + 12 + 4` = **32**. Avec `×2` à la place du `+4` : **56**. Nombres `7` et `11`, bonus `×2` et `+8` : `(7+11)×2+8` = **44**.

Un joueur **OUT** marque **0**. Un joueur **gelé** ou **resté** marque sa ligne.

### Interface salon

- **TV** : toutes les lignes, scores de manche, pile, badges OUT / stop / resté.
- **Téléphone** : sa ligne, Tirer / Rester, ou le choix de cible (Stop, Triple, Seconde chance).

---

## Gran Bouk

Jeu original : chacun prend un rôle en secret, puis rebâtit son quartier. Le plus de points gagne.

### Partie

- **3 à 7** joueurs, bots autorisés. Objectif réglable de 5 à 8 bâtiments (défaut 7).
- 66 cartes : quatre familles (Port, Jardin, Marché, Fête) et 6 monuments (coût 6, 8 points).
- Départ : 2 pièces et 3 cartes.

### Manche

1. **Choix des rôles** (30 s chacun), en secret. Certains rôles sont écartés, face visible ou cachée.
2. **Appel** de 1 à 8. Un rôle absent et un rôle dans la brume sont annoncés de la même façon.
3. **Tour** (60 s) : 2 pièces, ou 2 cartes piochées dont 1 gardée ; puis une construction, jamais deux fois le même nom. Le pouvoir s'utilise une fois, quand on veut.

| N° | Rôle | Pouvoir |
|---|---|---|
| 1 | **Veilleuse de brume** | Nomme un rôle, qui perd son tour. |
| 2 | **Flibustier** | Nomme un rôle et lui prend la moitié de ses pièces, arrondie au supérieur. |
| 3 | **Troqueuse** | Défausse 1 à 3 cartes, en pioche autant plus une. |
| 4 | **Doyenne** | 1 pièce par Fête ; choisit en premier à la manche suivante. |
| 5 | **Passeur** | 1 pièce par Port ou Marché, 4 au maximum. |
| 6 | **Cultivatrice** | 1 pièce par Jardin ; ses bâtiments sont protégés. |
| 7 | **Bâtisseur** | Pioche 1 carte et peut bâtir une fois de plus. |
| 8 | **Cyclone** | Rase un bâtiment adverse en payant son coût ; la victime reçoit 1 pièce. Un quartier complet est intouchable. |

### Monuments

Un exemplaire de chaque. L'effet dure tant que le monument est dans le quartier.

| Monument | Effet |
|---|---|
| **Horloge des marées** | Tour perdu dans la brume : 3 pièces en fin de manche. |
| **Pont des alizés** | Bâtir une famille absente du quartier coûte 1 de moins (minimum 1). |
| **Arbre aux lanternes** | Fin de partie : +1 point par bâtiment de coût 1. |
| **Fontaine du volcan** | Bâtiment rasé par le Cyclone, Fontaine comprise : 3 pièces au lieu d'une. |
| **Observatoire des pluies** | 1 pièce à chaque appel du Cyclone, présent ou non. |
| **Belvédère du lagon** | Fin de partie : +1 point par paire Port et Jardin. |

Le bouton **Rôles** du téléphone ouvre l'aide-mémoire des rôles et des monuments à tout moment.

### Fin et score

La partie s'arrête à la fin de la manche où un quartier est complet, ou après 15 manches.

Points des bâtiments, **+3** si les quatre familles sont présentes, **+2** pour le premier quartier complet, plus les points de monuments. Égalité : pièces restantes, puis plus petit numéro de rôle.

---

## Tests

```bash
npm test
```

Couvre surtout les moteurs Ti-Sèt (paquet, ordre du donneur, gel, sursis, triple, septaine) et Gran Bouk (pouvoirs, refus, secrets, délais, 200 parties de bots).
