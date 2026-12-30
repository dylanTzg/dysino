import { useEffect, useState } from "react";
import { muted, mute, sfx } from "../net/sfx";

export function SoundButton() {
  const [off, setOff] = useState(muted);
  return (
    <button
      className="sound-button"
      type="button"
      aria-label={off ? "Activer les sons" : "Couper les sons"}
      title={off ? "Activer les sons" : "Couper les sons"}
      onClick={() => {
        mute(!off);
        setOff(!off);
      }}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 9H7L12 5V19L7 15H3Z" />
        <path d={off ? "M16 10L21 15M21 10L16 15" : "M16 9Q19 12 16 15M19 6Q25 12 19 18"} />
      </svg>
    </button>
  );
}

const jokes = {
  win: ["Le croupier demande la VAR !", "Pas mal pour un humain !", "La moustache s’incline."],
  loss: [
    "Mon plan était pourtant parfait…",
    "Je vais accuser le tapis.",
    "Tout se passait bien avant la fin.",
  ],
  push: ["On fait comme si de rien n’était ?", "Match nul, coiffure intacte.", "Tout ça pour ça !"],
};

export function ReactionLine({ net, round }: { net: number; round: number }) {
  const mood = net > 0 ? "win" : net < 0 ? "loss" : "push";
  return (
    <div className="reaction-line" data-mood={mood}>
      <span aria-hidden="true">{net > 0 ? "★" : net < 0 ? "☂" : "≈"}</span> {jokes[mood][round % 3]}
    </div>
  );
}

export function useSuspenseSound(phase: string, endsAt: number) {
  useEffect(() => {
    if (phase === "dealer") {
      sfx.thump();
      const timer = setInterval(sfx.thump, 730);
      return () => clearInterval(timer);
    }
    if (phase !== "spinning") return;
    let timer: number;
    function roll() {
      const left = endsAt - Date.now();
      if (left <= 0) return;
      sfx.tick();
      timer = window.setTimeout(roll, 48 + 310 * Math.pow(1 - Math.min(1, left / 6000), 3));
    }
    roll();
    return () => clearTimeout(timer);
  }, [phase, endsAt]);
}
