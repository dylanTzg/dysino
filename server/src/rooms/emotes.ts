import type { Room, Client } from "colyseus";
import { emotes } from "@blackjack/shared";

export function installEmotes(room: Room) {
  const last = new WeakMap<Client, number>();
  room.onMessage("emote", (client, id: unknown) => {
    const now = Date.now();
    if (!emotes.some((e) => e.id === id) || now - (last.get(client) ?? 0) < 1200) return;
    last.set(client, now);
    room.broadcast("emote", { sender: client.sessionId, id });
  });
}
