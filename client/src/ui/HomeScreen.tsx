import { LobbyWallet } from "./Wallet";
import { useRef, useState } from "react";
import { DEFAULT_CONFIG as rules, REFILL_AMOUNT } from "@blackjack/shared";
import type { ConnectionStatus } from "../net/useGameRoom";


import {lazy,Suspense} from "react";
import TableArt from "./TableArt";
const Runway=lazy(()=>import("../scene/Runway"));
import "./lobby.css";

interface Props {
  status: ConnectionStatus;
  error: string | null;
  onCreate: (name: string) => void;
  onJoin: (code: string, name: string) => void;
}

const paths = {
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0",
  book: "M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",
  plus: "M12 5V19M5 12H19",
  enter: "M13 4H20V20H13M3 12H15M10 7L15 12L10 17",
  key: "M14 13a5 5 0 1 0-3-3L3 18V21H7V18H10V16Z",
  arrow: "M4 12H20M14 6L20 12L14 18",
  lock: "M5 10H19V21H5ZM8 10V7a4 4 0 0 1 8 0V10M12 14V17",
  close: "M6 6L18 18M6 18L18 6",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export default function HomeScreen({ status, error, onCreate, onJoin }: Props) {
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem("blackjack3d.name") ?? "";
    } catch {
      return "";
    }
  });

  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("table") ?? "");
  const [joining, setJoining] = useState(Boolean(code));
  const [edited, setEdited] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = status === "connecting";

  return (
    <div className="lobby" onContextMenu={event=>event.preventDefault()}>
      <header>
        <div className="wordmark">
          <span aria-hidden="true">♠</span> The Dysino
        </div>
        <button className="guide" onClick={() => dialog.current?.showModal()}>
          <Icon name="book" /> Règles du jeu
        </button>
      </header>
      <main>
        <Suspense fallback={<TableArt/>}><Runway/></Suspense>
        <form
          className="salon"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            setEdited(false);
            try {
              localStorage.setItem("blackjack3d.name", name.trim());
            } catch {
              /* Stockage bloqué */
            }
            if (joining) onJoin(code.trim(), name.trim());
            else onCreate(name.trim());
          }}
        >
          <div className="eyebrow">
            <Icon name="lock" /> Casino privé
          </div>
          <h1>Jouer entre amis</h1>
          <p>Jusqu’à {rules.maxPlayers} joueurs · Casino · Party · 10 mini-jeux</p>
          <LobbyWallet />
          <div className="modes" role="group" aria-label="Accès au salon">
            {[false, true].map((mode) => (
              <button
                key={String(mode)}
                type="button"
                disabled={busy}
                aria-pressed={joining === mode}
                onClick={() => {
                  setJoining(mode);
                  setEdited(true);
                }}
              >
                <Icon name={mode ? "enter" : "plus"} />
                {mode ? "Rejoindre" : "Créer"}
              </button>
            ))}
          </div>
          <label htmlFor="pseudo">Pseudo</label>
          <div className="field">
            <Icon name="user" />
            <input
              id="pseudo"
              autoComplete="nickname"
              value={name}
              required
              pattern=".*\S.*"
              maxLength={20}
              readOnly={busy}
              placeholder="Votre pseudo"
              onChange={(event) => {
                setName(event.target.value);
                setEdited(true);
              }}
            />
          </div>
          {joining && (
            <>
              <label htmlFor="code">Code du salon</label>
              <div className="field">
                <Icon name="key" />
                <input
                  id="code"
                  value={code}
                  required
                  pattern=".*\S.*"
                  autoCapitalize="none"
                  spellCheck={false}
                  readOnly={busy}
                  placeholder="Code reçu"
                  autoComplete="off"
                  onChange={(event) => {
                    setCode(event.target.value);
                    setEdited(true);
                  }}
                />
              </div>
            </>
          )}
          {error && !edited && (
            <p role="alert">
              {/not found|not exist|invalid room/i.test(error)
                ? "Salon introuvable. Vérifiez le code reçu."
                : error}
            </p>
          )}
          <button className="start" disabled={busy}>
            {busy ? "Connexion…" : joining ? "Rejoindre le salon" : "Créer un salon"}
            {!busy && <Icon name="arrow" />}
          </button>
          <small>
            {joining
              ? "Retrouve tes amis dans le casino."
              : "Partagez le code du salon pour inviter vos amis."}
          </small>
        </form>
      </main>
      <footer>
        <span aria-hidden="true">♠ ♥ ♦ ♣</span>Jetons fictifs uniquement
      </footer>
      <dialog ref={dialog} className="salon" aria-labelledby="rules">
        <button aria-label="Fermer" onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
        <h2 id="rules">Règles du jeu</h2>
        <h3>Dans le salon</h3><p>Ouvrez les emotes avec G, puis choisissez un geste de 1 à 6. Au lounge, utilisez E pour vous asseoir ou vous lever.</p><p>Déplacez-vous avec ZQSD, les flèches ou le joystick. Touchez une destination pour y marcher. Interagissez avec E. Retirez des espèces au distributeur pour vos achats. Un jeton vaut une unité. Les espèces comptent dans le plafond de recharge.</p><h3>Vos jetons</h3>
        <p>
          Un nouveau profil reçoit {rules.startingChips.toLocaleString("fr-FR")} jetons. Sous ce seuil, le serveur ajoute {REFILL_AMOUNT} jetons par minute, même hors ligne, jusqu’à ce plafond. Vos gains au-delà restent acquis. Gardez le même
          navigateur et ouvrez une table à la fois.
        </p>
        <h3>Dysino Party</h3>
        <p>Dans le salon, cliquez tous sur Party. Le premier arrivé choisit une épreuve ou le tournoi en cinq manches. Déplacez-vous avec les flèches, sautez avec Espace et utilisez E pour agir. Le tribunal et l’imposteur demandent au moins trois joueurs.</p>
        <h3>Jackpot</h3>
        <p>Rejoignez les machines à côté du distributeur. Misez 5, 10 ou 25 jetons fictifs. Deux symboles identiques rendent la mise. Trois symboles identiques rapportent de 10 à 30 fois la mise, mise comprise.</p>
        <h3>Roulette européenne</h3>
        <p>
          Choisissez un jeton et touchez une ou plusieurs cases avant la fin des 20 secondes. Vous
          pouvez miser jusqu’à la totalité de votre solde par tour. Un numéro exact rapporte 35 fois la mise, une
          douzaine ou une colonne 2 fois, les autres paris 1 fois. La mise gagnante est aussi rendue. Si
          le zéro sort, seul le pari sur le zéro gagne.
        </p>
        <h3>Blackjack</h3>

        <p>
          Battez le croupier sans dépasser 21. Les figures valent 10 et l’as vaut 1 ou 11. Un as et une
          carte de valeur 10 dès la distribution forment un blackjack.
        </p>
        <h3>Mises</h3>
        <p>
          Vous avez {rules.bettingDurationMs / 1000} secondes pour miser au moins {rules.minBet}{" "}
          jetons, dans la limite de votre solde. La mise est automatique à la fin du décompte. Sans mise,
          vous passez la manche.
        </p>
        <h3>Votre tour</h3><p>Une paire de même rang permet un split si vous avez de quoi poser une seconde mise identique. Chaque main peut être doublée. Un 21 après split paie 1 pour 1.</p>
        <p>
          Tirez une carte, restez sur votre total ou doublez votre mise avec vos deux premières cartes
          pour recevoir une seule carte. Après {rules.decisionDurationMs / 1000} secondes, vous restez
          automatiquement.
        </p>
        <h3>Résultat</h3>
        <p>
          Le croupier s’arrête à 17 ou plus. Une victoire rapporte votre mise, un blackjack rapporte{" "}
          {rules.blackjackPayout.toLocaleString("fr-FR")} fois votre mise. En cas d’égalité, vous
          récupérez votre mise.
        </p>
      </dialog>
    </div>
  );
}
