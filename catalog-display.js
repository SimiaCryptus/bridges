/**
 * games/bridges/catalog-display.js
 * Custom 3D catalog backdrop for Bridges:
 * Floating hexagonal tiles with glowing dual-color arched 3D bridge ribbons
 * curving over one another across the backdrop.
 */

export function createCatalogDisplay({ THREE, group, accentColor }) {
  const hexGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.12, 6);
  const p1Color = accentColor.clone();
  const p2Color = new THREE.Color('#ff6b8b');

  const p1Mat = new THREE.MeshStandardMaterial({
    color: p1Color,
    emissive: p1Color,
    emissiveIntensity: 0.6,
    roughness: 0.3,
    transparent: true,
    opacity: 0.78,
  });
  const p2Mat = new THREE.MeshStandardMaterial({
    color: p2Color,
    emissive: p2Color,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    transparent: true,
    opacity: 0.78,
  });

  const nodes = [];
  for (let i = 0; i < 16; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (3.5 + (i % 4) * 1.9);
    const y = 0.5 + Math.floor(i / 4) * 1.7;
    const z = -4.0 - (i % 3) * 1.8;
    const hex = new THREE.Mesh(hexGeo, i % 2 === 0 ? p1Mat : p2Mat);
    hex.position.set(x, y, z);
    hex.rotation.x = Math.PI * 0.35;
    hex.userData = { baseY: y, phase: i * 0.7 };
    group.add(hex);
    nodes.push(hex);
  }

  // Glowing arched 3D bridge ribbons spanning across the sky
  const arches = [];
  const archSpecs = [
    { p0: [-8.5, 1.2, -5.0], p1: [0, 5.8, -5.8], p2: [8.5, 1.2, -5.0], mat: p1Mat },
    { p0: [-7.2, 4.4, -6.5], p1: [0, 1.6, -4.4], p2: [7.2, 4.4, -6.5], mat: p2Mat },
    { p0: [-9.2, 3.0, -7.2], p1: [0, 6.8, -6.2], p2: [9.2, 3.0, -7.2], mat: p1Mat },
  ];
  for (const spec of archSpecs) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(...spec.p0),
      new THREE.Vector3(...spec.p1),
      new THREE.Vector3(...spec.p2)
    );
    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.11, 8, false);
    const mesh = new THREE.Mesh(tubeGeo, spec.mat);
    group.add(mesh);
    arches.push(mesh);
  }

  // Glowing pulse beads travelling along the bridges
  const beadGeo = new THREE.SphereGeometry(0.18, 12, 12);
  const beads = archSpecs.map((spec, i) => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(...spec.p0),
      new THREE.Vector3(...spec.p1),
      new THREE.Vector3(...spec.p2)
    );
    const bead = new THREE.Mesh(
      beadGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    group.add(bead);
    return { mesh: bead, curve, phase: i * 0.33, speed: 0.22 + i * 0.05 };
  });

  return {
    update(dt, t) {
      for (const n of nodes) {
        n.position.y = n.userData.baseY + Math.sin(t * 1.1 + n.userData.phase) * 0.25;
        n.rotation.y += dt * 0.45;
      }
      for (const b of beads) {
        const u = (t * b.speed + b.phase) % 1;
        b.curve.getPoint(u, b.mesh.position);
      }
    },
  };
}
