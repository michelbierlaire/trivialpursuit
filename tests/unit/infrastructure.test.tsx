// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "../../src/App";

test("the infrastructure placeholder renders in React", () => {
  render(<App />);
  expect(
    screen.getByRole("heading", { name: "Culture générale" }),
  ).toBeTruthy();
  expect(screen.getByText("Infrastructure de développement")).toBeTruthy();
});
