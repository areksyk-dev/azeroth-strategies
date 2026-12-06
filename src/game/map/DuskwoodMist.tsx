import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { WorldDef } from "../../core/data/types";
import { bbox, regionRings } from "../../core/geo/geometry";
import { bannerTexture, polygonGeometry } from "./meshes";

const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 ground;
  void main() {
    ground = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = `
  #include <logdepthbuf_pars_fragment>
  varying vec2 ground;
  uniform vec4 bounds;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float wisp(vec2 p, vec2 center, vec2 span, float slope) {
    vec2 delta = p - center;
    delta.y -= delta.x * slope;
    delta /= span;
    return exp(-dot(delta, delta) * 2.0);
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = (ground - bounds.xy) / bounds.zw;
    float streaks = noise(ground / vec2(96, 25)) * 0.62 + noise(ground / vec2(36, 12)) * 0.38;
    float south = wisp(p, vec2(0.52, 0.77), vec2(0.41, 0.19), -0.10);
    float raven = wisp(p, vec2(0.34, 0.40), vec2(0.18, 0.20), 0.29);
    float darkshire = wisp(p, vec2(0.81, 0.48), vec2(0.17, 0.25), 0.28);
    float opacity = (south * 0.36 + raven * 0.26 + darkshire * 0.25) * (0.46 + streaks * 0.76);
    gl_FragColor = vec4(0.71, 0.75, 0.69, opacity);
    #include <colorspace_fragment>
  }
`;

export function DuskwoodMist({ world, height }: { world: WorldDef; height: number }) {
  const title = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ camera }) => {
    if (title.current) title.current.opacity = THREE.MathUtils.clamp((1370 - camera.position.y) / 260, 0, 1);
  });
  const layer = useMemo(() => {
    const districts = world.regions.filter((r) => r.area === "a_region_22" && r.id !== "r_region_22");
    const rings = districts.flatMap((r) => regionRings(world, r));
    if (!rings.length) return null;
    const [x0, z0, x1, z1] = bbox(rings.flat());
    return {
      geometry: polygonGeometry(rings, height),
      uniforms: { bounds: { value: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0) } },
      label: bannerTexture(world.areas.find((a) => a.id === "a_region_22")?.name ?? "Duskwood"),
      anchor: [x0 + (x1 - x0) * 0.65, z0 + (z1 - z0) * 0.17] as const,
    };
  }, [world, height]);
  return layer && (
    <group>
      <mesh geometry={layer.geometry} renderOrder={2}>
        <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={layer.uniforms}
          transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[layer.anchor[0], height + 4, layer.anchor[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <planeGeometry args={[221, 50]} />
        <meshBasicMaterial ref={title} map={layer.label} transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
