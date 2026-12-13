import { useCallback, useEffect, useRef, useState } from "react";

import { localFrenchVoice } from "./speech";

export function QuestionSpeech({
  prompt,
  disabled,
}: {
  prompt: string;
  disabled: boolean;
}) {
  const speech = window.speechSynthesis;
  const [voice, setVoice] = useState(() => localFrenchVoice(speech));
  const [help, setHelp] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!speech) return;
    const refresh = () => setVoice(localFrenchVoice(speech));
    speech.addEventListener("voiceschanged", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      speech.removeEventListener("voiceschanged", refresh);
      window.removeEventListener("focus", refresh);
      if (utterance.current) {
        utterance.current = null;
        speech.cancel();
      }
    };
  }, [speech]);

  const attempted = useRef(false);
  const speak = useCallback(
    (text: string, selectedVoice: SpeechSynthesisVoice) => {
      const next = new SpeechSynthesisUtterance(text);
      next.lang = selectedVoice.lang;
      next.voice = selectedVoice;
      function finish() {
        if (utterance.current !== next) return false;
        utterance.current = null;
        setReading(false);
        return true;
      }
      next.onend = finish;
      next.onerror = () => {
        if (finish()) setMessage("La lecture a échoué. Réessaie.");
      };
      utterance.current = next;
      setMessage("");
      setReading(true);
      speech.speak(next);
    },
    [speech],
  );

  useEffect(() => {
    if (disabled || !voice || typeof SpeechSynthesisUtterance === "undefined")
      return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || attempted.current || utterance.current) return;
      attempted.current = true;
      speak(prompt, voice);
    });
    return () => {
      cancelled = true;
    };
  }, [disabled, prompt, speak, voice]);

  if (!speech || typeof SpeechSynthesisUtterance === "undefined") return null;

  function stop() {
    utterance.current = null;
    speech.cancel();
    setReading(false);
  }

  function read(text: string) {
    const selectedVoice = localFrenchVoice(speech);
    setVoice(selectedVoice);
    if (!selectedVoice) {
      setHelp(true);
      setMessage("Aucune voix française féminine compatible détectée.");
      return;
    }
    attempted.current = true;
    speak(text, selectedVoice);
  }

  return (
    <div>
      {reading ? (
        <button className="subtle" onClick={stop}>
          Arrêter la lecture
        </button>
      ) : voice ? (
        <button
          className="subtle"
          disabled={disabled}
          onClick={() => read(prompt)}
        >
          Réécouter la question
        </button>
      ) : (
        <button
          className="subtle"
          aria-expanded={help}
          onClick={() => setHelp(!help)}
        >
          Configurer une voix française hors connexion
        </button>
      )}
      {help && (
        <div className="small">
          <p>
            Connecte l’appareil à Internet, puis télécharge une voix française
            féminine, par exemple Amélie, dans les réglages d’accessibilité.
            Reviens ici pour tester la voix.
          </p>
          <ul>
            <li>
              <a
                href="https://support.apple.com/fr-ch/guide/ipad/ipad9a247097/ipados"
                target="_blank"
                rel="noreferrer"
              >
                iPad · Réglages → Accessibilité → Lire et énoncer → Voix
              </a>
            </li>
            <li>
              <a
                href="https://support.apple.com/fr-ch/guide/mac-help/mchlp2290/mac"
                target="_blank"
                rel="noreferrer"
              >
                Mac · Réglages Système → Accessibilité → Lire et énoncer → Voix
                système
              </a>
            </li>
          </ul>
          <button
            className="subtle"
            disabled={disabled || reading}
            onClick={() =>
              read("La lecture des questions en français est prête.")
            }
          >
            Tester la voix
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
