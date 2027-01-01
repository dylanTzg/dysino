import { tr } from "../i18n";
import { formatChips } from "../formatChips";
import { useState, type FormEvent } from "react";
import type { Visitor } from "@blackjack/shared";

interface Props {
  directId?: string;
  onCancel?: () => void;
  people: Visitor[];
  selfId: string;
  chips: number;
  busy: boolean;
  onTransfer: (to: string, amount: number) => void;
}

export default function TransferPanel({ directId, onCancel, people, selfId, chips, busy, onTransfer }: Props) {
  const [recipientId, setRecipientId] = useState<string | null>(null);
  const [amount, setAmount] = useState("20");
  const recipients = people.filter((person) => person.id !== selfId);
  const recipient = recipients.find((person) => person.id === recipientId);
  const value = Number(amount);
  const validAmount = Number.isSafeInteger(value) && value > 0;
  const valid = Boolean(recipient && !recipient.table && validAmount && value <= chips && !busy);

  function selectRecipient(id: string) {
    setRecipientId((current) => (current === id ? null : id));
    setAmount("20");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || !recipient) return;
    onTransfer(recipient.id, value);
  }

  const direct = recipients.find(person => person.id === directId);
  if (directId && (!direct || direct.table)) {
    return <p role="status">{direct ? tr("Ce joueur est à une table. Attends son retour.") : tr("Ce joueur a quitté le salon.")}</p>;
  }
  return (
    <div className="transfer-panel">
      {direct ? (
        !recipient && <button className="transfer-confirm" onClick={() => selectRecipient(direct.id)}> {tr("Transférer des jetons")} </button>
      ) : recipients.length === 0 ? (
        <p className="transfer-empty">{tr("Invite un ami dans le salon pour pouvoir lui envoyer des jetons.")}</p>
      ) : (
        <div className="transfer-recipients" role="group" aria-label={tr("Choisir le destinataire")}>
          {recipients.map((person) => (
            <button
              type="button"
              key={person.id}
              aria-pressed={recipientId === person.id}
              disabled={busy || Boolean(person.table)}
              onClick={() => selectRecipient(person.id)}
            >
              <span>{person.name}</span>
              <small>{person.table || tr("Dans le salon")}</small>
            </button>
          ))}
        </div>
      )}

      {recipient && (
        <form className="transfer-form" onSubmit={submit}>
          <label htmlFor="transfer-amount">{tr("Montant pour")} {recipient.name}</label>
          <input
            id="transfer-amount"
            type="number"
            min="1"
            max={chips}
            step="1"
            inputMode="numeric"
            value={amount}
            disabled={busy}
            aria-describedby={`transfer-help${!validAmount || value > chips ? " transfer-error" : ""}`}
            onChange={(event) => setAmount(event.target.value)}
          />
          <div className="hall-presets" aria-label={tr("Montants rapides")}>
            {[20, 50, 100].map((preset) => (
              <button type="button" key={preset} disabled={busy || preset > chips} onClick={() => setAmount(String(preset))}>
                {preset}
              </button>
            ))}
          </div>
          <p id="transfer-help" className="transfer-help"> {tr("Tu disposes de")} {formatChips(chips)} {tr("jetons fictifs.")} </p>
          {(!validAmount || value > chips) && (
            <p id="transfer-error" className="transfer-error" role="alert">
              {!validAmount
                ? tr("Saisis un montant entier supérieur à zéro.")
                : `${tr("Solde insuffisant. Tu peux envoyer au maximum")} ${formatChips(chips)} ${tr("jetons")}.`}
            </p>
          )}
          <div className="transfer-actions">
            <button type="submit" className="transfer-confirm" disabled={!valid} aria-busy={busy}>
              {busy ? tr("Transfert en cours…") : `${tr("Envoyer")} ${validAmount ? formatChips(value) : 0} ${tr("jetons à")} ${recipient.name}`}
            </button>
            <button type="button" disabled={busy} onClick={onCancel ?? (() => setRecipientId(null))}> {tr("Annuler")} </button>
          </div>
        </form>
      )}
    </div>
  );
}
