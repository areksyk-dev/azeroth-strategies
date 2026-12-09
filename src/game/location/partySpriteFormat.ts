export const partyRoles = {
  scout: ["archer", "tank", "healer", "warrior", "mage"],
  builder: ["builder", "carpenter", "mason", "surveyor"],
} as const;

export type PartyKind = keyof typeof partyRoles;
export type PartyRole = typeof partyRoles[PartyKind][number];
export type PartyMotion = "walk" | "observe" | "combat" | "plan" | "build";

export const partyFrame = {
  size: 96,
  anchor: [0.5, 0.61] as const,
  frames: 4,
  worldWidth: 4.2,
};
