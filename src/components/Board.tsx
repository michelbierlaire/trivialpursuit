import { useId } from "react";
import type { Board as BoardData, Vertex, VertexId } from "../engine/board";
import type { Player } from "../engine/game";
import { categoryInfo, cellLabel, pawnColors } from "./categories";

const SIZE = 1000;
const C = SIZE / 2;
function point(radius: number, angle: number): [number, number] {
  const a = (angle * Math.PI) / 180;
  return [C + radius * Math.cos(a), C + radius * Math.sin(a)];
}
function sector(index: number, ringSize: number): string {
  const step = 360 / ringSize;
  const angle = -90 + step * index;
  const halfStep = step / 2;
  const a = point(494, angle - halfStep),
    b = point(494, angle + halfStep),
    c = point(406, angle + halfStep),
    d = point(406, angle - halfStep);
  return `M ${a.join(" ")} A 494 494 0 0 1 ${b.join(" ")} L ${c.join(" ")} A 406 406 0 0 0 ${d.join(" ")} Z`;
}
function paint(v: Vertex) {
  return v.kind === "center" || v.kind === "reroll"
    ? {
        color: "#efe0bf",
        ink: "#3a4c47",
        symbol: v.kind === "center" ? "✧" : "↻",
      }
    : categoryInfo[v.category!];
}
export function Board({
  board,
  players,
  activeIndex,
  legal,
  onMove,
}: {
  board: BoardData;
  players: readonly Player[];
  activeIndex: number;
  legal: readonly VertexId[];
  onMove: (id: VertexId) => void;
}) {
  const uid = useId();
  const ringSize = board.vertices.filter((v) => v.id.startsWith("R")).length;
  const compact = ringSize > 36;
  const spokeHalfSize = compact ? 30 : 38;
  const byId = new Map(board.vertices.map((v) => [v.id, v]));
  return (
    <svg
      className="board-svg"
      viewBox="0 0 1000 1000"
      aria-labelledby={uid}
      data-testid="board"
    >
      <title id={uid}>
        Plateau circulaire de culture générale, {board.vertices.length} cases
      </title>
      <defs>
        <radialGradient id={uid + "paper"}>
          <stop stopColor="#fffaf0" />
          <stop offset="1" stopColor="#dfcda6" />
        </radialGradient>
        <pattern
          id={uid + "grain"}
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 8H16 M8 0V16"
            stroke="#896b35"
            strokeWidth=".4"
            opacity=".12"
          />
        </pattern>
      </defs>
      <circle cx={C} cy={C} r={498} fill="#52412b" />
      <circle
        cx={C}
        cy={C}
        r={493}
        fill={`url(#${uid}paper)`}
        stroke="#d2ae66"
        strokeWidth="5"
      />
      <circle
        cx={C}
        cy={C}
        r={400}
        fill={`url(#${uid}grain)`}
        stroke="#a38653"
        strokeWidth="2"
      />
      <circle
        cx={C}
        cy={C}
        r={385}
        fill="none"
        stroke="#a38653"
        strokeDasharray="2 6"
        strokeWidth="1.8"
      />
      {board.edges
        .filter(([a, b]) => !a.startsWith("R") || !b.startsWith("R"))
        .map(([a, b]) => {
          const u = byId.get(a)!,
            v = byId.get(b)!;
          return (
            <line
              key={a + b}
              x1={u.x * SIZE}
              y1={u.y * SIZE}
              x2={v.x * SIZE}
              y2={v.y * SIZE}
              stroke="#aa8d54"
              strokeWidth="12"
              strokeLinecap="round"
            />
          );
        })}
      {board.vertices.map((v) => {
        const number = legal.indexOf(v.id) + 1,
          allowed = number > 0,
          p = paint(v),
          x = v.x * SIZE,
          y = v.y * SIZE;
        const ring = v.id.startsWith("R");
        const path = ring ? sector(Number(v.id.slice(1)), ringSize) : undefined;
        const cellProps = allowed
          ? {
              role: "button",
              tabIndex: 0,
              "aria-label": `Case ${number} — ${cellLabel(v)}`,
              onClick: () => onMove(v.id),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onMove(v.id);
                }
              },
            }
          : {};
        return (
          <g
            key={v.id}
            {...cellProps}
            className={allowed ? "board-cell legal" : "board-cell"}
            data-cell={v.id}
          >
            {ring ? (
              <path
                className="cell-shape"
                d={path}
                fill={p.color}
                stroke="#59472d"
                strokeWidth="3"
              />
            ) : v.kind === "center" ? (
              <circle
                className="cell-shape"
                cx={x}
                cy={y}
                r={compact ? 62 : 74}
                fill={p.color}
                stroke="#9a763c"
                strokeWidth="6"
              />
            ) : (
              <rect
                className="cell-shape"
                x={x - spokeHalfSize}
                y={y - spokeHalfSize}
                width={2 * spokeHalfSize}
                height={2 * spokeHalfSize}
                rx="19"
                fill={p.color}
                stroke="#8c7144"
                strokeWidth="3"
              />
            )}
            {v.kind === "mastery" && (
              <polygon
                data-testid="station-triangle"
                points={`${x},${y - 25} ${x + 28},${y + 20} ${x - 28},${y + 20}`}
                fill="none"
                stroke={p.ink}
                strokeWidth="4"
                strokeLinejoin="round"
                aria-hidden="true"
              />
            )}
            <text
              x={x}
              y={y + (v.kind === "center" ? 11 : 8)}
              textAnchor="middle"
              fontSize={v.kind === "center" ? 45 : 25}
              fontWeight="700"
              fill={p.ink}
              pointerEvents="none"
            >
              {p.symbol}
            </text>
            {v.kind === "center" && (
              <text
                x={x}
                y={y + 38}
                textAnchor="middle"
                fill="#55442c"
                fontSize="15"
                letterSpacing="2"
                pointerEvents="none"
              >
                CENTRE
              </text>
            )}
            {allowed && (
              <g
                aria-hidden="true"
                transform={`translate(${x} ${y - (v.kind === "mastery" ? 49 : 30)})`}
              >
                <circle
                  r="21"
                  fill="#244b3d"
                  stroke="#fff8da"
                  strokeWidth="3"
                />
                <text
                  y="1"
                  dominantBaseline="central"
                  textAnchor="middle"
                  fill="#fff8da"
                  fontSize="26"
                  fontWeight="700"
                >
                  {number}
                </text>
              </g>
            )}
          </g>
        );
      })}
      {players.map((player, i) => {
        const v = byId.get(player.position)!;
        const colocated = players.filter((p) => p.position === player.position);
        const n = colocated.findIndex((p) => p.id === player.id);
        const angle = (2 * Math.PI * n) / colocated.length - Math.PI / 2;
        const radius =
          colocated.length === 1 ? 0 : colocated.length > 3 ? 27 : 21;
        const x = v.x * SIZE + radius * Math.cos(angle),
          y = v.y * SIZE + radius * Math.sin(angle);
        return (
          <g
            key={player.id}
            pointerEvents="none"
            data-testid="pawn"
            data-position={player.position}
          >
            <circle
              cx={x}
              cy={y}
              r="17"
              fill={pawnColors[i % 6]}
              stroke={i === activeIndex ? "#fff2a1" : "#fffaf0"}
              strokeWidth={i === activeIndex ? 6 : 3}
            />
            <text
              x={x}
              y={y + 6}
              textAnchor="middle"
              fontSize="18"
              fontWeight="bold"
              fill={i === 2 ? "#332916" : "white"}
            >
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
