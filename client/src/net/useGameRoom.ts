import { tr } from "../i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRoom, useRoomState } from "@colyseus/react";
import type { Room } from "@colyseus/sdk";
import type {
  Card,

  RouletteSnapshot,
  Wager,
  ClientHand,
  ClientPlayer,
  ClientState,
  PlayerAction,
  RoomPhase,
  SideBetKind,
} from "@blackjack/shared";
import {
  type Access,
  clearReconnectInfo,
  gameClient,
  loadReconnectInfo,
  saveReconnectInfo,
} from "./client";

type JoinIntent =
  | { mode: "idle" }

  | { mode: "join"; name: string; access: Access }
  | { mode: "reconnect" };

export type ConnectionStatus = "idle" | "connecting" | "joined" | "error";

export interface GameRoom {
  room?: Room<any,any>;
  status: ConnectionStatus;
  error: string | null;
  snapshot: ClientState | null;
  selfId: string;
  watching:boolean;
  tableCode: string;
  roulette: RouletteSnapshot | null;
  sendRoulette: (action: Wager | "clear" | "undo") => void;
  resume: (name:string)=>void;
  join: (access:Access, name: string) => void;
  leave: () => void;
  sendFollow: (target: string, amount: number) => void;
  sendBet: (amount: number) => void;
  sendSideBet: (kind: SideBetKind, amount: number) => void;
  sendAction: (action: PlayerAction) => void;
}

/** Convertit les collections du snapshot (Map / objet / tableau) en entrée simple. */
function collectionEntries(value: unknown): [string, any][] {
  if (!value) return [];
  if (value instanceof Map) return [...value.entries()].map(([k, v]) => [String(k), v]);
  if (Array.isArray(value)) {
    return value.map((v, i) => [String(v?.id ?? i), v]);
  }
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>);
  return [];
}

function normalizeCards(value: unknown): Card[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((c) => c && typeof c.rank === "string" && typeof c.suit === "string")
    .map((c) => ({ rank: c.rank, suit: c.suit }) as Card);
}

function normalizeHands(value: unknown, fallback: ClientHand): ClientHand[] {
  const rawHands = Array.isArray(value) ? value : [];
  const hands = rawHands
    .map((hand): ClientHand | null => {
      if (!hand || typeof hand !== "object") return null;
      return {
        bet: Number(hand.bet ?? 0),
        cards: normalizeCards(hand.cards),
        stood: Boolean(hand.stood),
        doubled: Boolean(hand.doubled),
        result: (typeof hand.result === "string" ? hand.result : "") as ClientHand["result"],
        payout: Number(hand.payout ?? 0),
        fromSplit: Boolean(hand.fromSplit),
      };
    })
    .filter((hand): hand is ClientHand => hand !== null);
  return hands.length > 0 ? hands : [fallback];
}

/** Normalise le snapshot brut du SDK en ClientState typé et stable. */
function normalizeSnapshot(raw: any): ClientState | null {
  if (!raw || typeof raw !== "object") return null;
  const players: Record<string, ClientPlayer> = {};
  for (const [key, p] of collectionEntries(raw.players)) {
    if (!p) continue;
    const cards = normalizeCards(p.cards);
    const bet = Number(p.bet ?? 0);
    const stood = Boolean(p.stood);
    const doubled = Boolean(p.doubled);
    const result = (typeof p.result === "string" ? p.result : "") as ClientPlayer["result"];
    const payout = Number(p.payout ?? 0);
    const hands = normalizeHands(p.hands, {
      bet,
      cards,
      stood,
      doubled,
      result,
      payout,
      fromSplit: false,
    });
    const requestedHand = Math.floor(Number(p.activeHand ?? 0));
    const activeHand = Number.isFinite(requestedHand)
      ? Math.max(0, Math.min(hands.length - 1, requestedHand))
      : 0;
    players[key] = {
      id: typeof p.id === "string" ? p.id : key,
      name: typeof p.name === "string" ? p.name : "",
      seat: Number(p.seat ?? 0),
      skin:p.skin,extra:p.extra,chips: Number(p.chips ?? 0),
      refillAt: Number(p.refillAt ?? 0),
      bet,
      cards,
      stood,
      doubled,
      hands,
      activeHand,
      sittingOut: Boolean(p.sittingOut),
      connected: p.connected !== false,
      result,
      payout,
      sideBets: {
        pair: Number(p.sidePair ?? 0),
        dealerBust: Number(p.sideDealerBust ?? 0),
      },
      sideOutcomes: {
        pair: (typeof p.sidePairResult === "string"
          ? p.sidePairResult
          : "") as ClientPlayer["sideOutcomes"]["pair"],
        dealerBust: (typeof p.sideDealerBustResult === "string"
          ? p.sideDealerBustResult
          : "") as ClientPlayer["sideOutcomes"]["dealerBust"],
      },
      sidePayout: Number(p.sidePayout ?? 0),
      follow: p.followTarget ? {
        target: p.followTarget, name: p.followName,
        amount: Number(p.followAmount), payout: Number(p.followPayout),
      } : undefined,
    };
  }
  return {
    minBet: Number(raw.minBet) || undefined,
    phase: (raw.phase ?? "betting") as RoomPhase,
    round: Number(raw.round ?? 0),
    activePlayerId: typeof raw.activePlayerId === "string" ? raw.activePlayerId : "",
    phaseEndsAt: Number(raw.phaseEndsAt ?? 0),
    dealerHoleHidden: raw.dealerHoleHidden !== false,
    dealerBeat: Number(raw.dealerBeat ?? 0),
    dealerCards: normalizeCards(raw.dealerCards),
    shoeRemaining: Number(raw.shoeRemaining ?? 0),
    players,
  };
}

/**
 * Accès à la table par invitation à usage unique et reconnexion automatique
 * (jeton persisté dans sessionStorage pour survivre à un rechargement).
 */
export function useGameRoom(): GameRoom {
  const stored = useMemo(() => loadReconnectInfo(), []);
  const [intent,setIntent]=useState<JoinIntent>({mode:"idle"});
  const [lastError, setLastError] = useState<string | null>(null);
  const watching=intent.mode==="join"?!!intent.access.watch:intent.mode==="reconnect"&&!!stored?.watch;
  const tableNumber=intent.mode==="join"?intent.access.number:stored?.number;
  const nameRef = useRef(stored?.name ?? "");
  // Invalide le filet de sécurité de leave() dès qu'une nouvelle session démarre.
  const sessionToken = useRef(0);

  const connect = useCallback((): Promise<Room<any, any>> => {
    if (intent.mode === "join") {
      nameRef.current = intent.name;
      return gameClient.joinById(intent.access.id, {ticket:intent.access.ticket});
    }
    // mode "reconnect" : stored est garanti présent par connectOrNull.
    return gameClient.reconnect(stored!.token);
  }, [intent, stored]);

  // useRoom attend null (et non un callback retournant null) pour ne pas se connecter.
  const connectOrNull =
    intent.mode === "idle" || (intent.mode === "reconnect" && !stored) ? null : connect;

  const { room, error, isConnecting } = useRoom(connectOrNull, [connectOrNull]);

  // Persiste le jeton de reconnexion dès que la room est jointe.
  useEffect(() => {
    if (!room) return;
    saveReconnectInfo({ token: room.reconnectionToken, name: nameRef.current,watch:watching,number:tableNumber });
  }, [room]);

  // Réarmer aussi une entrée refusée, pour pouvoir retenter la même table.
  useEffect(() => {
    if (!error || intent.mode === "idle") return;
    setLastError(error instanceof Error ? error.message : String(error));
    clearReconnectInfo();
    setIntent({ mode: "idle" });
  }, [error, intent.mode]);

  // Départ effectif de la room (expulsion, room disposée) : retour à l'accueil.
  useEffect(() => {
    if (!room) return;
    const onLeave = () => {
      clearReconnectInfo();
      setIntent({ mode: "idle" });
    };
    room.onLeave(onLeave);
    return () => room.onLeave.remove(onLeave);
  }, [room]);

  const raw = useRoomState(room as Room<any, any> | undefined) as unknown;
  const roulette = useMemo(() => {
    const data = raw as (RouletteSnapshot & { game?: string }) | undefined;
    if (data?.game !== "roulette") return null;
    return {
      ...data,
      players: Object.fromEntries(collectionEntries(data.players)),
    } as RouletteSnapshot;
  }, [raw]);
  const snapshot = useMemo(() => (roulette ? null : normalizeSnapshot(raw)), [raw, roulette]);

  const resume=(name:string)=>{
    sessionToken.current++;
    if(stored?.name===name)setIntent({mode:"reconnect"});
    else clearReconnectInfo();
  };
  const join=(access:Access,name:string)=>{
    sessionToken.current++;
    setLastError(null);
    setIntent({mode:"join",name,access});
  };

  const leave = useCallback(() => {
    clearReconnectInfo();
    if (room) {
      void room.leave();
      // Filet de sécurité : sur une connexion morte, l'événement onLeave peut ne
      // jamais arriver et laisser l'utilisateur bloqué sur la table. On force la
      // sortie après un court délai, sauf si une nouvelle session a démarré.
      const token = ++sessionToken.current;
      window.setTimeout(() => {
        if (sessionToken.current === token) setIntent({ mode: "idle" });
      }, 2000);
    } else setIntent({ mode: "idle" });
  }, [room]);

  const sendBet = useCallback(
    (amount: number) => {
      room?.send("bet", { amount });
    },
    [room],
  );

  const sendSideBet = useCallback(
    (kind: SideBetKind, amount: number) => {
      room?.send("sidebet", { kind, amount });
    },
    [room],
  );

  const sendAction = useCallback(
    (action: PlayerAction) => {
      room?.send("action", { action });
    },
    [room],
  );

  const status: ConnectionStatus = room
    ? "joined"
    : error
      ? "error"
      : isConnecting || intent.mode !== "idle"
        ? "connecting"
        : "idle";

  return {
    room,
    status,
    error: error?.message ?? lastError,
    snapshot,
    roulette,
    sendRoulette: (action) => room?.send("roulette", action),
    selfId: room?.sessionId ?? "",
    watching,
    tableCode: tableNumber===2 ? tr("Table VIP") : tr("Table standard"),
    resume,
    join,
    leave,
    sendFollow: (target, amount) => room?.send("follow", { target, amount }),
    sendBet,
    sendSideBet,
    sendAction,
  };
}
