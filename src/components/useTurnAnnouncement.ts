import { useEffect, useRef } from "react";
import type { GameState } from "../engine/game";
import { localFrenchVoice } from "./speech";

export function useTurnAnnouncement(game: GameState | null, muted: boolean) {
  const player =
    game && game.stage.phase !== "game-over"
      ? game.players[game.activeIndex]
      : undefined;
  const turn = game && player ? JSON.stringify([game.id, player.id]) : null;
  const name = player?.name;
  const lastTurn = useRef(turn);

  useEffect(() => {
    const changed = turn !== lastTurn.current;
    lastTurn.current = turn;
    if (!changed || !name || muted) return;

    const speech = window.speechSynthesis;
    if (!speech || typeof SpeechSynthesisUtterance === "undefined") return;
    const voice = localFrenchVoice(speech);
    if (!voice) return;

    const announcement = new SpeechSynthesisUtterance(
      `À toi de jouer, ${name} !`,
    );
    announcement.lang = voice.lang;
    announcement.voice = voice;
    let pending = true;
    announcement.onend = announcement.onerror = () => {
      pending = false;
    };
    speech.speak(announcement);
    return () => {
      if (pending) speech.cancel();
    };
  }, [turn, name, muted]);
}
