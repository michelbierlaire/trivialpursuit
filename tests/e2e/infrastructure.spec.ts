import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function setup(
  page: Page,
  words: number[],
  mode = "classic",
  source: "physical" | "digital" = "physical",
) {
  await page.addInitScript((values) => {
    const original = crypto.getRandomValues.bind(crypto);
    Object.defineProperty(crypto, "getRandomValues", {
      value: (array: Uint32Array<ArrayBuffer>) => {
        if (array instanceof Uint32Array && array.length === 1) {
          array[0] = values.shift() ?? 0;
          return array;
        }
        return original(array);
      },
    });
  }, words);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Culture générale" }),
  ).toBeVisible();
  const questionSource = page.getByLabel("Source des questions");
  await expect(questionSource).toHaveValue("digital");
  if (source === "physical") await questionSource.selectOption("physical");
  await page.getByLabel("Mode de jeu").selectOption(mode);
  await page.getByLabel("Nombre de joueurs").selectOption("1");
  await page.getByLabel("Nom du joueur 1").fill("Camille");
  await page.getByLabel("Profil du joueur 1").selectOption("new");
  await page.getByRole("button", { name: "Commencer la partie" }).click();
  await expect(page.getByTestId("board")).toBeVisible();
  await expect(page.locator("[data-cell]")).toHaveCount(73);
}
async function move(page: Page, id: string, board = false) {
  await page.getByRole("button", { name: /Lancer le dé/ }).click();
  const selector = board
    ? `[data-cell="${id}"][role="button"]`
    : `[data-destination="${id}"]`;
  await page.locator(selector).click();
}
async function verdict(page: Page, correct: boolean) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("button", {
      name: correct ? "Bonne réponse" : "Mauvaise réponse",
      exact: true,
    })
    .click();
}
for (const input of ["mouse", "touch", "keyboard"] as const) {
  test(`a numbered wedge-earning station can be selected by ${input}`, async ({
    page,
    hasTouch,
  }) => {
    test.skip(input === "touch" && !hasTouch, "Requires a touch context");
    await setup(page, [5]);
    await page.getByRole("button", { name: /Lancer le dé/ }).click();

    const station = page
      .getByTestId("board")
      .getByRole("button", { name: "Case 1 — Station — Géographie" });
    await expect(
      station.locator("text").filter({ hasText: /^1$/ }),
    ).toBeVisible();
    if (input === "keyboard") await station.press("Enter");
    else if (input === "touch") await station.tap();
    else await station.click();

    await expect(page.getByRole("dialog")).toContainText(/gagner un quartier/i);
  });
}

test("complete classic game on a real browser with a physical final card", async ({
  page,
}) => {
  await setup(page, [5, 4, 1, 4, 1, 4, 1, 4, 1, 4, 1, 5]);
  for (let i = 0; i < 6; i++) {
    if (i > 0) await move(page, "R" + (7 * i - 2));
    await move(page, "R" + 7 * i, i === 0);
    await verdict(page, true);
  }
  await expect(page.getByTestId("player-a0")).toContainText("6/6");
  await move(page, "C");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(/même carte physique/);
  for (const [cat, correct] of [
    ["Sports et loisirs", true],
    ["Histoire", false],
    ["Sciences et nature", true],
    ["Arts et littérature", true],
    ["Géographie", false],
    ["Divertissement", false],
  ] as const) {
    await dialog.getByRole("button", { name: cat, exact: true }).click();
    await verdict(page, correct);
  }
  await expect(page.getByRole("heading", { name: "Victoire !" })).toBeVisible();
  await expect(page.getByText("Camille remporte la partie.")).toBeVisible();
  await page.getByRole("button", { name: "Profils et statistiques" }).click();
  await expect(page.getByRole("dialog").getByText("1 victoire")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("button", { name: "Nouvelle partie" }).click();
  await expect(
    page
      .getByLabel("Profil du joueur 1")
      .locator("option", { hasText: "Camille" }),
  ).toHaveCount(1);
});
test("complete quick game with no final trial", async ({ page }) => {
  await setup(page, [5, 4, 1, 4, 1, 4, 1, 4, 1, 4, 1], "quick");
  for (let i = 0; i < 6; i++) {
    if (i > 0) await move(page, "R" + (7 * i - 2));
    await move(page, "R" + 7 * i);
    await verdict(page, true);
  }
  await expect(page.getByRole("heading", { name: "Victoire !" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("landscape and portrait layouts, accessible destination list and blocked background", async ({
  page,
}, testInfo) => {
  await setup(page, [0]);
  await page.screenshot({
    path: "test-results/preview-" + testInfo.project.name + "-board.png",
  });
  const fit = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
  expect(await fit()).toBe(true);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.getByTestId("board")).toBeVisible();
  expect(await fit()).toBe(true);
  await page.getByRole("button", { name: /Lancer le dé/ }).click();
  await expect(page.getByRole("button", { name: /^Aller à / })).toHaveCount(6);
  await page
    .getByRole("button", { name: "Aller à la case 1 — Arts et littérature" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".game-layout")).toHaveAttribute("inert", "");
  await verdict(page, false);
  await expect(
    page.getByRole("button", { name: /Lancer le dé/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await fit()).toBe(true);
});
test("restores a pending move, verdict and statistics with the network disabled", async ({
  page,
  context,
}) => {
  await setup(page, [5]);
  await expect(
    page.getByText("Prêt hors connexion", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Lancer le dé/ }).click();
  await expect(page.getByRole("img", { name: "Dé : 6" })).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("img", { name: "Dé : 6" })).toBeVisible();
  await page.locator('[data-destination="R0"]').click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.reload();
  await verdict(page, true);
  await expect(page.getByTestId("player-a0")).toContainText("1/6");
  await page.reload();
  await expect(page.getByTestId("player-a0")).toContainText("1/6");
  await page.getByRole("button", { name: "Mes parties" }).click();
  await page.getByRole("button", { name: "Mettre en pause" }).click();
  await expect(
    page.getByRole("button", { name: "Commencer la partie" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mes parties" }).click();
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect(page.getByTestId("player-a0")).toContainText("1/6");
});

test("digital questions, reveal and reports are restored offline", async ({
  page,
  context,
}) => {
  await setup(page, [0, 0, 0, 0], "classic", "digital");
  await expect(
    page.getByText("Prêt hors connexion", { exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await move(page, "S(0,1)");
  const prompt = page.getByTestId("question-prompt");
  await expect(prompt).toBeVisible();
  const question = await prompt.textContent();
  await expect(page.getByTestId("question-answer")).toHaveCount(0);
  await page.reload();
  await expect(prompt).toHaveText(question!);
  await page.getByRole("button", { name: "Révéler la réponse" }).click();
  await expect(page.getByTestId("question-answer")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("question-answer")).toBeVisible();
  await page.getByText("Signaler cette question", { exact: true }).click();
  await page.getByRole("button", { name: "Ambiguïté", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Ambiguïté · Signalée" }),
  ).toBeDisabled();
  await verdict(page, true);
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "1 déjà posées · 1 signalements",
  );
});
