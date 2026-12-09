export const spriteAngles = {
  south: 0, southeast: 45, east: 90, northeast: 135,
  north: 180, northwest: 225, west: 270, southwest: 315,
} as const;

export type SpriteDirection = keyof typeof spriteAngles;

/** Road headings use right as zero and grow clockwise. Atlas rows start at south. */
export function spriteDirection(heading: number, previous?: number) {
  const turn = Math.PI * 2;
  const sector = turn / 8;
  const angle = ((Math.PI / 2 - heading) % turn + turn) % turn;
  if (previous !== undefined) {
    const delta = angle - previous * sector;
    const distance = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)));
    // A small margin keeps curves from flickering back and forth at the threshold.
    if (distance <= sector * 0.6) return previous;
  }
  return Math.round(angle / sector + 8) % 8;
}
