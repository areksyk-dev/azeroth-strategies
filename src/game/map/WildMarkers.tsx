import { useMemo } from "react";
import * as THREE from "three";
import type { GameData, Id } from "../../core/data/types";
import { foesOf, isElder, livingFoes, strengthHidden } from "../../core/data/spoils";
import { anomalyOf } from "../../core/geo/cities";
import type { GameState } from "../../core/sim/state";
import { wildBadgeTexture, type WildBadge } from "./wildIcons";

interface Badge {
  key: string;
  kind: WildBadge;
  /** A skull: nobody knows how strong it is. */
  power?: number | "☠";
}

const SIZE = 21;
const GAP = 23;
/** Above the labels and parties. */
const HEIGHT = 10;

/**
 * Badges over the places of the map: single bosses (red skull when hostile, amber paw when
 * neutral, with their strength), awake lords of regions, lesser enemies that attack on sight, bandit camps, dungeons, anomalies and plundered towns.
 * Monsters and camps show once the place is in sight; dungeons and anomalies once surveyed.
 */
export function WildMarkers({ data, state, seen }: { data: GameData; state: GameState; seen: Set<Id> }) {
  const me = state.factions[state.player];
  const rows = useMemo(() => {
    const wild = data.content.wilds;
    const out: { city: Id; pos: [number, number]; badges: Badge[] }[] = [];
    const foes = livingFoes(foesOf(data.content), state.wilds, data.content.spoils?.rules);
    const camps = Object.entries(state.wilds?.camps ?? {});
    for (const s of data.world.settlements) {
      if (!seen.has(s.id)) continue;
      const surveyed = me?.surveyed.includes(s.id) || state.cities[s.id]?.owner === state.player;
      const badges: Badge[] = [];
      for (const [faction, camp] of camps)
        if (camp.city === s.id) {
          const out = state.units.some((u) => u.faction === faction && u.kind === "raiders");
          badges.push({ key: `camp:${faction}`, kind: "camp", power: camp.strength + (out ? 0 : camp.raiders) });
        }
      const monsters = foes.filter((m) => m.city === s.id).sort((a, b) => Number(b.hostile) - Number(a.hostile));
      for (const m of monsters) badges.push({ key: m.id, kind: isElder(m) ? "elder" : m.pack ? "pack" : m.hostile ? "hostile" : "neutral", power: strengthHidden(state.wilds, m.id) ? "☠" : m.strength });
      if (state.wilds?.plundered[s.id]) badges.push({ key: "plundered", kind: "plundered" });
      const raids = data.content.raids?.raids.filter((r) => r.city === s.id) ?? [];
      if (raids.length) badges.push({ key: "raid", kind: "raid", power: Math.min(...raids.map((r) => r.power)) });
      if (surveyed) {
        for (const d of wild?.dungeons ?? []) {
          const place = d.city === s.id ? me?.delves?.places[d.id] : undefined;
          // Bright while it can be entered, dim until it opens again.
          if (place) badges.push({ key: d.id, kind: place.ready > state.tick ? "digDone" : "dig" });
        }
        if (anomalyOf(data.content, data.scenario.seed, s.id)) badges.push({ key: "anomaly", kind: "anomaly" });
      }
      if (badges.length) out.push({ city: s.id, pos: s.pos, badges });
    }
    return out;
  }, [data, state, seen, me]);

  return (
    <group>
      {rows.map((row) => {
        const big = data.world.settlements.find((s) => s.id === row.city)?.kind === "capital";
        const y = row.pos[1] - (big ? 66 : 30);
        return row.badges.map((b, i) => {
          const x = row.pos[0] + (i - (row.badges.length - 1) / 2) * GAP;
          return <BadgeMesh key={`${row.city}:${b.key}`} badge={b} x={x} y={y} />;
        });
      })}
    </group>
  );
}

function BadgeMesh({ badge, x, y }: { badge: Badge; x: number; y: number }) {
  const { tex, aspect } = useMemo(() => wildBadgeTexture(badge.kind, badge.power), [badge.kind, badge.power]);
  const h = SIZE / aspect;
  // The badge's disc sits at (x, y); a strength pill hangs below it.
  return (
    <mesh position={[x, HEIGHT, y + (h - SIZE) / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={22}>
      <planeGeometry args={[SIZE, h]} />
      <meshBasicMaterial map={tex} transparent depthTest={false} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}
