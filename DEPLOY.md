# Déploiement sur VM : Oracle Cloud + tunnel Cloudflare

> **Option sans carte bancaire** : pour jouer sans rien payer ni donner de carte,
> utilisez le tunnel Cloudflare depuis votre PC — voir « Inviter des amis depuis
> chez eux » dans le README (`pnpm amis:cloudflare`). Ce guide-ci
> décrit l'étape suivante : un serveur allumé 24/7 sur une VM gratuite, qui
> demande une carte bancaire chez Oracle (vérification d'identité, sans
> prélèvement sur l'offre Always Free).

Architecture de la VM (gratuite à vie, sans compte Cloudflare ni nom de domaine) :

```
Joueurs (navigateur)
        │ HTTPS / WSS
        ▼
URL publique https://xxx.trycloudflare.com   (tunnel Cloudflare rapide)
        │
        ▼
VM Oracle Cloud Always Free (Ubuntu 24.04, gratuite à vie)
        ├── cloudflared : tunnel sortant vers Cloudflare (aucun port à ouvrir)
        └── Serveur Colyseus (port local 2567) :
            ├── sert le client 3D compilé (client/dist)
            ├── WebSocket du jeu (blackjack, roulette, hall)
            ├── API /api (comptes et sessions)
            └── sonden /health
```

- **Un seul lien à partager** : la page, le WebSocket et les soldes sont sur la même adresse.
- **Aucun port entrant à ouvrir** sur la VM : le tunnel est une connexion sortante.
- **Soldes persistants** : `server/.wallets/` vit sur le disque de la VM.
- L'URL publique change à chaque redémarrage du tunnel ou de la VM (comme Pinggy
  aujourd'hui) : relance `deploy/tunnel-url.sh` pour obtenir la nouvelle adresse.

## Étape 1 — Créer le compte Oracle Cloud (gratuit)

1. Va sur [signup.cloud.oracle.com](https://signup.cloud.oracle.com) et crée un
   compte « Oracle Cloud Free Tier ».
2. Il faut une **carte bancaire pour la vérification d'identité** : aucun
   prélèvement n'a lieu tant que tu restes sur les ressources « Always Free »
   (ne clique pas sur « Upgrade »).
3. Compte créé, connecte-toi sur [cloud.oracle.com](https://cloud.oracle.com).

## Étape 2 — Créer la VM gratuite

1. Menu **Compute → Instances → Create instance**.
2. **Name** : `dysino`.
3. **Image** : Ubuntu 24.04 (laisse celle proposée par défaut si c'est Ubuntu).
4. **Shape** : clique « Change Shape » et choisis :
   - **VM.Standard.A1.Flex** (processeur Ampere ARM) : mets **2 OCPUs** et
     **12 Go de mémoire** — c'est dans l'offre Always Free. (Évite
     E2.1.Micro : 1 Go de RAM, trop juste pour compiler le client 3D.)
5. **Networking** : laisse « Create new virtual cloud network » et
   « Assign a public IPv4 address » cochés. **N'ajoute aucune règle
   d'ingress** : seul le port SSH 22 (déjà ouvert) est nécessaire, le tunnel
   Cloudflare est une connexion sortante.
6. **Clé SSH** : choisis « Generate a key pair for me » et **télécharge la clé
   privée** (`ssh-key-xxx.key`). Garde-la précieusement : c'est le seul moyen
   de te connecter à la VM.
7. **Create**. Attends 1-2 minutes que l'instance passe à « Running », puis
   note son **adresse IP publique** (page de l'instance).

## Étape 3 — Installer le jeu sur la VM

Depuis ton PC (Git Bash / WSL / terminal) :

```bash
ssh -i /chemin/vers/ssh-key-xxx.key ubuntu@ADRESSE_IP_DE_LA_VM
```

Puis, une fois connecté à la VM, une seule commande :

```bash
curl -fsSL https://raw.githubusercontent.com/dylanTzg/dysino/main/deploy/vm-setup.sh | bash
```

Le script installe Node.js 24, pnpm 12 et cloudflared, clone le dépôt, compile
le client 3D et démarre deux services systemd (`dysino-server` et
`dysino-tunnel`), activés au boot. Compte 5 à 10 minutes (la compilation du
client 3D est l'étape la plus longue).

Astuce : si tu te fais assister par un agent de codage, donne-lui l'IP de la
VM : il peut se connecter en SSH depuis ton PC avec ta clé et effectuer
l'installation à ta place.

## Étape 4 — Récupérer l'adresse du jeu et jouer

Sur la VM :

```bash
bash ~/dysino/deploy/tunnel-url.sh
```

Cette commande affiche l'URL publique du moment (du type
`https://xxx.trycloudflare.com`). Ouvre-la dans ton navigateur : le casino est
jouable, et le bouton « Copier le lien » partage la bonne adresse à tes amis.

**L'URL change à chaque redémarrage** de la VM ou du tunnel. Après un reboot,
relance `deploy/tunnel-url.sh` et partage la nouvelle adresse. (Plus tard, un
[tunnel nommé avec ton propre domaine](#aller-plus-loin) donnera une URL fixe.)

## Mises à jour du jeu

Sur la VM, après avoir poussé du code sur GitHub :

```bash
bash ~/dysino/deploy/update.sh
```

Cela fait `git pull`, réinstalle les dépendances, recompile le client et
redémarre le serveur. **Les soldes des joueurs ne sont pas touchés.**

## Soldes et sauvegardes

- Les soldes sont dans `~/dysino/server/.wallets/` (un fichier JSON par compte et le dossier accounts de PostgreSQL,
  ignoré par Git). Ce répertoire survit aux mises à jour et aux redémarrages.
- Arrête le serveur avant de copier le dossier entier depuis ton PC. Redémarre-le après la copie.

```bash
scp -i /chemin/vers/ssh-key-xxx.key -r ubuntu@ADRESSE_IP:~/dysino/server/.wallets ./sauvegarde-wallets
```

- Oracle se réserve le droit de récupérer les instances Always Free restées
  **inactives prolongées**. Ton serveur consomme peu de CPU entre les parties :
  garde une activité régulière sur la VM et des sauvegardes à jour.

## Commandes utiles sur la VM

```bash
sudo systemctl status dysino-server dysino-tunnel   # état des services
sudo journalctl -u dysino-server -n 50 --no-pager    # logs du serveur
sudo journalctl -u dysino-tunnel -n 50 --no-pager   # logs du tunnel (dont l'URL)
sudo systemctl restart dysino-server                 # redémarrer le jeu
```

## Aller plus loin (optionnel, plus tard)

- **URL fixe** : avec un nom de domaine (≈ 10 €/an) et un compte Cloudflare
  gratuit, remplace le tunnel rapide par un tunnel nommé
  (`cloudflared tunnel create dysino` + route DNS) : l'adresse
  `https://play.tondomaine.fr` ne changera plus jamais.
- **Client séparé sur Cloudflare Pages** : possible, mais déconseillé ici —
  le portefeuille invité est associé à l'adresse du site, donc les joueurs
  auraient des soldes différents selon l'adresse utilisée.
