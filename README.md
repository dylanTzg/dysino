# The Dysino — multijoueur navigateur

Blackjack 3D et roulette européenne jouables dans le navigateur entre amis : un joueur crée une
table, partage un code, les autres rejoignent sans rien installer.
**Jetons fictifs uniquement — aucun paiement, aucun argent réel.**

## Stack

| Couche | Technologie |
|---|---|
| Langage | TypeScript strict partout |
| Client | Vite, React 19, React Three Fiber, drei, Tailwind CSS 4, GSAP |
| Serveur | Node.js, Colyseus 0.18 (`@colyseus/sdk` / `@colyseus/react` côté client) |
| Tests | Vitest |
| Modèles 3D | Générés procéduralement (canvas/three) — remplaçables par des `.glb` Blender |
| Déploiement | Vercel/Netlify (client), Railway/Fly.io (serveur) |

## Structure du monorepo (pnpm)

```
the-dysino/
├── shared/   # Types, messages réseau, calcul des mains, moteur de manche (pur, testable)
├── server/   # Room Colyseus autoritaire : sabot crypto, phases, timers, reconnexion
└── client/   # Scène 3D (R3F), HUD, réseau, sons procéduraux
```

## Démarrage

```bash
npm install -g pnpm
pnpm install
pnpm dev          # lance client (http://localhost:5173) et serveur (ws://localhost:2567)
pnpm test         # tests Vitest (shared + server)
pnpm typecheck    # vérification TypeScript de tous les paquets
```

Le client attend `VITE_COLYSEUS_URL` (voir `client/.env.example`, défaut
`ws://localhost:2567`).

## Inviter des amis depuis chez eux

Sous Windows x64, double-cliquez sur **Jouer entre amis - Cloudflare.cmd** ou lancez `pnpm amis:cloudflare` : le tunnel [Cloudflare](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) est gratuit, sans compte et **sans limite de durée** (le PC doit rester allumé pendant les parties). Au premier lancement, le script installe `cloudflared` dans `%LOCALAPPDATA%\TheDysino\cloudflare`.

Variantes : **Jouer entre amis.cmd** (`pnpm amis`) utilise [Pinggy](https://pinggy.io/help/), gratuit mais limité à une heure par session, avec installation d'un environnement Node 24 isolé dans `%LOCALAPPDATA%\TheDysino\pinggy` ; **Jouer entre amis - secours.cmd** utilise localhost.run. Dans tous les cas, le script compile le jeu, démarre ou réutilise le serveur du port 2567, vérifie l'adresse publique et la connexion de deux joueurs à une table temporaire avant d'ouvrir le navigateur. Laissez VITE_COLYSEUS_URL vide.

> **Incident connu (décembre 2026)** : les tunnels rapides Cloudflare
> (trycloudflare.com) subissent une panne mondiale côté Cloudflare depuis le
> 15/12/2026 — le tunnel s'établit mais le nom de domaine n'est pas publié dans
> le DNS (issue cloudflared #1835). Le lanceur Cloudflare est prêt et
> fonctionnera dès le rétablissement. localhost.run dégrade aussi parfois
> (attribution d'URL en plusieurs minutes, bande passante bridée) : en cas de
> souci, Pinggy reste l'option la plus fiable.

Ouvrez l’adresse HTTPS affichée, créez une table et cliquez sur **Copier le lien**. Toute personne disposant de cette invitation peut rejoindre votre table. Gardez le PC allumé et la fenêtre ouverte. Ctrl+C ferme le tunnel. Si le serveur tournait déjà, il reste actif localement.

Le lien change à chaque démarrage du tunnel. Le navigateur associe le portefeuille à l’adresse du site, donc une nouvelle adresse crée un nouveau profil invité. Pour jouer sur le même réseau sans tunnel, utilisez le port 2567 de l’adresse locale du PC après compilation.

## Jetons et parties

Le portefeuille invité est partagé par les deux jeux sur un même navigateur et une seule table à la fois. Il démarre à 1 000 jetons. Sous ce seuil, il récupère 10 jetons par minute, même hors ligne, sans dépasser 1 000 par recharge. Les gains au-dessus de 1 000 restent acquis. Au blackjack, quitter volontairement une manche engagée abandonne les mises. À la roulette, un tirage lancé est toujours réglé.

La clé d’invité reste dans le stockage local du navigateur. Les soldes sont conservés dans `server/.wallets/` sur le serveur. Pour un déploiement, montez ce répertoire sur un volume persistant et utilisez un seul processus de jeu. Effacer les données du navigateur crée un nouveau profil. Il n’y a pas de compte personnel ni de récupération multiappareil.

## Roulette européenne

Dans la salle 3D, choisissez un jeton et cliquez sur le tapis. La grille agrandie permet aussi de miser au clavier ou sur mobile. Le bouton « ? » donne accès aux règles et à la vue 2D. Le serveur attribue les places et détermine le résultat. La caméra suit la bille pendant le tirage, sauf si le système demande de réduire les animations.

La table privée accueille jusqu’à cinq joueurs. Le serveur clôt les mises après 20 secondes, tire un numéro de 0 à 36 puis règle les mises après six secondes de rotation. Chaque joueur peut engager tout son solde par tour. Les numéros pleins paient 35 contre 1, les douzaines et colonnes 2 contre 1, les chances simples 1 contre 1. Seul un plein sur zéro gagne quand le zéro sort.

## Blackjack (règles modifiables dans `shared/src/config.ts`)

- 1 à 5 joueurs contre le croupier (serveur), sabot de 6 jeux remélangé sous 25 % restant.
- As = 1 ou 11, figures = 10. Le croupier tire jusqu'à 16 et **reste sur tout 17,
  y compris 17 souple**.
- Blackjack payé 3:2, victoire 1:1, égalité remboursée.
- Actions : tirer, rester, doubler (sur les deux premières cartes).
- Le croupier vérifie son blackjack avant les joueurs quand sa carte visible est
  un as ou vaut 10.
- Hors v1 : séparation, assurance, abandon.
- 1 000 jetons de départ, mise minimale de 5, sans plafond fixe autre que le solde.

### Déroulé d'une manche

1. **Mises** : 20 s. Sans mise, le joueur passe la manche.
2. **Distribution** : 2 cartes par joueur, 2 au croupier dont une cachée.
3. **Tours des joueurs** : 30 s par décision puis « rester » automatique.
4. **Tour du croupier** : révélation de la carte cachée, tirage carte par carte.
5. **Paiement**, affichage des résultats (6 s), retour aux mises.

Un joueur qui arrive en cours de manche attend la suivante.

Pour partager une main au blackjack, le titulaire mise sur « Ma main ». Son ami choisit « Avec » suivi du pseudo du titulaire puis pose ses propres jetons. Les mises peuvent arriver dans les deux ordres. Si le titulaire ne mise pas, le suivi ne coûte rien. Le titulaire décide des actions. Le suivi porte sur la première main après un split et sa mise reste inchangée en cas de double.

Pour envoyer des jetons dans le lobby, clique ou touche un joueur ou son pseudo, choisis « Transférer des jetons » puis confirme le montant et le destinataire. La liste du salon reste accessible.

## Autorité serveur

- Mélange de Fisher-Yates piloté par `crypto.randomInt` (`server/src/game/cryptoRng.ts`).
- Le client n'envoie que des intentions (`bet`, `hit`, `stand`, `double`) ; chaque
  message est validé : bon joueur, bonne phase, solde suffisant.
- **La carte cachée et l'ordre du sabot ne sont jamais envoyés** avant révélation
  (seule la carte visible du croupier est copiée dans l'état public).
- Reconnexion : place conservée 60 s (`allowReconnection`) ; le joueur absent est
  servi automatiquement à son tour. Côté client, le jeton de reconnexion est
  persisté dans `sessionStorage` : un rechargement de page replace le joueur.

## Effets 3D demandés — où ils vivent

| Effet | Implémentation |
|---|---|
| Bruit procédural | Tapis : value noise + fbm injectés dans couleur et rugosité (`client/src/scene/Table.tsx`, `onBeforeCompile`) ; grain de film en post-traitement (`Effects.tsx`) |
| Rugosité | Variation procédurale de `roughnessFactor` sur le tapis ; matériaux PBR partout |
| Occlusion ambiante | `SSAO` dans la chaîne de post-traitement + `ContactShadows` |
| HDRI | `<Environment preset="night" />` (téléchargé à l'exécution ; remplaçable par `<Environment files="/hdri/table.hdr" />` en local, boundary d'erreur incluse) |
| Ombres douces | `shadows="percentage"` (PCFSoft), spot à `penumbra`, `ContactShadows` |
| Réflexion planaire | `MeshReflectorMaterial` sur le sol (flou, rugosité, miroir dosé) |
| Translucidité | Sabot à cartes en verre : `MeshTransmissionMaterial` (drei) |
| Particules | Poussière dans le faisceau (`Sparkles`) + gerbe dorée sur gain (`WinBurst`, gravité + fondu) |
| Lumière volumétrique | Cône additif à Fresnel + dégradé vertical + scintillement (`VolumetricLight.tsx`) |
| Étalonnage | `HueSaturation` + `BrightnessContrast` + `ToneMapping` AGX + `Vignette` (`Effects.tsx`) |
| Animations | Distribution, retournement, jetons : GSAP (`Card3D.tsx`, `Chips.tsx`) |
| Sons | 100 % procéduraux WebAudio (`client/src/net/sfx.ts`) |

Performance : cible 60 fps ordinateur / 30 fps mobile. `PerformanceMonitor`
dégrade automatiquement la scène (dpr, SSAO, réflexion, verre) si les fps chutent.

## Tests

`shared/test/` couvre : as multiples, blackjack, dépassement, égalité (push),
doublement (gain et refus), 17 souple du croupier, vérification du blackjack du
croupier (as ou 10 visible), joueur sans mise, seuil de remélange, permutation du
mélange. `server/test/` couvre le RNG cryptographique et le mélange du sabot.

## Déploiement

**Déploiement gratuit recommandé** : VM Oracle Cloud Always Free + tunnel
Cloudflare, tout-en-un derrière une seule URL — voir [DEPLOY.md](DEPLOY.md).

**Serveur (Railway / Fly.io)** :
- build : `pnpm --filter @blackjack/server install --prod` puis start `pnpm --filter @blackjack/server start`
- ou simplement `pnpm install && pnpm --filter @blackjack/server start` à la racine
- variable `PORT` fournie par la plateforme (défaut 2567) ; sonde `GET /health`.

**Client (Vercel / Netlify)** :
- build command : `pnpm --filter @blackjack/client build`, output `client/dist`
- variable d'environnement `VITE_COLYSEUS_URL=wss://votre-serveur.example.com`

## Pistes v2

- Remplacer les cartes/jetons procéduraux par des `.glb` exportés de Blender
  (`useGLTF` + `SkeletonUtils.clone` pour les copies).
- HDRI local (`public/hdri/*.hdr`) pour fonctionner hors-ligne.
- Séparation des paires, assurance, abandon.
- Persistance des soldes (base de données) et comptes utilisateurs.

## Dépannage installation (pnpm 12)

Les réglages nécessaires sont déjà commités dans `pnpm-workspace.yaml` :
- `blockExoticSubdeps: false` — Colyseus tire `@colyseus/uwebsockets-transport`
  (optionnel) qui résout `uWebSockets.js` via git ;
- `allowBuilds` — autorise les scripts de build d'`esbuild` (Vite/tsx) et
  `msgpackr-extract`.

Si `pnpm install` échoue avec `ERR_PNPM_EXOTIC_SUBDEP` ou `ERR_PNPM_IGNORED_BUILDS`,
vérifier que ces clés sont bien présentes, puis relancer `pnpm install --no-frozen-lockfile`.

## Personnages et décor (v1.1)

- **Croupier personnage** (`client/src/scene/Dealer.tsx`) : cartoon en primitives,
  gilet bordeaux, noeud papillon, visière verte translucide ; respiration, balancement
  de tête, geste de distribution du bras à chaque carte (GSAP), penché pendant son tour.
- **Avatars joueurs** (`PlayerAvatar.tsx`) : assis sur tabouret autour de la table,
  couleurs par place, rebond joyeux et anneau doré pulsé quand c'est leur tour.
- **Table détaillée** (`TableDetails.tsx`) : tapis imprimé sur canvas (« BLACKJACK
  PAIE 3:2 », « LE CROUPIER RESTE SUR TOUT 17 », emblème central, cercles de mise),
  plateau à jetons du croupier, carte de coupe, cocktails cartoon translucides.
- **Ambiance casino** (`Ambiance.tsx`) : néon « BLACKJACK » repris par le bloom,
  guirlande d'ampoules colorées, comptoir de bar avec bouteilles, plante, murs.
- Caméra reculées pour cadrer croupier et décor ; éclairage chaud + appoints néon
  magenta/cyan ; cône volumétrique adouci ; étalonnage cartoon (saturation +25 %).

## Paris annexes et fun (v1.2)

- **Paris annexes** (side bets) validés par le serveur, en plus de la mise
  principale, configurables dans `shared/src/config.ts` (`sideBetMin/Max`,
  multiplicateurs) :
  - **Paire** : vos deux premières cartes forment une paire — simple 5:1,
    couleur 10:1, parfaite 25:1 (juge sur les 2 premières cartes, même en cas
    de dépassement ensuite) ;
  - **Bust croupier** : le croupier dépasse 21, payé 2:1.
  - Débit immédiat du solde, plafonné au solde restant ; ignorés sans mise
    principale ; message client `sidebet` validé (phase, joueur, montant, solde).
- **Moteur** : `pairTier()` et règlement des annexes dans `settle()`
  (`shared/src/engine.ts`), couverts par `shared/test/sidebets.test.ts`.
- **HUD** : panneau « Paris annexes » pendant les mises (+5/+10/+25, X pour
  annuler), boutons de mise rapide **x2** et **Max**, résultats annexes dans
  la liste des joueurs et le bandeau de résultat.
- **Croupier réactif** (`Dealer.tsx`) : bulle de réaction au-dessus de sa tête
  (« Placez vos mises ! », « À toi, X ! », « Aïe… je dépasse ! », « Beau
  blackjack ! »…), dérivée de l'état public, apparition GSAP.
- **Badges flottants 3D** (`SceneBadges.tsx`, via drei `Html`) : total de main
  au-dessus des cartes, mise au-dessus des jetons, nom au-dessus des avatars.


