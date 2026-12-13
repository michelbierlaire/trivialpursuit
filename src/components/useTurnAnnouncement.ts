import { useCallback, useEffect, useRef } from "react";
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
  const cancel = useRef<(() => void) | null>(null);

  const announce = useCallback(
    (nextTurn: string, playerName: string, welcome = false) => {
      if (nextTurn === lastTurn.current) return;
      cancel.current?.();
      if (muted) {
        lastTurn.current = nextTurn;
        return;
      }

      const speech = window.speechSynthesis;
      if (!speech || typeof SpeechSynthesisUtterance === "undefined") return;
      const voice = localFrenchVoice(speech);
      if (!voice) return;

      const message = new SpeechSynthesisUtterance(
        `${welcome ? "Bienvenue ! " : ""}À toi de jouer, ${playerName} !`,
      );
      message.lang = voice.lang;
      message.voice = voice;
      const stop = () => {
        cancel.current = null;
        speech.cancel();
      };
      message.onend = message.onerror = () => {
        if (cancel.current === stop) cancel.current = null;
      };
      cancel.current = stop;
      lastTurn.current = nextTurn;
      speech.speak(message);
    },
    [muted],
  );

  useEffect(() => {
    if (!turn || muted) {
      cancel.current?.();
      lastTurn.current = turn;
    } else if (name) {
      announce(turn, name);
    }
  }, [announce, turn, name, muted]);

  useEffect(() => () => cancel.current?.(), []);

  return (started: GameState) => {
    const first = started.players[started.activeIndex]!;
    announce(JSON.stringify([started.id, first.id]), first.name, true);
  };
}
