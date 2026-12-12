const feminineNames =
  /\b(?:amelie|audrey|aurelie|chantal|julie|lea|marie|mylene|roxane|virginie)\b/;

export function localFrenchVoice(speech: SpeechSynthesis | undefined) {
  return speech?.getVoices().find((voice) => {
    const name = voice.name
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase();
    return (
      voice.localService &&
      /^fr(?:-|$)/i.test(voice.lang) &&
      feminineNames.test(name)
    );
  });
}
