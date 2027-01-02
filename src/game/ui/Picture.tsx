import type { ReactNode } from "react";
import { iconPicture } from "../art/sheetArt";

/** The painted picture of a foe or an item; the fallback while there is none. */
export function Picture({ id, size = 48, className = "", children = null }: { id: string; size?: number; className?: string; children?: ReactNode }) {
  const src = iconPicture(id);
  return src ? <img className={`sheet-picture ${className}`} src={src} width={size} height={size} alt="" loading="lazy" /> : <>{children}</>;
}
