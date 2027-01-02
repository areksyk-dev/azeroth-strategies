import { memo } from "react";
import type { RaidDef } from "../../../core/data/raids";
import { raidPicture } from "../../art/sheetArt";

type Theme = RaidDef["theme"];

interface Look {
  /** Air from top to bottom. */
  air: [string, string, string];
  far: string;
  near: string;
  /** Light of the place: rims, trail, sparks. */
  glow: string;
  sparks: "rise" | "fall" | "drift";
  light: [x: number, y: number, r: number];
  farShape: string;
  nearShape: string;
}

/** Every raid has its own drawn stage: two silhouettes, a light and what flies in the air. Original art, no files. */
export const LOOKS: Record<Theme, Look> = {
  fire: { air: ["#170806", "#5c1509", "#e2621b"], far: "#38100b", near: "#120605", glow: "#ff8a2b", sparks: "rise", light: [760, 420, 420],
    farShape: "M0 0H1200V120L1130 210L1090 130L1010 90L960 230L915 110L830 70L760 170L715 80L600 60L540 190L505 90L410 70L350 240L300 100L220 80L150 180L90 100L0 140ZM0 500V360L90 330L170 380L260 340L330 400L470 370L560 420L690 390L800 430L930 370L1040 400L1200 330V500Z",
    nearShape: "M0 500V430L70 390L130 440L210 410L280 460L420 440L500 480L700 470L800 440L880 470L1000 430L1090 455L1140 400L1200 420V500ZM0 0H170L150 60L120 40L95 130L70 50L0 80ZM1200 0H1010L1040 50L1075 35L1100 150L1130 60L1200 90Z" },
  dragon: { air: ["#0d0a12", "#3b1620", "#a8402a"], far: "#26101a", near: "#0d070b", glow: "#ff6a4a", sparks: "rise", light: [900, 250, 380],
    farShape: "M0 500V300L110 190L170 240L260 90L330 210L420 150L500 280L600 200L690 60L780 210L860 130L960 260L1060 120L1130 200L1200 150V500Z",
    nearShape: "M0 500V400L60 340L90 380L140 300L170 390L250 360L300 430L450 410L560 460L720 440L830 400L870 420L920 320L950 410L1030 380L1080 290L1110 380L1200 340V500Z" },
  jungle: { air: ["#071410", "#12402f", "#7da04b"], far: "#0e2b20", near: "#05120d", glow: "#9ff06a", sparks: "drift", light: [620, 190, 340],
    farShape: "M0 500V330Q60 280 120 320Q180 250 260 300L380 300V270H430V230H480V190H530V150H570V110H670V150H710V190H760V230H810V270H860V300L960 300Q1010 250 1080 300Q1140 270 1200 320V500Z",
    nearShape: "M0 500V380Q40 300 90 370Q120 250 160 380Q230 340 270 430Q400 410 520 460Q700 440 850 455Q930 350 980 420Q1030 270 1070 400Q1130 320 1200 390V500ZM0 0H230Q190 40 200 110Q150 50 130 160Q100 60 70 120Q50 50 0 170ZM1200 0H950Q1000 40 990 130Q1040 50 1060 100Q1090 60 1120 180Q1140 70 1200 130Z" },
  temple: { air: ["#0b1216", "#23423f", "#c08a45"], far: "#15292a", near: "#080f11", glow: "#ffc861", sparks: "drift", light: [300, 180, 360],
    farShape: "M0 500V300L90 300L110 200L130 300L240 290V210L210 210L260 130L310 210L290 210V290L470 290L500 170L530 290L690 290V190L650 190L720 90L790 190L760 190V290L900 280L930 160L960 280L1080 280V220L1050 220L1100 150L1150 220L1130 220V280L1200 290V500Z",
    nearShape: "M0 500V400L80 400V320L100 300L120 320V400L300 410L420 450L620 440L820 455L990 410L1010 410V310L1035 280L1060 310V410L1200 400V500Z" },
  sand: { air: ["#1b1024", "#6b3a2b", "#e8b05a"], far: "#4a2723", near: "#1a0f13", glow: "#ffd98a", sparks: "drift", light: [880, 170, 330],
    farShape: "M0 500V340Q150 300 260 330L270 180L290 150L310 180L320 325Q420 300 470 310L560 200L650 310Q720 300 760 320L772 120L795 85L818 120L830 315Q920 290 980 300L1050 220L1120 300L1200 290V500Z",
    nearShape: "M0 500V410Q170 350 330 420Q500 470 700 430Q900 380 1040 430Q1130 400 1200 420V500ZM60 410L70 270Q75 240 90 270L100 400ZM1110 420L1118 250Q1128 215 1140 250L1152 420Z" },
  tower: { air: ["#080816", "#262050", "#7a5aa8"], far: "#1a1638", near: "#090817", glow: "#c9a2ff", sparks: "drift", light: [270, 130, 280],
    farShape: "M0 500V390L140 350L300 380L450 330L560 340V250H545V225H560V170H540V140L600 40L660 140H640V170H640V225H655V250H640V340L760 350L920 380L1060 340L1200 370V500Z",
    nearShape: "M0 500V430L100 420V330L120 300L140 330V420L330 440L520 455L700 445L900 450L1040 420V350L1010 350L1070 270L1130 350H1100V420L1200 430V500ZM170 430Q180 340 150 300Q190 320 195 360Q210 320 240 310Q205 350 200 430Z" },
  sun: { air: ["#20101f", "#8a3b2e", "#ffcf6a"], far: "#5a2a2c", near: "#221019", glow: "#ffe28a", sparks: "rise", light: [600, 200, 420],
    farShape: "M0 500V330L120 320Q130 200 160 150Q190 200 200 320L360 310Q375 160 420 90Q465 160 480 310L560 305Q560 220 600 180Q640 220 640 305L730 310Q745 140 790 70Q835 140 850 310L1000 320Q1015 200 1040 160Q1065 200 1080 320L1200 330V500Z",
    nearShape: "M0 500V420L90 415Q95 330 115 300Q135 330 140 415L340 435L600 455L860 435L1050 415Q1058 320 1080 285Q1102 320 1110 415L1200 420V500Z" },
  time: { air: ["#06141a", "#15484f", "#c2a35a"], far: "#0e2f36", near: "#06161a", glow: "#7fe9d5", sparks: "fall", light: [700, 140, 340],
    farShape: "M0 500V350L130 280L240 330L360 220L470 300L560 260Q600 210 610 130Q540 150 500 110Q560 100 590 60Q640 10 700 40Q770 20 800 80Q850 90 870 130Q810 150 740 130Q750 210 800 260L930 320L1040 240L1200 340V500Z",
    nearShape: "M0 500V420L110 380L190 420L330 400L480 450L680 440L860 455L980 410L1080 430L1200 380V500Z" },
  hive: { air: ["#0b0716", "#38204d", "#8f9a3c"], far: "#1f1430", near: "#0c0814", glow: "#c7e85a", sparks: "drift", light: [820, 300, 380],
    farShape: "M0 0H1200V90Q1120 90 1090 210Q1070 100 960 90Q880 90 860 250Q840 90 740 80Q620 80 600 190Q580 80 470 90Q370 90 350 270Q330 90 230 90Q140 90 120 200Q100 90 0 110ZM0 500V360Q70 270 140 350Q200 230 300 350Q380 300 440 360Q560 200 680 350Q760 290 830 355Q930 210 1040 350Q1130 290 1200 360V500Z",
    nearShape: "M0 500V430Q60 370 130 430Q250 380 330 445Q470 430 560 460Q720 435 830 450Q950 380 1040 435Q1120 380 1200 430V500ZM40 430Q30 260 90 190Q150 260 150 430ZM1070 430Q1060 280 1110 220Q1165 280 1160 430Z" },
  cave: { air: ["#080a0c", "#1f2a30", "#5f7680"], far: "#131b20", near: "#07090b", glow: "#a9d4e6", sparks: "fall", light: [600, 260, 300],
    farShape: "M0 0H1200V160L1100 230L1000 130L880 200L760 100L600 170L480 110L330 220L200 120L90 210L0 150ZM0 500V380L200 350L420 390L640 360L860 400L1200 340V500Z",
    nearShape: "M0 500V430L240 440L600 460L950 440L1200 420V500Z" },
};

/** The stage of a raid. `depth` 0..1: the deeper the army stands, the darker the top and the stronger the light below. */
export const RaidScene = memo(function RaidScene({ theme, raid, depth = 0, still }: { theme: Theme; raid?: string; depth?: number; still?: boolean }) {
  const l = LOOKS[theme], id = `rs-${theme}`, painted = raid ? raidPicture(raid) : undefined;
  return (
    <div className="raid-scene" aria-hidden="true" style={{ "--raid-glow": l.glow } as React.CSSProperties}>
      {painted ? <><img className="raid-painting" src={painted} alt="" /><i className="raid-dusk" style={{ opacity: 0.18 + depth * 0.32 }} /></> : <svg viewBox="0 0 1200 500" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`${id}-air`} x1="0" y1="0" x2="0" y2="1">{l.air.map((c, i) => <stop key={c} offset={i / 2} stopColor={c} />)}</linearGradient>
          <radialGradient id={`${id}-light`}><stop offset="0" stopColor={l.glow} stopOpacity=".75" /><stop offset=".35" stopColor={l.glow} stopOpacity=".28" /><stop offset="1" stopColor={l.glow} stopOpacity="0" /></radialGradient>
          <linearGradient id={`${id}-far`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={l.far} /><stop offset="1" stopColor={l.near} /></linearGradient>
        </defs>
        <rect width="1200" height="500" fill={`url(#${id}-air)`} />
        <circle className="raid-light" cx={l.light[0]} cy={l.light[1]} r={l.light[2]} fill={`url(#${id}-light)`} />
        <path d={l.farShape} fill={`url(#${id}-far)`} stroke={l.glow} strokeOpacity=".3" strokeWidth="1.5" />
        <path d={l.nearShape} fill={l.near} stroke={l.glow} strokeOpacity=".16" strokeWidth="1.5" />
        <rect width="1200" height="500" fill="#000" opacity={depth * 0.32} />
      </svg>}
      {!still && <div className={`raid-sparks ${l.sparks}`}>{Array.from({ length: 22 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37 + 11) % 100}%`, top: `${(i * 53 + 7) % 100}%`, animationDelay: `${-((i * 1.7) % 9)}s`, animationDuration: `${7 + (i * 5) % 7}s`, scale: String(0.5 + ((i * 7) % 10) / 9) }} />
      ))}</div>}
    </div>
  );
});
