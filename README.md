# The Dysino — multijoueur navigateur

Le casino partagé accueille tous les comptes dans un seul salon. Après inscription, connectez-vous avec votre pseudo et votre mot de passe. Au blackjack et à la roulette, choisissez une des deux tables, puis « Jouer » ou « Regarder ». Les spectateurs ne prennent pas de place. Les deux échiquiers accueillent deux joueurs chacun.
**Jetons fictifs uniquement — aucun paiement, aucun argent réel.**

## Stack

| Couche | Technologie |
|---|---|
| Langage | TypeScript strict partout |
| Client | Vite, React 19, React Three Fiber, drei, Tailwind CSS 4, GSAP |
| Serveur | Node.js, Colyseus 0.18 (```colyseus/sdk` / ```colyseus/react` côté client) |
| Tests | Vitest |
| Modèles 3D | Générés procéduralement (canvas/three) — remplaçables par des `.glb` Blender |
| Persistance | PostgreSQL embarqué (PGlite) et portefeuilles sur disque |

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
pnpm test:casino  # neuf comptes sur un serveur temporaire et test de redémarrage
pnpm test         # tests Vitest (shared + server)
pnpm typecheck    # vérification TypeScript de tous les paquets
```

En développement, Vite relaie /api au serveur local. En production, lancez pnpm build puis pnpm --filter @blackjack/server start. Utilisez un seul processus, une origine HTTPS commune pour le site, les comptes et les WebSockets, et un disque persistant.

## Inviter des amis depuis chez eux

Sous Windows x64, ouvre le dossier [deploy/windows](deploy/windows). Double-clique sur **Jouer entre amis - Freebox direct.cmd** pour utiliser la redirection de port Freebox, ou sur **Jouer entre amis.cmd** (`pnpm amis`) pour utiliser le tunnel HTTPS Pinggy. Pinggy fonctionne sans redirection de port et son offre gratuite dure jusqu’à une heure par session.

Les autres tunnels restent accessibles depuis le terminal avec `pnpm amis:cloudflare` ou `pnpm build` suivi de `node deploy/windows/amis.mjs --localhost-run`. Laisse `VITE_COLYSEUS_URL` vide pour que le client utilise l’adresse publique affichée par le lanceur.

> **Incident connu (décembre 2026)** : les tunnels rapides Cloudflare
> (trycloudflare.com) subissent une panne mondiale côté Cloudflare depuis le
> 15/12/2026 — le tunnel s'établit mais le nom de domaine n'est pas publié dans
> le DNS (issue cloudflared #1835). Le lanceur Cloudflare est prêt et
> fonctionnera dès le rétablissement. localhost.run dégrade aussi parfois
> (attribution d'URL en plusieurs minutes, bande passante bridée) : en cas de
> souci, Pinggy reste l'option la plus fiable.

Ouvrez l’adresse HTTPS affichée et partagez-la avec vos amis. Le bouton « Copier le lien » donne accès au casino. Le serveur doit rester allumé. Si le lien du tunnel change, reconnectez-vous avec vos identifiants.

### Héberger depuis un PC connecté à une Freebox Pop

#### Accès direct si le port public 443 est disponible

**Jouer entre amis - Freebox direct.cmd** (ou `pnpm amis:freebox:direct`) lance le mode avec redirection de port. Caddy obtient et renouvelle le certificat Let’s Encrypt pour l’IPv4 publique. Les comptes et soldes sont partagés entre les lanceurs.

Réglage à faire une seule fois depuis la maison

Lance **Configurer Freebox.cmd** et accepte la demande administrateur de Windows. Le raccourci autorise le port TCP 8443 puis ouvre Freebox OS.

1. Dans [Freebox OS](http://mafreebox.freebox.fr), ouvre **Paramètres de la Freebox → Mode avancé → DHCP** et réserve un bail au PC. Utilise son adresse IPv4 locale (par exemple `192.168.1.85`).
2. Dans **Gestion des ports**, ajoute une redirection **TCP** du port externe **443** vers le port **8443** de ce PC, pour toutes les IP sources. Si le port 443 est hors de la plage de ton IPv4, demande une [IPv4 fixe full-stack](https://assistance.free.fr/articles/1758). Si le 443 est déjà utilisé par l’accès distant Freebox OS, change le port de cet accès avant de créer la redirection.
3. Si Caddy est absent, installe Caddy 2.10.1 ou supérieur dans le PATH, par exemple avec `scoop install caddy`.

Lance ensuite **Jouer entre amis - Freebox direct.cmd** et laisse la fenêtre ouverte. Le lanceur affiche l’adresse à partager. La première émission du certificat peut prendre un moment. Si la vérification depuis la maison échoue, essaie le lien sur un téléphone en 4G/5G. En cas de VPN ou d’échec de détection de l’adresse, utilise l’IPv4 de ton [Espace Abonné Freebox](https://assistance.free.fr/articles/1757) dans `DYSINO_FREEBOX_IP`. Le serveur du jeu reste sur le port 2567, et seule la redirection HTTPS vers Caddy est nécessaire.

### Sécurité en mode Freebox direct

Après une mise à jour, attends la fin des parties, arrête l'ancien lanceur avec Ctrl+C ou **Arreter Freebox direct.cmd** et relance **Jouer entre amis - Freebox direct.cmd**. Le jeu écoute sur `127.0.0.1:2567`. Caddy reçoit les connexions HTTPS sur le port TCP 8443. Garde uniquement la redirection de jeu TCP 443 vers 8443. Ne redirige pas le port 2567 et ne place pas le PC en DMZ.

Les inscriptions restent ouvertes. Les tentatives de connexion sont limitées par adresse et par pseudo pour cette adresse. Les connexions WebSocket et les messages en jeu sont aussi limités. La clé propriétaire s'utilise uniquement depuis le PC serveur via l'adresse locale indiquée plus bas. Les modérateurs se connectent normalement au jeu.

Le lien direct expose l'adresse publique de la Freebox. Ces protections ne peuvent pas empêcher une saturation de la ligne Internet. Arrête le lanceur quand la partie est terminée.

## Comptes et sauvegarde

Le mot de passe doit comporter 10 à 128 caractères. Le serveur utilise scrypt avec un sel aléatoire. « Rester connecté » conserve la session pendant 30 jours. Une nouvelle connexion remplace la précédente. Déconnectez-vous depuis le menu Salon. Pour récupérer un ancien profil invité, inscrivez-vous depuis son navigateur et son adresse d’origine avec l’option de reprise cochée. Un portefeuille ne peut être rattaché qu’une fois.

Le répertoire server/.wallets/ contient les soldes, l’inventaire et les compteurs de manches de blackjack et de roulette. Son sous-répertoire accounts contient les comptes PostgreSQL. Arrêtez le serveur avant de sauvegarder ou restaurer le répertoire entier. Les manches en cours restent en mémoire. Les statistiques comptent le résultat net de chaque manche misée, y compris les mises suivies et annexes.

### Administration

Créez d’abord votre compte normalement. Définissez DYSINO_ADMIN_KEY sur le serveur avec un secret aléatoire d’au moins 32 caractères. Depuis la machine du serveur, avec cette même variable dans le terminal, accordez le rôle à un compte existant en remplaçant PSEUDO par son nom.

```powershell
$headers = @{ Authorization = "Bearer $env:DYSINO_ADMIN_KEY"; "X-Dysino" = "1" }
$body = @{ name = "PSEUDO"; operation = "promote" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:2567/api/admin -ContentType application/json -Headers $headers -Body $body
```

Rechargez le casino et ouvrez Salon puis Administration pour consulter les statistiques, créditer un joueur hors table ou gérer les bannissements. Utilisez demote pour retirer le rôle. La clé peut être retirée après attribution du rôle. Aucun compte n’est administrateur par défaut.

## Jetons et parties

Le portefeuille du compte est commun aux jeux. Un joueur peut miser à une seule table à la fois. Il démarre à 1 000 jetons. Sous ce seuil, il récupère 10 jetons par minute, même hors ligne, sans dépasser 1 000 par recharge. Les gains au-dessus de 1 000 restent acquis. Au blackjack, quitter volontairement une manche engagée abandonne les mises. À la roulette, un tirage lancé est toujours réglé.

## Roulette européenne

Dans la salle 3D, choisissez un jeton et cliquez sur le tapis. La grille agrandie permet aussi de miser au clavier ou sur mobile. Le bouton « ? » donne accès aux règles et à la vue 2D. Le serveur attribue les places et détermine le résultat. La caméra suit la bille pendant le tirage, sauf si le système demande de réduire les animations.

La roulette accepte les mises entières dès 1 jeton sans plafond fixe et sans limite de places configurée. Le serveur clôt les mises après 24 secondes, tire un numéro de 0 à 36 puis règle les mises après six secondes de rotation. Chaque joueur peut engager tout son solde par tour. Les numéros pleins paient 35 contre 1, les douzaines et colonnes 2 contre 1, les chances simples 1 contre 1. Seul un plein sur zéro gagne quand le zéro sort.

## Blackjack (règles modifiables dans `shared/src/config.ts`)

- 1 à 7 joueurs contre le croupier, sabot de 8 jeux (416 cartes) remélangé sous 25 % restant.
- As = 1 ou 11, figures = 10. Le croupier tire jusqu'à 16 et **reste sur tout 17,
  y compris 17 souple**.
- Blackjack payé 3:2 (arrondi au jeton le plus proche), victoire 1:1, égalité remboursée.
- Actions : tirer, rester, doubler (sur les deux premières cartes).
- Le croupier vérifie son blackjack avant les joueurs quand sa carte visible est
  un as ou vaut 10.
- Une séparation de paire de même rang par joueur. Une seule carte sur chaque as séparé. Un 21 après séparation paie 1:1. Pas d’assurance ni d’abandon.
- 1 000 jetons de départ, mise minimale de 5, sans plafond fixe autre que le solde.

### Déroulé d'une manche

1. **Mises** : 24 s. Sans mise, le joueur passe la manche.
2. **Distribution** : 2 cartes par joueur, 2 au croupier dont une cachée.
3. **Tours des joueurs** : 32 s par décision puis « rester » automatique.
4. **Tour du croupier** : révélation de la carte cachée, tirage carte par carte.
5. **Paiement**, affichage des résultats (10 s), retour aux mises.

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
- `blockExoticSubdeps: false` — Colyseus tire ```colyseus/uwebsockets-transport`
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


