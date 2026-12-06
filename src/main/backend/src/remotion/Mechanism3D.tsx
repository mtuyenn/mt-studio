import React, {useLayoutEffect, useRef} from 'react';
import {
 AmbientLight, BoxGeometry, CylinderGeometry, DirectionalLight, MathUtils, Mesh,
 MeshLambertMaterial, OrthographicCamera, Scene, SphereGeometry, TorusGeometry,
} from 'three';
import {SVGRenderer} from 'three/addons/renderers/SVGRenderer.js';

type Vector = [number, number, number];
type Shape = 'box' | 'cylinder' | 'sphere' | 'ring';
type Part = {shape: Shape; color: string; size: Vector; at?: Vector; rotation?: Vector};
type Props = {
 parts: Part[]; camera?: Vector; target?: Vector; viewHeight?: number;
 width: number; height: number;
};

// Unit solids share geometry across frames. Dimensions are full extents in world units.
// The cylinder points up Y. The ring lies in the XY plane.
let solids: ReturnType<typeof unitSolids> | undefined;
function unitSolids() {
 return {
  box: new BoxGeometry(1, 1, 1),
  cylinder: new CylinderGeometry(.5, .5, 1, 32),
  sphere: new SphereGeometry(.5, 24, 16),
  ring: new TorusGeometry(.375, .125, 10, 36).scale(1, 1, 4),
 };
}

/** Orthographic diagram with an explicit world scale, transparent behind the solids. */
export function Mechanism3D({parts, width, height, camera = [6, 4, 8], target = [0, 0, 0], viewHeight = 6}: Props) {
 const host = useRef<HTMLDivElement>(null);
 const renderer = useRef<SVGRenderer | null>(null);
 useLayoutEffect(() => {
  const element = host.current!;
  const svg = new SVGRenderer();
  svg.setPrecision(2);
  element.appendChild(svg.domElement);
  renderer.current = svg;
  return () => { svg.domElement.remove(); renderer.current = null; };
 }, []);

 useLayoutEffect(() => {
  const svg = renderer.current!;
  svg.setSize(width, height);
  const halfY = viewHeight / 2;
  const halfX = halfY * width / height;
  const lens = new OrthographicCamera(-halfX, halfX, halfY, -halfY, .01, 1000);
  lens.position.set(...camera);
  lens.lookAt(...target);
  const scene = new Scene();
  const light = new DirectionalLight(0xffffff, 1.25);
  light.position.set(-3, 6, 8);
  scene.add(new AmbientLight(0xffffff, .65), light);
  const materials = new Map<string, MeshLambertMaterial>();
  solids ??= unitSolids();
  for (const part of parts) {
   let material = materials.get(part.color);
   if (!material) {
    material = new MeshLambertMaterial({color: part.color});
    materials.set(part.color, material);
   }
   const mesh = new Mesh(solids[part.shape], material);
   mesh.scale.set(...part.size);
   mesh.position.set(...(part.at ?? [0, 0, 0] as Vector));
   const [x, y, z] = part.rotation ?? [0, 0, 0];
   mesh.rotation.set(MathUtils.degToRad(x), MathUtils.degToRad(y), MathUtils.degToRad(z));
   scene.add(mesh);
  }
  svg.render(scene, lens);
  svg.domElement.style.backgroundColor = 'transparent';
  for (const material of materials.values()) material.dispose();
 }, [parts, width, height, camera, target, viewHeight]);
 return <div ref={host} style={{width, height, pointerEvents: 'none'}} />;
}
