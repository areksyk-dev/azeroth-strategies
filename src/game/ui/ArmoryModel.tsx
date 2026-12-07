import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Equipment } from "../../core/data/armory";
import type { CompanyDef } from "../../core/data/types";
import { engineGeometry, lookOf, newPose, posePose, rigParts } from "../battle/figures";

type Weapon = "pike" | "sword" | "rapier" | "hammer" | "lance" | "bow" | "crossbow" | "staff" | "wand" | "orb" | "tool";
type Silhouette = [color: string, metal: string, weapon: Weapon];
const silhouettes: Record<string, Silhouette> = {
  footmen: ["#385e8a", "#b3c2c8", "sword"],
  militia: ["#886143", "#9d8c6e", "pike"],
  longbow_company: ["#4c6235", "#c89d6a", "bow"],
  mounted_patrol: ["#9a4936", "#b4ac90", "lance"],
  field_mages: ["#614a91", "#abbaff", "staff"],
  chaplain_company: ["#c2af79", "#e7bb67", "staff"],
  bolt_thrower_crew: ["#786648", "#7d8c93", "tool"],
  trebuchet_company: ["#995c3a", "#ab8562", "tool"],
  royal_guard: ["#416d90", "#e4bd5f", "hammer"],
  ash_pikemen: ["#596a40", "#d0d5ca", "pike"],
  velvet_duelists: ["#903050", "#e8d0b4", "rapier"],
  sunward_oathkeepers: ["#dbdac4", "#dcb969", "sword"],
  oak_crossbowmen: ["#6e563c", "#b1a585", "crossbow"],
  cinder_hexers: ["#533552", "#82f697", "orb"],
  rime_invokers: ["#6ca8c5", "#9be9ff", "wand"],
  grove_wardens: ["#517143", "#a4db80", "staff"],
  amber_physicians: ["#925b2d", "#ebb268", "orb"],
  iron_lancers: ["#333d7f", "#e6ce85", "lance"],
  heath_bowriders: ["#8b5834", "#dfb679", "bow"],
  bronze_fieldguns: ["#64716b", "#bb8244", "tool"],
  ember_mortars: ["#81493d", "#737d7c", "tool"],
  field_priests: ["#eee1bc", "#ffa954", "staff"],
};
const weaponAppearances: Partial<Record<string, Weapon>> = {
  hooked_pikes: "pike", ash_spears: "pike", guard_blades: "sword", war_hammers: "hammer",
  cavalry_lances: "lance", rider_sabres: "rapier", long_staves: "staff", ember_orbs: "orb", duel_wand: "wand",
  piercing_shots: "crossbow", field_bows: "bow", scatter_charges: "tool", healers_crooks: "staff", mercy_icons: "orb",
};

function HeldWeapon({ weapon, metal }: { weapon: Weapon; metal: string }) {
  const shaft = weapon === "pike" || weapon === "lance" || weapon === "staff";
  const sword = weapon === "sword" || weapon === "rapier";
  return <group>
    {shaft && <>
      <mesh position={[0, .45, 0]}>
        <cylinderGeometry args={[.023, .03, weapon === "staff" ? 1.65 : 2.45, 8]} />
        <meshStandardMaterial color="#643f26" roughness={.73} />
      </mesh>
      <mesh position={[0, weapon === "staff" ? 1.31 : 1.75, 0]}>
        {weapon === "staff" ? <octahedronGeometry args={[.125]} /> : <coneGeometry args={[.07, .3, 5]} />}
        <meshStandardMaterial color={metal} emissive={weapon === "staff" ? metal : "#000000"} emissiveIntensity={.42} metalness={.55} roughness={.32} />
      </mesh>
    </>}
    {sword && <>
      <mesh position={[0, .46, 0]}>
        <boxGeometry args={[weapon === "rapier" ? .045 : .095, .85, .034]} />
        <meshStandardMaterial color={metal} metalness={.65} roughness={.25} />
      </mesh>
      <mesh position={[0, .09, 0]}><boxGeometry args={[.26, .05, .065]} /><meshStandardMaterial color="#bb8e4f" /></mesh>
    </>}
    {(weapon === "bow" || weapon === "crossbow") && <group rotation={[0, 0, weapon === "crossbow" ? Math.PI / 2 : 0]}>
      <mesh rotation={[0, 0, -Math.PI / 2]}>
        <torusGeometry args={[.51, .025, 6, 20, Math.PI]} /><meshStandardMaterial color="#96673b" />
      </mesh>
      <mesh><cylinderGeometry args={[.007, .007, 1.02, 5]} /><meshStandardMaterial color="#dccba4" /></mesh>
      {weapon === "crossbow" && <mesh rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[.14, .09, .6]} /><meshStandardMaterial color="#775132" />
      </mesh>}
    </group>}
    {(weapon === "hammer" || weapon === "tool" || weapon === "wand") && <>
      <mesh position={[0, .26, 0]}><cylinderGeometry args={[.024, .031, .67, 8]} /><meshStandardMaterial color="#573927" /></mesh>
      <mesh position={[0, .62, 0]}>
        {weapon === "wand" ? <octahedronGeometry args={[.07]} /> : <boxGeometry args={[.29, .16, .15]} />}
        <meshStandardMaterial color={metal} emissive={weapon === "wand" ? metal : "#000000"} emissiveIntensity={.5} metalness={.7} roughness={.28} />
      </mesh>
    </>}
    {weapon === "orb" && <mesh position={[0, .18, .07]}><icosahedronGeometry args={[.14, 1]} /><meshStandardMaterial color={metal} emissive={metal} emissiveIntensity={.65} /></mesh>}
  </group>;
}

function Figure({ company, equipment, angle }: { company: CompanyDef; equipment: Equipment; angle: number }) {
  const [palette, metal, defaultWeapon] = silhouettes[company.id] ?? ["#5e716b", "#b39d6c", "sword"];
  const chosen = equipment.weapon?.id;
  const look = lookOf(company);
  const weapon = look === "crew" ? "tool" : (chosen && weaponAppearances[chosen]) || defaultWeapon;
  const leftHanded = weapon === "bow" || weapon === "crossbow";
  const parts = useMemo(() => rigParts(look), [look]);
  const pose = useMemo(() => {
    const joints = newPose();
    posePose(joints, new THREE.Matrix4(), { look, time: 0, action: "idle", cue: -1 });
    return joints;
  }, [look]);
  const engine = useMemo(() => company.id === "bolt_thrower_crew" ? engineGeometry() : undefined, [company.id]);
  useEffect(() => () => parts.forEach(({ geo }) => geo.dispose()), [parts]);
  useEffect(() => () => engine?.dispose(), [engine]);
  const offhand = equipment.offhand?.id;
  const armor = equipment.armor?.id;
  const color = armor === "astral_silk" ? "#69b5c5" : armor === "sigil_robes" ? "#785aab" : armor === "ranger_leathers" ? "#516148" : palette;
  const heavyArmor = armor === "riveted_mail" || armor === "field_plate";
  const elevated = look === "cav";
  const isMortar = company.id === "ember_mortars";
  return <group rotation={[0, angle, 0]} name={`armory-model-${company.id}`}>
    {parts.map(({ geo, joint, paint }, index) => {
      // The first mesh at each hand is the body rig's hand. Weapon props are rebuilt for this view.
      if ((joint === "handL" || joint === "handR") && parts.findIndex((part) => part.joint === joint) !== index) return null;
      return <mesh key={index} geometry={geo} matrixAutoUpdate={false} matrix={pose[joint]}>
        <meshStandardMaterial color={paint === "cloth" ? color : "#ffffff"} vertexColors roughness={.78} />
      </mesh>;
    })}
    <group matrixAutoUpdate={false} matrix={pose[leftHanded ? "handL" : "handR"]}>
      <group position={[leftHanded ? -.045 : .095, .028, .16]} rotation={[0, 0, leftHanded ? .14 : -.24]}>
        <HeldWeapon metal={metal} weapon={weapon} />
      </group>
    </group>
    {offhand && <group matrixAutoUpdate={false} matrix={pose[leftHanded ? "handR" : "handL"]}>
      {offhand === "arm_buckler" ? <mesh position={[0, .06, .12]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[.22, .2, .06, 12]} /><meshStandardMaterial color={metal} metalness={.6} roughness={.35} />
      </mesh> : offhand === "parrying_dagger" ? <mesh position={[0, .16, .08]} rotation={[0, 0, .21]}>
        <coneGeometry args={[.042, .35, 4]} /><meshStandardMaterial color="#d5ddf1" metalness={.67} roughness={.3} />
      </mesh> : offhand !== "ready_quiver" && <mesh position={[0, -.12, .09]}>
        <octahedronGeometry args={[.09]} /><meshStandardMaterial color={offhand === "life_charm" ? "#93dbac" : "#d7a553"} metalness={.5} />
      </mesh>}
    </group>}
    <group matrixAutoUpdate={false} matrix={pose.head}>
      {[-.046, .046].map((x) => <group key={x}>
        <mesh position={[x, .143, .108]} scale={[1, .6, .35]}>
          <sphereGeometry args={[.014, 8, 6]} /><meshStandardMaterial color="#f0ddba" />
        </mesh>
        <mesh position={[x, .143, .114]}><sphereGeometry args={[.007, 6, 4]} /><meshStandardMaterial color="#302a23" /></mesh>
        <mesh position={[x, .166, .108]}><boxGeometry args={[.028, .009, .008]} /><meshStandardMaterial color="#473326" /></mesh>
      </group>)}
      <mesh position={[0, .117, .122]} scale={[1, 1.4, .9]}>
        <sphereGeometry args={[.022, 8, 6]} /><meshStandardMaterial color="#c28c65" />
      </mesh>
      <mesh position={[0, .079, .102]}><boxGeometry args={[.037, .008, .015]} /><meshStandardMaterial color="#714630" /></mesh>
    </group>
    <group matrixAutoUpdate={false} matrix={pose.torso}>
      {offhand === "ready_quiver" && <mesh position={[.14, .3, -.24]} rotation={[0, 0, -.3]}>
        <cylinderGeometry args={[.065, .05, .6, 8]} /><meshStandardMaterial color="#b17541" />
      </mesh>}
      {(look === "mage" || look === "priest") && <>
        <mesh position={[0, .357, .143]} rotation={[.04, 0, Math.PI / 3.8]}>
          <boxGeometry args={[.046, .37, .032]} /><meshStandardMaterial color={metal} metalness={.25} roughness={.6} />
        </mesh>
        <mesh position={[0, -.35, .154]}>
          <boxGeometry args={[.094, .61, .027]} /><meshStandardMaterial color={metal} metalness={.12} roughness={.72} />
        </mesh>
      </>}
      {heavyArmor && <mesh position={[0, .31, .035]} scale={[1, 1, .77]}>
        <cylinderGeometry args={[.232, .19, .39, 8]} /><meshStandardMaterial color={metal} metalness={.65} roughness={.43} />
      </mesh>}
      <mesh position={[0, .39, heavyArmor ? .228 : .151]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[.082, .082, .021]} /><meshStandardMaterial color={metal} metalness={.45} />
      </mesh>
    </group>
    {look === "crew" && <group position={[-.92, 0, -.53]} scale={.43}>
      {engine ? <mesh geometry={engine}><meshStandardMaterial vertexColors /></mesh> : <>
        <mesh position={[0, .43, .14]}><boxGeometry args={[1.45, .55, 1.65]} /><meshStandardMaterial color="#60412c" /></mesh>
        {[-.86, .86].map((x) => <mesh key={x} position={[x, .48, .08]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[.48, .48, .2, 12]} /><meshStandardMaterial color="#615749" metalness={.24} />
        </mesh>)}
        <mesh position={[0, .94, .46]} rotation={[isMortar ? 1.03 : Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[isMortar ? .37 : .23, .29, isMortar ? 1.08 : 1.65, 12]} />
          <meshStandardMaterial color={metal} metalness={.75} roughness={.37} />
        </mesh>
        {company.id === "trebuchet_company" && <mesh position={[0, 1.38, -.12]} rotation={[.8, 0, 0]}>
          <boxGeometry args={[.16, 2.7, .17]} /><meshStandardMaterial color="#986c43" />
        </mesh>}
      </>}
    </group>}
    {equipment.talent?.id === "resurrection" && <mesh position={[0, elevated ? 2.45 : 2.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[.18, .012, 6, 32]} /><meshBasicMaterial color="#ffe7a9" />
    </mesh>}
  </group>;
}

export function ArmoryModel({ company, equipment }: { company: CompanyDef; equipment: Equipment }) {
  const [angle, setAngle] = useState(-.27);
  const drag = useRef<number | null>(null);
  return <div className="armory-model">
    <div className="armory-model-stage" role="img" aria-label={`Model 3D · ${company.name}`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = event.clientX;
      }}
      onPointerMove={(event) => {
        if (drag.current === null) return;
        const delta = event.clientX - drag.current;
        drag.current = event.clientX;
        setAngle((previous) => previous + delta * .012);
      }}
      onPointerUp={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
      <Canvas frameloop="demand" dpr={[1, 1.6]} camera={{ position: [1.35, 1.75, 5.7], fov: 34, near: .1, far: 30 }}
        onCreated={({ camera }) => camera.lookAt(0, 1.31, 0)} fallback={<span>Podgląd 3D wymaga WebGL.</span>}>
        <hemisphereLight args={["#fff2dc", "#302433", 2.1]} />
        <directionalLight position={[3, 5, 6]} intensity={3.1} color="#ffe0ad" />
        <directionalLight position={[-3, 2, -4]} intensity={2.2} color="#b4d2ec" />
        <mesh position={[0, -.11, 0]}>
          <cylinderGeometry args={[1, 1.1, .21, 64]} /><meshStandardMaterial color="#373329" roughness={.82} />
        </mesh>
        <mesh position={[0, .002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[.91, .94, 64]} /><meshBasicMaterial color="#ae8d57" />
        </mesh>
        <Figure company={company} equipment={equipment} angle={angle} />
      </Canvas>
    </div>
    <div className="armory-model-controls">
      <button type="button" className="city-button" aria-label="Obróć model w lewo" onClick={() => setAngle(angle - .4)}>↶</button>
      <strong>{company.name}</strong>
      <button type="button" className="city-button" aria-label="Obróć model w prawo" onClick={() => setAngle(angle + .4)}>↷</button>
    </div>
  </div>;
}
