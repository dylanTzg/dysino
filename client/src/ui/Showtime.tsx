import { tr, useLanguage, setLanguage } from "../i18n";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_MUSIC_VOLUME,
  getAudioState,
  mute,
  setMusicEnabled,
  setMusicVolume,
  setSfxVolume,
  subscribeAudio,
  sfx,
} from "../net/sfx";

function useAudioState() {
  return useSyncExternalStore(subscribeAudio, getAudioState, getAudioState);
}

export function SoundButton() {
  const { muted: off } = useAudioState();
  return (
    <button
      className="sound-button"
      type="button"
      aria-label={off ? tr("Activer les sons") : tr("Couper les sons")}
      title={off ? tr("Activer les sons") : tr("Couper les sons")}
      onClick={() => mute(!off)}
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

/** Contrôle commun à l'accueil, au salon et aux tables. */
export function MusicControls() {
  const language = useLanguage();
  const state = useAudioState();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const enabled = state.musicEnabled && !state.muted && state.musicVolume > 0;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggleMusic() {
    if (state.muted) {
      mute(false);
      if (!state.musicEnabled) setMusicEnabled(true);
      if (state.musicVolume <= 0) setMusicVolume(DEFAULT_MUSIC_VOLUME);
    } else if (state.musicEnabled && state.musicVolume > 0) {
      setMusicEnabled(false);
    } else {
      setMusicEnabled(true);
      if (state.musicVolume <= 0) setMusicVolume(DEFAULT_MUSIC_VOLUME);
    }
  }

  return (
    <div className="music-controls" ref={root}>
      <button type="button" className="language-toggle"
        title={language === "fr" ? "English" : "Français"}
        aria-label={language === "fr" ? "Switch to English" : "Passer en français"}
        onClick={() => setLanguage(language === "fr" ? "en" : "fr")}>
        {language === "fr" ? "EN" : "FR"}
      </button>
      <button
        type="button"
        className="music-toggle"
        aria-label={enabled ? tr("Couper la musique") : tr("Activer la musique")}
        aria-pressed={enabled}
        title={enabled ? tr("Couper la musique") : tr("Activer la musique")}
        onClick={toggleMusic}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 18V5l10-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="16" cy="16" r="3" />
          {!enabled && <path d="M3 3l18 18" />}
        </svg>
      </button>
      <button
        type="button"
        className="music-settings"
        aria-label={open ? tr("Fermer les réglages audio") : tr("Ouvrir les réglages audio")}
        aria-expanded={open}
        title={tr("Réglages audio")}
        onClick={() => setOpen((value) => !value)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" />
        </svg>
      </button>
      {open && (
        <div className="audio-panel" role="group" aria-label={tr("Réglages audio")}>
          <strong>{tr("Ambiance sonore")}</strong>
          <label>
            <span> {tr("Musique")} <output>{Math.round(state.musicVolume * 100)} %</output>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={state.musicVolume}
              aria-label={tr("Volume de la musique")}
              onChange={(event) => setMusicVolume(Number(event.target.value))}
            />
          </label>
          <label>
            <span> {tr("Effets")} <output>{Math.round(state.sfxVolume * 100)} %</output>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={state.sfxVolume}
              aria-label={tr("Volume des effets sonores")}
              onChange={(event) => setSfxVolume(Number(event.target.value))}
            />
          </label>
          <button type="button" className="audio-master" onClick={() => mute(!state.muted)}>
            {state.muted ? tr("Réactiver tous les sons") : tr("Couper tous les sons")}
          </button>
          <small>
            {state.muted
              ? tr("Tous les sons sont coupés")
              : state.musicEnabled
                ? tr("Nappes et rythmes générés en direct")
                : tr("Musique en pause")}
          </small>
        </div>
      )}
    </div>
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
      <span aria-hidden="true">{net > 0 ? "★" : net < 0 ? "☂" : "≈"}</span> {tr(jokes[mood][round % 3]!)}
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
