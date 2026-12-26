import * as THREE from 'three';
import { Kit, mesh } from './kit';

export type VehicleName = 'scooter' | 'car' | 'plane' | 'chopper';
export interface Vehicle {
  group: THREE.Group;
  /** Where the rider's feet-origin goes, relative to the vehicle. */
  seat: [number, number, number];
  spin(t: number): void;
}

const wheel = (k: Kit, x: number, y: number, z: number, r: number, w: number) => {
  k.cyl(r, r, w, '#2a2c33', { at: [x, y, z], rot: [0, 0, Math.PI / 2] }, 14);
  k.cyl(r * 0.52, r * 0.52, w + 0.02, '#d8dce2', { at: [x, y, z], rot: [0, 0, Math.PI / 2] }, 10);
};

/** Small toy vehicles in the player's colour, facing +z. */
export function vehicle(name: VehicleName, color: string): Vehicle {
  const group = new THREE.Group();
  const k = new Kit();
  const deep = `#${new THREE.Color(color).multiplyScalar(0.62).getHexString()}`;
  let rotor: THREE.Mesh | null = null;
  let seat: [number, number, number] = [0, 0, 0];
  if (name === 'scooter') {
    wheel(k, 0, 0.15, 0.56, 0.15, 0.09);
    wheel(k, 0, 0.15, -0.46, 0.15, 0.1);
    k.box(0.3, 0.07, 0.6, deep, { at: [0, 0.22, 0.12] });
    k.box(0.34, 0.28, 0.52, color, { at: [0, 0.36, -0.36] });
    k.ball(0.2, color, { at: [0, 0.38, -0.6], scale: [0.85, 0.75, 1] });
    k.box(0.28, 0.09, 0.56, '#4a2f22', { at: [0, 0.54, -0.32] });
    k.box(0.36, 0.52, 0.06, color, { at: [0, 0.5, 0.42], rot: [-0.24, 0, 0] });
    k.cyl(0.035, 0.035, 0.7, '#d8dce2', { at: [0, 0.55, 0.47], rot: [-0.24, 0, 0] }, 8);
    k.cyl(0.022, 0.022, 0.62, '#2a2c33', { at: [0, 0.89, 0.36], rot: [0, 0, Math.PI / 2] }, 6);
    k.ball(0.09, '#fff3c4', { at: [0, 0.8, 0.5] });
    k.box(0.16, 0.05, 0.3, color, { at: [0, 0.32, 0.6] });
    seat = [0, 0.1, -0.24];
  } else if (name === 'car') {
    for (const x of [-0.42, 0.42]) for (const z of [-0.55, 0.58]) wheel(k, x, 0.19, z, 0.19, 0.14);
    k.box(0.88, 0.3, 1.72, color, { at: [0, 0.34, 0] });
    k.box(0.8, 0.14, 0.5, color, { at: [0, 0.52, 0.56], rot: [0.1, 0, 0] });
    k.box(0.8, 0.2, 0.34, color, { at: [0, 0.55, -0.66] });
    k.box(0.62, 0.32, 0.1, '#fff0d6', { at: [0, 0.68, -0.42], rot: [-0.18, 0, 0] });
    k.box(0.72, 0.24, 0.035, '#bfe6f2', { at: [0, 0.69, 0.3], rot: [-0.4, 0, 0] });
    k.box(0.92, 0.08, 0.12, '#e8ebef', { at: [0, 0.25, 0.86] });
    k.box(0.92, 0.08, 0.12, '#e8ebef', { at: [0, 0.25, -0.86] });
    for (const x of [-0.3, 0.3]) { k.ball(0.09, '#fff3c4', { at: [x, 0.42, 0.85] }); k.box(0.12, 0.08, 0.04, '#e23f3a', { at: [x, 0.42, -0.87] }); }
    k.add(new THREE.TorusGeometry(0.13, 0.02, 5, 14), '#2a2c33', { at: [0, 0.7, 0.16], rot: [-0.7, 0, 0] });
    seat = [0, 0.02, -0.24];
  } else if (name === 'plane') {
    k.add(new THREE.CapsuleGeometry(0.33, 1.1, 4, 12), color, { at: [0, 0.5, 0], rot: [Math.PI / 2, 0, 0] });
    k.cone(0.2, 0.3, '#fff3dc', { at: [0, 0.5, 0.98], rot: [Math.PI / 2, 0, 0] }, 12);
    k.box(2.9, 0.07, 0.56, '#fff3dc', { at: [0, 0.4, 0.18] });
    k.box(0.4, 0.075, 0.57, deep, { at: [1.2, 0.4, 0.18] });
    k.box(0.4, 0.075, 0.57, deep, { at: [-1.2, 0.4, 0.18] });
    k.box(1.1, 0.06, 0.32, '#fff3dc', { at: [0, 0.58, -0.82] });
    k.box(0.07, 0.5, 0.36, deep, { at: [0, 0.82, -0.84], rot: [-0.2, 0, 0] });
    k.box(0.46, 0.18, 0.03, '#bfe6f2', { at: [0, 0.88, 0.34], rot: [-0.4, 0, 0] });
    for (const x of [-0.3, 0.3]) wheel(k, x, 0.09, 0.3, 0.1, 0.06);
    const p = new Kit();
    p.box(0.07, 1.15, 0.03, '#5a3a26');
    p.ball(0.07, '#f2bf3b');
    rotor = mesh(p);
    rotor.position.set(0, 0.5, 1.14);
    seat = [0, 0.18, -0.1];
  } else {
    k.ball(0.55, color, { at: [0, 0.72, 0.1], scale: [0.85, 0.85, 1.15] }, 2);
    k.ball(0.42, '#bfe6f2', { at: [0, 0.8, 0.42], scale: [0.9, 0.75, 0.95] }, 2);
    k.box(0.14, 0.14, 1.1, color, { at: [0, 0.82, -0.85] });
    k.box(0.06, 0.45, 0.24, deep, { at: [0, 1.0, -1.35] });
    for (const x of [-0.36, 0.36]) { k.box(0.05, 0.05, 1.2, '#5a5f6b', { at: [x, 0.08, 0.05] }); k.box(0.04, 0.26, 0.04, '#5a5f6b', { at: [x * 0.9, 0.2, 0.25] }); k.box(0.04, 0.26, 0.04, '#5a5f6b', { at: [x * 0.9, 0.2, -0.2] }); }
    k.cyl(0.04, 0.04, 0.24, '#5a5f6b', { at: [0, 1.26, 0.05] }, 6);
    const p = new Kit();
    p.box(2.7, 0.03, 0.13, '#3a3f4a');
    p.box(0.13, 0.03, 2.7, '#3a3f4a');
    rotor = mesh(p, false);
    rotor.position.set(0, 1.38, 0.05);
    // The rider sits below on a swing.
    for (const x of [-0.5, 0.5]) k.cyl(0.016, 0.016, 1.88, '#e8d9b4', { at: [x, -0.86, 0], rot: [0, 0, 0] }, 5);
    for (const x of [-0.43, 0.43]) k.box(0.2, 0.04, 0.04, '#5a5f6b', { at: [x, 0.08, 0] });
    k.box(1.1, 0.05, 0.3, '#b98552', { at: [0, -1.82, 0] });
    seat = [0, -2.25, 0];
  }
  group.add(mesh(k));
  if (rotor) group.add(rotor);
  return {
    group,
    seat,
    spin: (t) => { if (rotor) { if (name === 'plane') rotor.rotation.z = t * 34; else rotor.rotation.y = t * 26; } },
  };
}
