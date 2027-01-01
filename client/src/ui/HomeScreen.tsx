import { tr } from "../i18n";
import type {Login} from "../net/client";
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
  onEnter:(form:Login)=>void;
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

export default function HomeScreen({ status, error, onEnter }: Props) {
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem("blackjack3d.name") ?? "";
    } catch {
      return "";
    }
  });

  const [password,setPassword]=useState("");
  const [register,setRegister]=useState(false);
  const [remember,setRemember]=useState(true);
  const [guest]=useState(()=>{try{return !!localStorage.getItem("dysino.guest")}catch{return false}});
  const [migrate,setMigrate]=useState(guest);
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
          <Icon name="book" /> {tr("Règles du jeu")} </button>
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
            onEnter({name:name.trim(),password,register,remember,migrate:register&&migrate});
          }}
        >
          <div className="eyebrow">
            <Icon name="lock" /> {tr("Casino partagé")} </div>
          <h1>{tr("Entrer au casino")}</h1>
          <p>{tr("Un seul salon · Profil sauvegardé")}</p>

          <div className="modes" role="group" aria-label={tr("Accès au salon")}>
            {[false, true].map((mode) => (
              <button
                key={String(mode)}
                type="button"
                disabled={busy}
                aria-pressed={register === mode}
                onClick={() => {
                  setRegister(mode);
                  setEdited(true);
                }}
              >
                <Icon name={mode ? "plus" : "enter"} />
                {mode ? tr("Inscription") : tr("Connexion")}
              </button>
            ))}
          </div>
          <label htmlFor="pseudo">{tr("Pseudo")}</label>
          <div className="field">
            <Icon name="user" />
            <input
              id="pseudo"
              autoComplete="username" minLength={2} autoCapitalize="none"
              value={name}
              required
              pattern=".*\S.*"
              maxLength={20}
              readOnly={busy}
              placeholder={tr("Votre pseudo")}
              onChange={(event) => {
                setName(event.target.value);
                setEdited(true);
              }}
            />
          </div>
          <label htmlFor="password">{tr("Mot de passe")}</label>
          <div className="field">
            <Icon name="key"/>
            <input id="password" type="password" required minLength={10} maxLength={128}
              placeholder={tr("10 caractères minimum")} autoComplete={register?"new-password":"current-password"}
              value={password} readOnly={busy} onChange={e=>{setPassword(e.target.value);setEdited(true)}}/>
          </div>
          <label className="account-check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>{tr("Rester connecté")}</label>
          {register&&guest&&<label className="account-check"><input type="checkbox" checked={migrate} onChange={e=>setMigrate(e.target.checked)}/>{tr("Reprendre mon profil invité sur cet appareil")}</label>}
          {error&&!edited&&<p role="alert">{tr(error)}</p>}
          <button className="start" disabled={busy}>
            {busy?tr("Connexion…"):register?tr("Créer mon compte"):tr("Se connecter")}
            {!busy&&<Icon name="arrow"/>}
          </button>
          <small>{register?tr("Un compte pour tous tes appareils."):tr("Retrouve tes amis et tes jetons.")}</small>
        </form>
      </main>
      <footer>
        <span aria-hidden="true">♠ ♥ ♦ ♣</span>{tr("Jetons fictifs uniquement")} </footer>
      <dialog ref={dialog} className="salon" aria-labelledby="rules">
        <button aria-label={tr("Fermer")} onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
        <h2 id="rules">{tr("Règles du jeu")}</h2>
        <h3>{tr("Dans le salon")}</h3><p>{tr("Ouvrez les emotes avec G, puis choisissez un geste de 1 à 6. Au lounge, utilisez E pour vous asseoir ou vous lever.")}</p><p>{tr("Déplacez-vous avec ZQSD, les flèches ou le joystick. Touchez une destination pour y marcher. Interagissez avec E. Retirez des espèces au distributeur pour vos achats. Un jeton vaut une unité. Les espèces comptent dans le plafond de recharge.")}</p><h3>{tr("Vos jetons")}</h3>
        <p> {tr("Un nouveau profil reçoit")} {rules.startingChips.toLocaleString(tr("fr-FR"))} {tr("jetons. Sous ce seuil, le serveur ajoute")} {REFILL_AMOUNT} {tr("jetons par minute, même hors ligne, jusqu’à ce plafond. Vos gains au-delà restent acquis. Retrouvez votre profil sur tous vos appareils. Une seule table à la fois.")} </p>
        <h3>Dysino Party</h3>
        <p>{tr("Dans le salon, cliquez tous sur Party. Le premier arrivé choisit une épreuve ou le tournoi en cinq manches. Déplacez-vous avec les flèches, sautez avec Espace et utilisez E pour agir. Le tribunal et l’imposteur demandent au moins trois joueurs.")}</p>
        <h3>Jackpot</h3>
        <p>{tr("Rejoignez les machines à côté du distributeur. Misez 5, 10 ou 25 jetons fictifs. Deux symboles identiques rendent la mise. Trois symboles identiques rapportent de 10 à 30 fois la mise, mise comprise.")}</p>
        <h3>{tr("Roulette européenne")}</h3>
        <p> {tr("Choisissez un jeton et touchez une ou plusieurs cases avant la fin des")} {rules.bettingDurationMs/1000} {tr("secondes. Vous pouvez miser de 1 jeton jusqu’à la totalité de votre solde par tour. Un numéro exact rapporte 35 fois la mise, une douzaine ou une colonne 2 fois, les autres paris 1 fois. La mise gagnante est aussi rendue. Si le zéro sort, seul le pari sur le zéro gagne.")} </p>
        <h3>Blackjack</h3>

        <p> {tr("La table accueille")} {rules.maxPlayers} {tr("joueurs avec")} {rules.decks} {tr("jeux de 52 cartes. Battez le croupier sans dépasser 21. Les figures valent 10 et l’as vaut 1 ou 11. Un as et une carte de valeur 10 dès la distribution forment un blackjack.")} </p>
        <h3>{tr("Mises")}</h3>
        <p> {tr("Vous avez")} {rules.bettingDurationMs / 1000} {tr("secondes pour miser au moins")} {rules.minBet}{" "} {tr("jetons, dans la limite de votre solde. La mise est automatique à la fin du décompte. Sans mise, vous passez la manche.")} </p>
        <h3>{tr("Votre tour")}</h3><p>{tr("Une paire de même rang permet un split si vous avez de quoi poser une seconde mise identique. Un seul split est permis. Les as séparés reçoivent une seule carte chacun. Un 21 après split paie 1 pour 1.")}</p>
        <p> {tr("Tirez une carte, restez sur votre total ou doublez votre mise avec vos deux premières cartes pour recevoir une seule carte. Après")} {rules.decisionDurationMs / 1000} {tr("secondes, vous restez automatiquement.")} </p>
        <h3>{tr("Résultat")}</h3>
        <p> {tr("Le croupier s’arrête à 17 ou plus. Une victoire rapporte votre mise, un blackjack rapporte")}{" "}
          {rules.blackjackPayout.toLocaleString(tr("fr-FR"))} {tr("fois votre mise (arrondi au jeton le plus proche). En cas d’égalité, vous récupérez votre mise.")} </p>
      </dialog>
    </div>
  );
}
