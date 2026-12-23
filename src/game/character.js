export function createToyCharacter(THREE, options = {}) {
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);

  const mat = (color, roughness = 0.72) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
  const bodyMat = mat(options.bodyColor ?? 0xff8b62);
  const headMat = mat(options.headColor ?? 0xffd2a3);
  const darkMat = mat(0x27334d);
  const whiteMat = mat(0xffffff, 0.35);
  const eyeMat = mat(0x17243a, 0.35);
  const shoeMat = mat(options.shoeColor ?? 0x5b63d8);
  const accentMat = mat(options.accentColor ?? 0xc8ff65);

  const sphere = (parent, radius, material, position, scale) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 16), material);
    mesh.position.set(position[0], position[1], position[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const capsule = (parent, radius, length, material, position, rotation) => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 5, 10), material);
    mesh.position.set(position[0], position[1], position[2]);
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const torso = capsule(visual, 0.37, 0.55, bodyMat, [0, 1.02, 0], [0, 0, 0]);
  torso.scale.set(1, 0.94, 0.78);
  sphere(visual, 0.43, headMat, [0, 1.91, 0.015], [1, 1.02, 0.9]);

  // Soft toy ears and a little tuft make the silhouette readable from the camera.
  sphere(visual, 0.13, headMat, [-0.39, 2.0, 0], [0.8, 1.1, 0.8]);
  sphere(visual, 0.13, headMat, [0.39, 2.0, 0], [0.8, 1.1, 0.8]);
  sphere(visual, 0.12, accentMat, [0.05, 2.31, -0.02], [0.85, 1.15, 0.85]);
  if (options.ears) {
    sphere(visual, 0.19, accentMat, [-0.35, 2.2, -0.02], [0.55, 1.7, 0.6]);
    sphere(visual, 0.19, accentMat, [0.35, 2.2, -0.02], [0.55, 1.7, 0.6]);
  }
  if (options.visor) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.13, 0.12), accentMat);
    visor.position.set(0, 2.03, 0.37);
    visor.castShadow = true;
    visual.add(visor);
  }

  // Eyes face the positive Z direction.
  sphere(visual, 0.105, whiteMat, [-0.16, 1.98, 0.365], [1, 1.1, 0.48]);
  sphere(visual, 0.105, whiteMat, [0.16, 1.98, 0.365], [1, 1.1, 0.48]);
  sphere(visual, 0.052, eyeMat, [-0.145, 1.97, 0.414], [1, 1, 0.55]);
  sphere(visual, 0.052, eyeMat, [0.175, 1.97, 0.414], [1, 1, 0.55]);
  sphere(visual, 0.055, mat(0xf28b70), [0, 1.79, 0.385], [1.2, 0.6, 0.55]);

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.105, 1.75, 0.405),
    new THREE.Vector3(0, 1.70, 0.43),
    new THREE.Vector3(0.105, 1.75, 0.405)
  ]);
  const smile = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 12, 0.018, 6, false), darkMat);
  visual.add(smile);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.5, 0.24), darkMat);
  backpack.position.set(0, 1.08, -0.31);
  backpack.castShadow = true;
  visual.add(backpack);
  sphere(visual, 0.11, accentMat, [0, 1.1, -0.45], [1.1, 1, 0.5]);

  const arms = [];
  for (const side of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.42, 1.31, 0);
    visual.add(armPivot);
    const arm = capsule(armPivot, 0.14, 0.42, headMat, [0, -0.24, 0], [0, 0, side * -0.12]);
    sphere(armPivot, 0.15, bodyMat, [0, -0.47, 0]);
    arms.push(armPivot);
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.19, 0.55, 0);
    visual.add(legPivot);
    capsule(legPivot, 0.16, 0.35, darkMat, [0, -0.2, 0], [0, 0, 0]);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.18, 0.42), shoeMat);
    shoe.position.set(0, -0.43, 0.075);
    shoe.castShadow = true;
    legPivot.add(shoe);
    sphere(legPivot, 0.045, accentMat, [0, -0.43, 0.29], [1.2, 0.8, 0.4]);
    legs.push(legPivot);
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 28),
    new THREE.MeshBasicMaterial({ color: 0x24435a, transparent: true, opacity: 0.22, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  // Keep the mascot compact and short without changing the movement physics.
  root.scale.setScalar(0.78);
  root.userData.animation = { visual, arms, legs, shadow };
  return root;
}

export function animateToyCharacter(character, state, time) {
  const parts = character.userData.animation;
  const moving = Math.min(1, state.moveAmount || 0);
  const dashing = Boolean(state.dashing);
  const landing = Math.max(0, Math.min(1, state.landing || 0));
  const running = time * (moving > 0.08 ? 12 : 2.2);
  const jump = state.jumpHeight || 0;
  const falling = Boolean(state.falling);
  parts.visual.position.y = Math.sin(running * 2) * 0.045 * moving + (moving < 0.08 ? Math.sin(time * 2.2) * 0.025 : 0);
  parts.visual.scale.set(1 + landing * 0.1, 1 - landing * 0.2, 1 + landing * 0.1);
  parts.visual.rotation.z = Math.sin(running) * 0.08 * moving + (dashing ? -0.16 : 0);
  parts.arms[0].rotation.x = Math.sin(running) * 0.75 * moving - jump * 0.15 - (dashing ? 0.45 : 0);
  parts.arms[1].rotation.x = -Math.sin(running) * 0.75 * moving - jump * 0.15 - (dashing ? 0.45 : 0);
  parts.arms[0].rotation.z = 0.08;
  parts.arms[1].rotation.z = -0.08;
  parts.legs[0].rotation.x = -Math.sin(running) * 0.68 * moving - (dashing ? 0.25 : 0);
  parts.legs[1].rotation.x = Math.sin(running) * 0.68 * moving + (dashing ? 0.25 : 0);
  if (jump > 0.08 || falling) {
    parts.arms[0].rotation.z = 0.72;
    parts.arms[1].rotation.z = -0.72;
    parts.legs[0].rotation.x = -0.45;
    parts.legs[1].rotation.x = 0.45;
  }
  parts.shadow.scale.setScalar(Math.max(0.55, 1 - jump * 0.12));
  parts.shadow.material.opacity = Math.max(0.08, 0.22 - jump * 0.035);
  if (falling) parts.visual.rotation.z += Math.sin(time * 7) * 0.18;
}
