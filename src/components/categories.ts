import type { Category, Vertex } from "../engine/board";

export const categoryInfo: Readonly<
  Record<
    Category,
    { label: string; symbol: string; color: string; ink: string }
  >
> = {
  geography: {
    label: "Géographie",
    symbol: "G",
    color: "#487fa4",
    ink: "#fff",
  },
  entertainment: {
    label: "Divertissement",
    symbol: "D",
    color: "#b85e7e",
    ink: "#fff",
  },
  history: { label: "Histoire", symbol: "H", color: "#e0b54f", ink: "#392b10" },
  arts: {
    label: "Arts et littérature",
    symbol: "A",
    color: "#704990",
    ink: "#fff",
  },
  science: {
    label: "Sciences et nature",
    symbol: "S",
    color: "#4f8360",
    ink: "#fff",
  },
  sports: {
    label: "Sports et loisirs",
    symbol: "L",
    color: "#c4763b",
    ink: "#fff",
  },
};
export const pawnColors = [
  "#253c50",
  "#b33f4a",
  "#e5c66c",
  "#386e5e",
  "#835a91",
  "#3469ad",
] as const;
export function cellLabel(v: Vertex): string {
  if (v.kind === "center") return "Centre";
  if (v.kind === "reroll") return "Relancer";
  return (
    (v.kind === "mastery" ? "Station — " : "") + categoryInfo[v.category!].label
  );
}
