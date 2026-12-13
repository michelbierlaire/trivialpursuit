// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../src/App";
import { emptyWorkspace } from "../../src/storage/workspace";
import {
  emptyLibrary,
  bundledPack,
  reportQuestion,
} from "../../src/questions/bank";
import { createBoard } from "../../src/engine/board";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const select = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const begin = () => click("Commencer la partie");
function renderGame(words: number[] = [5, 4, 1, 4, 1, 4, 1, 4, 1, 4, 1, 5]) {
  let nextId = 0;
  render(
    <App
      randomSource={() => words.shift() ?? 0}
      idSource={() => "id-" + ++nextId}
    />,
  );
  select("Source des questions", "physical");
}
function land(id: string) {
  click(/Lancer le dé/);
  const destination = screen
    .getAllByRole("button", { name: /^Aller à la case / })
    .find((button) => button.getAttribute("data-destination") === id);
  expect(destination).toBeDefined();
  fireEvent.click(destination!);
}
function answer(correct: boolean) {
  const dialog = screen.getByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", {
      name: correct ? "Bonne réponse" : "Mauvaise réponse",
    }),
  );
}

test("French setup defaults to digital questions and offers both sources", () => {
  render(<App />);
  expect(
    screen.getByRole("heading", { name: "Culture générale" }),
  ).toBeTruthy();
  expect(screen.getByText("Cartes physiques", { exact: true })).toBeTruthy();
  select("Nombre de joueurs", "6");
  for (let i = 1; i <= 6; i++)
    expect(screen.getByLabelText("Nom du joueur " + i)).toBeTruthy();
  select("Nombre de joueurs", "1");
  expect(screen.queryByLabelText("Nom du joueur 2")).toBeNull();
  select("Mode de jeu", "quick");
  select("Difficulté", "3");
  select("Ordre de jeu", "manual");
  expect(screen.getByText("Source · Banque numérique")).toBeTruthy();
  begin();
  expect(screen.getByRole("heading", { name: "Plateau de jeu" })).toBeTruthy();
  expect(screen.getByTestId("player-a0").textContent).toContain("Joueur 1");
  expect(screen.getByText("Mode rapide")).toBeTruthy();
  expect(screen.getByText(/Parties et statistiques locales/)).toBeTruthy();
});

test("manual player order, distinct pawns and validation of names", () => {
  renderGame();
  change("Nom du joueur 1", " ");
  begin();
  expect(screen.getByRole("alert").textContent).toMatch(/nom/i);
  change("Nom du joueur 1", "Alice");
  change("Nom du joueur 2", "Bob");
  click("Monter le joueur 2");
  expect(
    (screen.getByLabelText("Nom du joueur 1") as HTMLInputElement).value,
  ).toBe("Bob");
  begin();
  expect(screen.getByTestId("active-player").textContent).toContain("Bob");
  expect(screen.getByTestId("player-a0").textContent).toContain("Bob");
  expect(screen.getByTestId("player-a1").textContent).toContain("Alice");
});

test("random ordering is supplied by the injected random source", () => {
  renderGame([0]);
  change("Nom du joueur 1", "Alice");
  change("Nom du joueur 2", "Bob");
  select("Ordre de jeu", "random");
  begin();
  expect(screen.getByTestId("active-player").textContent).toContain("Bob");
});

test("legal destinations, shared cells and oral adjudication without an answer display", () => {
  renderGame([0, 0, 0]);
  change("Nom du joueur 1", "Alice");
  change("Nom du joueur 2", "Bob");
  begin();
  expect(screen.getAllByTestId("pawn")).toHaveLength(2);
  click(/Lancer le dé/);
  expect(screen.getByRole("img", { name: "Dé : 1" })).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /^Aller à / })).toHaveLength(6);
  expect(screen.getAllByRole("button", { name: /^Case / })).toHaveLength(6);
  const cell = screen.getByRole("button", { name: /^Case 1 —/ });
  expect(cell.getAttribute("data-cell")).toBe("S(0,1)");
  expect(cell.textContent).toContain("1");
  const destination = screen.getByRole("button", {
    name: "Aller à la case 1 — Arts et littérature",
  });
  expect(destination.getAttribute("data-destination")).toBe("S(0,1)");
  fireEvent.click(cell);
  const modal = screen.getByRole("dialog");
  expect(
    within(modal).getByRole("heading", { name: "Arts et littérature" }),
  ).toBeTruthy();
  expect(within(modal).getByText(/lire.*carte physique/i)).toBeTruthy();
  expect(within(modal).queryByRole("button", { name: /révéler/i })).toBeNull();
  answer(false);
  expect(screen.getByTestId("active-player").textContent).toContain("Bob");
  land("S(0,1)");
  answer(true);
  expect(screen.getByTestId("active-player").textContent).toContain("Bob");
  expect(
    screen.getAllByTestId("pawn").map((p) => p.getAttribute("data-position")),
  ).toEqual(["S(0,1)", "S(0,1)"]);
  expect(screen.getByTestId("player-a1").textContent).toContain("1/1");
});

test("only the six wedge-earning stations display a triangle", () => {
  renderGame();
  begin();

  const board = screen.getByTestId("board");
  const markers = board.querySelectorAll(
    'polygon[data-testid="station-triangle"]',
  );
  expect(
    Array.from(markers, (marker) =>
      marker.closest("[data-cell]")?.getAttribute("data-cell"),
    ).sort(),
  ).toEqual(["R0", "R14", "R21", "R28", "R35", "R7"]);

  for (const marker of markers) {
    expect(
      marker
        .getAttribute("points")
        ?.trim()
        .split(/[\s,]+/),
    ).toHaveLength(6);
  }
});

test("center category selection, station award and reroll", () => {
  renderGame([5, 1, 1, 5]);
  begin();
  land("R0");
  expect(screen.getByRole("dialog").textContent).toContain("quartier");
  answer(true);
  expect(screen.getByTestId("player-a0").textContent).toContain("1/6");
  land("R2");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText(/Relance !/)).toBeTruthy();
  land("R0");
  expect(screen.getByRole("dialog").textContent).not.toContain(
    "Gagner un quartier",
  );
  answer(true);
  land("C");
  expect(
    screen.getByRole("heading", { name: "Choisir une catégorie" }),
  ).toBeTruthy();
  click("Histoire");
  answer(false);
  expect(screen.getByTestId("active-player").textContent).toContain("Joueur 2");
});

test("correcting a station verdict restores the player, wedge and answer counts until the next roll", () => {
  renderGame([5, 0]);
  change("Nom du joueur 1", "Alice");
  change("Nom du joueur 2", "Bob");
  begin();
  land("R0");
  answer(true);
  const correct = "Corriger la dernière réponse";
  expect(screen.getByTestId("player-a0").textContent).toContain("1/6");
  click(correct);
  expect(
    screen.getByText("Dernière réponse corrigée. Réponse incorrecte."),
  ).toBeTruthy();
  expect(screen.getByTestId("active-player").textContent).toContain("Bob");
  expect(screen.getByTestId("player-a0").textContent).toContain("0/6");
  expect(screen.getByTestId("player-a0").textContent).toContain("0/1");
  click(correct);
  expect(
    screen.getByText("Dernière réponse corrigée. Réponse correcte."),
  ).toBeTruthy();
  expect(screen.getByTestId("active-player").textContent).toContain("Alice");
  expect(screen.getByTestId("player-a0").textContent).toContain("1/6");
  expect(screen.getByTestId("player-a0").textContent).toContain("1/1");
  click(/Lancer le dé/);
  expect(screen.queryByRole("button", { name: correct })).toBeNull();
});

test("complete classic game with final-card categories in an arbitrary order", () => {
  renderGame();
  begin();
  for (let i = 0; i < 6; i++) {
    if (i > 0) land("R" + (7 * i - 2));
    land("R" + 7 * i);
    answer(true);
  }
  expect(screen.getByTestId("player-a0").textContent).toContain("6/6");
  land("C");
  expect(screen.getByRole("heading", { name: "Épreuve finale" })).toBeTruthy();
  expect(screen.getByRole("dialog").textContent).toMatch(
    /même carte physique/i,
  );
  click("Sports et loisirs");
  answer(true);
  click("Corriger la dernière réponse");
  expect(
    within(screen.getByRole("dialog")).getByRole("status").textContent,
  ).toBe("Dernière réponse corrigée.");
  click("Corriger la dernière réponse");
  expect(
    (
      screen.getByRole("button", {
        name: /Sports et loisirs — Répondue/,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  click("Histoire");
  answer(false);
  expect(
    (
      screen.getByRole("button", {
        name: /Histoire — Répondue/,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  click("Sciences et nature");
  answer(true);
  click("Arts et littérature");
  answer(true);
  expect(screen.getByRole("dialog").textContent).toContain(
    "4/6 questions répondues",
  );
  expect(screen.queryByRole("heading", { name: "Victoire !" })).toBeNull();
  click("Géographie");
  answer(true);
  click("Divertissement");
  answer(false);
  expect(screen.getByText("4 bonnes réponses sur 6.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Victoire !" })).toBeTruthy();
  expect(screen.getByText(/Joueur 1 remporte la partie/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Lancer le dé/ })).toBeNull();
});

test("failed final ends turn, retains six quarters and displays leave-center restriction", () => {
  renderGame();
  begin();
  for (let i = 0; i < 6; i++) {
    if (i > 0) land("R" + (7 * i - 2));
    land("R" + 7 * i);
    answer(true);
  }
  land("C");
  for (const category of [
    "Sports et loisirs",
    "Histoire",
    "Sciences et nature",
    "Arts et littérature",
  ]) {
    click(category);
    answer(false);
  }
  expect(screen.getByRole("dialog").textContent).toContain(
    "4/6 questions répondues",
  );
  expect(screen.getByTestId("active-player").textContent).toContain("Joueur 1");
  click("Géographie");
  answer(true);
  click("Divertissement");
  answer(true);
  expect(
    screen.getByText(/Épreuve finale échouée.*2 bonnes réponses sur 6/),
  ).toBeTruthy();
  expect(screen.getByTestId("active-player").textContent).toContain("Joueur 2");
  expect(screen.getByTestId("player-a0").textContent).toContain("6/6");
  expect(screen.getByText(/doit quitter le centre/i)).toBeTruthy();
  // Flipping this verdict makes the score 1/6. The attempt remains lost.
  click("Corriger la dernière réponse");
  expect(screen.getByText(/1 bonne réponse sur 6/)).toBeTruthy();
});

test("correcting the sixth final verdict changes the outcome at the threshold", () => {
  renderGame();
  begin();
  for (let i = 0; i < 6; i++) {
    if (i > 0) land("R" + (7 * i - 2));
    land("R" + 7 * i);
    answer(true);
  }
  land("C");
  for (const category of [
    "Géographie",
    "Arts et littérature",
    "Histoire",
    "Sports et loisirs",
    "Sciences et nature",
    "Divertissement",
  ]) {
    click(category);
    expect(
      screen.queryByRole("button", { name: "Corriger la dernière réponse" }),
    ).toBeNull();
    answer(
      ["Géographie", "Arts et littérature", "Divertissement"].includes(
        category,
      ),
    );
  }
  expect(screen.getByRole("heading", { name: "Victoire !" })).toBeTruthy();
  click("Corriger la dernière réponse");
  expect(screen.queryByRole("heading", { name: "Victoire !" })).toBeNull();
  expect(
    screen.getByText(/Épreuve finale échouée.*2 bonnes réponses sur 6/),
  ).toBeTruthy();
  click("Corriger la dernière réponse");
  expect(screen.getByRole("heading", { name: "Victoire !" })).toBeTruthy();
});

test("quick victory and session profile statistics, rename and use existing profile in next game", () => {
  renderGame();
  change("Nom du joueur 1", "Alice");
  select("Profil du joueur 1", "new");
  select("Mode de jeu", "quick");
  begin();
  for (let i = 0; i < 6; i++) {
    if (i > 0) land("R" + (7 * i - 2));
    land("R" + 7 * i);
    answer(true);
  }
  expect(screen.getByRole("heading", { name: "Victoire !" })).toBeTruthy();
  click("Profils et statistiques");
  const dialog = screen.getByRole("dialog");
  expect(
    within(dialog).getByText("Réponses justes").parentElement?.textContent,
  ).toContain("6/6");
  expect(
    within(dialog).getByText("Taux global").parentElement?.textContent,
  ).toMatch(/100\s?%/);
  expect(within(dialog).getByText("1 victoire")).toBeTruthy();
  fireEvent.change(within(dialog).getByLabelText("Nom du profil"), {
    target: { value: "Alicia" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Renommer" }));
  expect(within(dialog).getByText("Alicia")).toBeTruthy();
  click("Fermer");
  click("Nouvelle partie");
  const profileSelect = screen.getByLabelText(
    "Profil du joueur 1",
  ) as HTMLSelectElement;
  const existing = [...profileSelect.options].find(
    (o) => o.textContent === "Alicia",
  );
  expect(existing).toBeTruthy();
  select("Profil du joueur 1", existing!.value);
  expect(
    (screen.getByLabelText("Nom du joueur 1") as HTMLInputElement).value,
  ).toBe("Alicia");
});

test("rules dialog and abandonment require explicit confirmation", () => {
  renderGame();
  begin();
  click("Règles");
  expect(screen.getByRole("dialog").textContent).toMatch(
    /trois bonnes réponses/i,
  );
  click("Fermer");
  click("Abandonner la partie");
  expect(screen.getByRole("dialog").textContent).toMatch(/abandonner/i);
  click("Continuer la partie");
  expect(screen.getByRole("button", { name: /Lancer le dé/ })).toBeTruthy();
  click("Abandonner la partie");
  click("Confirmer l’abandon");
  expect(
    screen.getByRole("heading", { name: "Partie abandonnée" }),
  ).toBeTruthy();
});

test("text size is adjustable and the board offers keyboard destinations", () => {
  renderGame([0]);
  const size = screen.getByRole("button", { name: "Agrandir le texte" });
  expect(size.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(size);
  expect(
    screen
      .getByRole("button", { name: "Réduire le texte" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(
    document.querySelector(".app-shell")?.getAttribute("data-text-size"),
  ).toBe("large");
  begin();
  click(/Lancer le dé/);
  const cell = screen.getByRole("button", { name: /^Case 1 —/ });
  fireEvent.keyDown(cell, { key: "Enter" });
  expect(screen.getByRole("dialog")).toBeTruthy();
});

test("statistics display source and unknown difficulty; duplicate existing profiles are rejected", () => {
  renderGame([0]);
  click("Profils et statistiques");
  expect(screen.getByText(/Aucun profil permanent/)).toBeTruthy();
  click("Fermer");
  change("Nom du joueur 1", "Alice");
  select("Profil du joueur 1", "new");
  begin();
  land("S(0,1)");
  answer(true);
  click("Profils et statistiques");
  const dialog = screen.getByRole("dialog");
  expect(
    within(dialog).getByRole("heading", { name: "Par source" }),
  ).toBeTruthy();
  expect(within(dialog).getByTestId("source-physical").textContent).toMatch(
    /1\/1.*100\s?%/,
  );
  expect(within(dialog).getByTestId("difficulty-1").textContent).toMatch(
    /0\/0.*—/,
  );
  click("Fermer");
  click("Abandonner la partie");
  click("Confirmer l’abandon");
  click("Nouvelle partie");
  const id = [
    ...(screen.getByLabelText("Profil du joueur 1") as HTMLSelectElement)
      .options,
  ].find((o) => o.textContent === "Alice")!.value;
  select("Profil du joueur 1", id);
  select("Profil du joueur 2", id);
  begin();
  expect(screen.getByRole("alert").textContent).toMatch(/une fois/);
});

test("a failed save cannot commit a roll twice and retry preserves the original die", async () => {
  const { emptyWorkspace, withGame } =
    await import("../../src/storage/workspace");
  const { createGame } = await import("../../src/engine/game");
  const started = createGame({
    id: "g",
    startedAt: 1,
    mode: "classic",
    difficulty: "mixed",
    source: "physical",
    participants: [{ id: "a0", name: "Alice", pawn: "one" }],
  });
  const initial = withGame(emptyWorkspace(), started.state, started.events);
  let attempts = 0,
    rolls = 0;
  const repository = {
    load: async () => initial,
    commit: async () =>
      ++attempts === 1
        ? { ok: false as const, reason: "storage-error" as const }
        : { ok: true as const },
  };
  render(
    <App
      initialWorkspace={initial}
      repository={repository}
      randomSource={() => {
        rolls++;
        return 3;
      }}
    />,
  );
  const button = screen.getByRole("button", { name: /Lancer le dé/ });
  fireEvent.click(button);
  fireEvent.click(button);
  await screen.findByText("Enregistrement impossible");
  expect(rolls).toBe(1);
  expect(screen.getByRole("img", { name: "Dé non lancé" })).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }));
  await screen.findByRole("img", { name: "Dé : 4" });
  expect(rolls).toBe(1);
  expect(attempts).toBe(2);
});

const frenchVoice = { name: "Amélie", lang: "fr-FR", localService: true };

function mockSpeech(voices: (typeof frenchVoice)[] = [frenchVoice]) {
  const speech = Object.assign(new EventTarget(), {
    getVoices: vi.fn(() => voices),
    speak: vi.fn(),
    cancel: vi.fn(),
  });
  vi.stubGlobal("speechSynthesis", speech);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(readonly text: string) {}
    },
  );
  return speech;
}

test("announces a new player in a French feminine voice and silences later turns on demand", () => {
  const speech = mockSpeech([{ ...frenchVoice, name: "Thomas" }, frenchVoice]);
  renderGame([0, 0]);
  expect(
    screen
      .getByRole("button", { name: "Mode silencieux" })
      .getAttribute("aria-pressed"),
  ).toBe("false");
  change("Nom du joueur 1", "Alice");
  change("Nom du joueur 2", "Bob");
  begin();
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      text: "Bienvenue ! À toi de jouer, Alice !",
      voice: frenchVoice,
    }),
  );
  land("S(0,1)");
  expect(speech.speak).toHaveBeenCalledTimes(1);
  answer(false);
  expect(speech.speak).toHaveBeenLastCalledWith(
    expect.objectContaining({
      text: "À toi de jouer, Bob !",
      voice: frenchVoice,
    }),
  );
  click("Mode silencieux");
  expect(speech.cancel).toHaveBeenCalled();
  land("S(0,1)");
  answer(false);
  expect(speech.speak).toHaveBeenCalledTimes(2);
});

test("announces the first player immediately while the new game is being saved", async () => {
  const speech = mockSpeech();
  let finishSave!: () => void;
  const repository = {
    load: async () => emptyWorkspace(),
    commit: () =>
      new Promise<{ ok: true }>((resolve) => {
        finishSave = () => resolve({ ok: true });
      }),
  };
  render(<App repository={repository} idSource={() => "game"} />);
  change("Nom du joueur 1", "Alice");
  begin();

  expect(speech.speak).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ text: "Bienvenue ! À toi de jouer, Alice !" }),
  );
  finishSave();
  await screen.findByTestId("board");
  expect(speech.speak).toHaveBeenCalledTimes(1);
});

test("silencing an open digital question stops its reading", async () => {
  const speech = mockSpeech();
  renderGame([0]);
  select("Source des questions", "digital");
  begin();
  land("S(0,1)");
  await screen.findByRole("button", { name: "Arrêter la lecture" });
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Mode silencieux" }));
  expect(speech.cancel).toHaveBeenCalled();
  expect(
    dialog.queryByRole("button", { name: "Réécouter la question" }),
  ).toBeNull();
  fireEvent.click(dialog.getByRole("button", { name: "Mode silencieux" }));
  expect(
    await dialog.findByRole("button", { name: "Arrêter la lecture" }),
  ).toBeTruthy();
});

test.each([1, 2, 3, 4, 5, 6])("draws %i pips on the die", (face) => {
  renderGame([face - 1]);
  begin();
  expect(screen.getByRole("img", { name: "Dé non lancé" })).toBeTruthy();
  click(/Lancer le dé/);
  const die = screen.getByRole("img", { name: `Dé : ${face}` });
  expect(die.querySelectorAll("circle")).toHaveLength(face);
  expect(die.textContent).toBe("");
});

test("reads only the question automatically and stops on request or reveal", async () => {
  const speech = mockSpeech();
  renderGame([0]);
  select("Source des questions", "digital");
  begin();
  land("S(0,1)");

  await screen.findByRole("button", { name: "Arrêter la lecture" });
  expect(speech.speak).toHaveBeenCalledTimes(2);
  expect(speech.speak).toHaveBeenLastCalledWith(
    expect.objectContaining({
      text: screen.getByTestId("question-prompt").textContent,
      lang: "fr-FR",
      voice: frenchVoice,
    }),
  );
  expect(screen.queryByTestId("question-answer")).toBeNull();
  click("Arrêter la lecture");
  expect(speech.cancel).toHaveBeenCalledTimes(1);

  click("Réécouter la question");
  click("Révéler la réponse");
  expect(speech.cancel).toHaveBeenCalledTimes(2);
});

test("offers installation help and tests a French voice after it becomes available", () => {
  const speech = mockSpeech([
    { ...frenchVoice, localService: false },
    { ...frenchVoice, lang: "en-GB" },
    { ...frenchVoice, name: "Thomas" },
  ]);
  renderGame([0]);
  select("Source des questions", "digital");
  begin();
  land("S(0,1)");

  expect(
    screen.queryByRole("button", { name: "Réécouter la question" }),
  ).toBeNull();
  click("Configurer une voix française hors connexion");
  expect(screen.getByRole("link", { name: /^iPad/ })).toBeTruthy();
  expect(screen.getByRole("link", { name: /^Mac/ })).toBeTruthy();
  click("Tester la voix");
  expect(
    within(screen.getByRole("dialog")).getByRole("status").textContent,
  ).toMatch(/aucune voix française féminine/i);
  expect(speech.speak).not.toHaveBeenCalled();

  speech.getVoices.mockReturnValue([frenchVoice]);
  click("Tester la voix");
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      voice: frenchVoice,
      text: expect.stringMatching(/français/),
    }),
  );
  expect(screen.queryByTestId("question-answer")).toBeNull();
});

test("digital question reveals the answer only on demand and permits manual adjudication", () => {
  renderGame([0, 0, 0, 0]);
  select("Source des questions", "digital");
  select("Difficulté", "1");
  begin();
  land("S(0,1)");
  expect(screen.getByTestId("question-prompt")).toBeTruthy();
  expect(screen.queryByTestId("question-answer")).toBeNull();
  expect(screen.queryByRole("button", { name: "Bonne réponse" })).toBeNull();
  click("Révéler la réponse");
  expect(screen.getByTestId("question-answer")).toBeTruthy();
  answer(true);
  click("Passer aux cartes physiques");
  expect(screen.getByText("Source · Cartes physiques")).toBeTruthy();
});

test("digital final locks the source and preserves an unused card while revealing all six questions", async () => {
  const speech = mockSpeech();
  renderGame();
  begin();
  for (let i = 0; i < 6; i++) {
    if (i > 0) land("R" + (7 * i - 2));
    land("R" + 7 * i);
    answer(true);
  }
  click("Passer à la banque numérique");
  land("C");
  const prompt = screen.getByRole("dialog");
  expect(prompt.textContent).toContain("six questions numériques");
  expect(
    within(prompt).queryByRole("button", {
      name: "Passer aux cartes physiques",
    }),
  ).toBeNull();
  for (const c of [
    "Sports et loisirs",
    "Arts et littérature",
    "Sciences et nature",
    "Histoire",
    "Géographie",
    "Divertissement",
  ]) {
    click(c);
    expect(screen.queryByTestId("question-answer")).toBeNull();
    await screen.findByRole("button", { name: "Arrêter la lecture" });
    expect(speech.speak).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: screen.getByTestId("question-prompt").textContent,
      }),
    );
    click("Révéler la réponse");
    answer(true);
  }
  expect(screen.getByRole("heading", { name: "Victoire !" })).toBeTruthy();
  click("Questions");
  expect(screen.getByRole("dialog").textContent).toContain("6 déjà posées");
});

test("an exhausted category explicitly offers the physical source, without changing difficulty", () => {
  let library = emptyLibrary();
  const board = createBoard();
  const cell = board.vertices.find((v) => v.id === "S(0,1)")!;
  if (cell.kind !== "ordinary" && cell.kind !== "mastery")
    throw Error("fixture");
  for (const q of bundledPack.questions.filter(
    (q) => q.category === cell.category && q.difficulty === 1,
  ))
    library = reportQuestion(library, q.id, "difficulty");
  render(
    <App
      randomSource={() => 0}
      idSource={() => "game"}
      initialWorkspace={{ ...emptyWorkspace(), library }}
    />,
  );
  select("Source des questions", "digital");
  select("Difficulté", "1");
  begin();
  land("S(0,1)");
  expect(
    screen.getByRole("heading", { name: "Question indisponible" }),
  ).toBeTruthy();
  click("Passer aux cartes physiques");
  expect(screen.getByRole("dialog").textContent).toContain("Question physique");
  answer(false);
  expect(screen.getByText("Source · Cartes physiques")).toBeTruthy();
});
