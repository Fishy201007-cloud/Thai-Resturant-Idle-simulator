// render.js — the 3D restaurant scene (Three.js)
// Builds a low-poly Thai restaurant, five cooking stations, hireable chef
// figurines, hanging lanterns and ambient customers. Exposes a small API
// that main.js (the idle-game logic) drives.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const STATION_COLORS = [0x4a4a4a, 0xb33a2e, 0xd98a1f, 0xf2e3c6, 0xd97a3f];

function makeCanvasTexture(draw, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function floorTexture() {
  return makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = "#6b4228";
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 2;
    const n = 8;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo((i * s) / n, 0);
      ctx.lineTo((i * s) / n, s);
      ctx.stroke();
    }
    for (let i = 0; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i * s) / n);
      ctx.lineTo(s, (i * s) / n);
      ctx.stroke();
    }
  });
}

function wallTexture() {
  return makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = "#7a3a2a";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "rgba(232,184,75,0.35)";
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(232,184,75,0.55)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(s / 2 + Math.cos(a) * s * 0.3, s / 2 + Math.sin(a) * s * 0.3);
      ctx.lineTo(s / 2 + Math.cos(a) * s * 0.42, s / 2 + Math.sin(a) * s * 0.42);
      ctx.stroke();
    }
  });
}

function makeChef(color) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b58a, roughness: 0.7 });
  const hatMat = new THREE.MeshStandardMaterial({ color });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.32, 4, 8), bodyMat);
  body.position.y = 0.34;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skinMat);
  head.position.y = 0.66;
  head.castShadow = true;
  g.add(head);

  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.16, 10), hatMat);
  hat.position.y = 0.82;
  g.add(hat);
  const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
  hatTop.position.y = 0.9;
  g.add(hatTop);

  g.userData.bobOffset = Math.random() * Math.PI * 2;
  return g;
}

function makeCustomer() {
  const g = new THREE.Group();
  const colors = [0x5c8fd9, 0xd9815c, 0x7fb86b, 0xd9c05c, 0xb57fd9];
  const col = colors[Math.floor(Math.random() * colors.length)];
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.15, 0.3, 4, 8),
    new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 })
  );
  body.position.y = 0.3;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe6b58a })
  );
  head.position.y = 0.58;
  g.add(head);
  return g;
}

function stationGeometry(index, color) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x3a2317, roughness: 0.9 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.4, metalness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.8), baseMat);
  base.position.y = 0.35;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  let top;
  switch (index) {
    case 0: {
      // Wok — Pad Thai
      top = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), metalMat);
      top.rotation.x = Math.PI;
      top.position.y = 0.78;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 8, 20), accentMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.78;
      g.add(rim);
      break;
    }
    case 1: {
      // Pot — Tom Yum
      top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.42, 16), metalMat);
      top.position.y = 0.92;
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), accentMat);
      lid.position.y = 1.13;
      g.add(lid);
      break;
    }
    case 2: {
      // Pan — Green Curry
      top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 20), metalMat);
      top.position.y = 0.76;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), metalMat);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0.55, 0.76, 0);
      g.add(handle);
      const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 20), accentMat);
      sauce.position.y = 0.83;
      g.add(sauce);
      break;
    }
    case 3: {
      // Dessert cart — Mango Sticky Rice
      top = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.6), metalMat);
      top.position.y = 0.76;
      for (let i = -1; i <= 1; i++) {
        const rice = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xfbf3df })
        );
        rice.position.set(i * 0.26, 0.9, -0.05);
        rice.scale.y = 0.7;
        g.add(rice);
        const mango = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 8), accentMat);
        mango.position.set(i * 0.26, 1.02, 0.12);
        g.add(mango);
      }
      break;
    }
    default: {
      // Drink cart — Thai Iced Tea
      top = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.6), metalMat);
      top.position.y = 0.76;
      for (let i = -1; i <= 1; i += 2) {
        const glass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.09, 0.3, 12),
          new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, roughness: 0.1 })
        );
        glass.position.set(i * 0.25, 0.97, 0);
        g.add(glass);
        const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.16, 12), accentMat);
        tea.position.set(i * 0.25, 0.9, 0);
        g.add(tea);
        const milk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12),
          new THREE.MeshStandardMaterial({ color: 0xfff4e0 })
        );
        milk.position.set(i * 0.25, 0.99, 0);
        g.add(milk);
      }
    }
  }
  if (top) {
    top.castShadow = true;
    g.add(top);
  }

  // locked veil
  const veil = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 1.3, 1.0),
    new THREE.MeshStandardMaterial({ color: 0x000000, transparent: true, opacity: 0.55 })
  );
  veil.position.y = 0.6;
  veil.visible = false;
  g.add(veil);
  g.userData.veil = veil;
  g.userData.top = top;
  g.userData.base = base;

  return g;
}

export function createRestaurant(canvas, { onStationTap } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120b08);
  scene.fog = new THREE.Fog(0x120b08, 10, 26);

  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 7.5, 9.5);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.6, 0);
  controls.minDistance = 5;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minPolarAngle = Math.PI * 0.15;
  controls.enablePan = false;
  controls.update();

  // Lighting
  scene.add(new THREE.AmbientLight(0x8899bb, 0.55));
  const moon = new THREE.DirectionalLight(0xaebfe0, 0.5);
  moon.position.set(-6, 10, -4);
  scene.add(moon);
  const warm = new THREE.DirectionalLight(0xffdca8, 0.9);
  warm.position.set(5, 8, 6);
  warm.castShadow = true;
  warm.shadow.mapSize.set(1024, 1024);
  warm.shadow.camera.left = -10;
  warm.shadow.camera.right = 10;
  warm.shadow.camera.top = 10;
  warm.shadow.camera.bottom = -10;
  scene.add(warm);

  // Floor
  const floorTex = floorTexture();
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(6, 6);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(11, 48),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Back wall
  const wallTex = wallTexture();
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 11, 6, 48, 1, true, Math.PI * 0.15, Math.PI * 1.7),
    new THREE.MeshStandardMaterial({ map: wallTex, side: THREE.BackSide, roughness: 1 })
  );
  wall.position.y = 3;
  scene.add(wall);

  // Lanterns
  const lanterns = [];
  const lanternColors = [0xe8574a, 0xe8b84b, 0xe8574a, 0xe8b84b, 0xe8574a];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const r = 7.5;
    const group = new THREE.Group();
    group.position.set(Math.cos(angle) * r, 4.6, Math.sin(angle) * r);
    const cordMat = new THREE.MeshStandardMaterial({ color: 0x1a0f0a });
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 6), cordMat);
    cord.position.y = 0.4;
    group.add(cord);
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: lanternColors[i], emissive: lanternColors[i], emissiveIntensity: 0.9 })
    );
    group.add(lantern);
    const light = new THREE.PointLight(lanternColors[i], 1.1, 6, 2);
    group.add(light);
    group.userData.swingOffset = Math.random() * Math.PI * 2;
    scene.add(group);
    lanterns.push(group);
  }

  // Stations
  const stationCount = 5;
  const stations = [];
  for (let i = 0; i < stationCount; i++) {
    const g = stationGeometry(i, STATION_COLORS[i]);
    const spread = 2.3;
    g.position.set((i - (stationCount - 1) / 2) * spread, 0, -0.2);
    g.userData.index = i;
    g.userData.chefs = [];
    g.userData.bounce = 0;
    scene.add(g);
    stations.push(g);
  }

  // Counter line behind stations
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(stationCount * 2.3 + 1, 0.08, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.9 })
  );
  counter.position.set(0, 0.02, -0.2);
  counter.receiveShadow = true;
  scene.add(counter);

  // Customers (decorative)
  const customers = [];
  function spawnCustomer() {
    if (customers.length > 6) return;
    const c = makeCustomer();
    const startX = (Math.random() - 0.5) * 8;
    c.position.set(startX, 0, 6.5);
    const targetZ = 2.2 + Math.random() * 1.2;
    c.userData.target = new THREE.Vector3(startX + (Math.random() - 0.5) * 2, 0, targetZ);
    c.userData.life = 6 + Math.random() * 3;
    scene.add(c);
    customers.push(c);
  }

  // Raycasting
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function handleTap(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(stations, true);
    if (hits.length) {
      let obj = hits[0].object;
      while (obj && obj.userData.index === undefined) obj = obj.parent;
      if (obj && onStationTap) onStationTap(obj.userData.index);
    }
  }

  let downPos = null;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!downPos) return;
    const dx = e.clientX - downPos.x;
    const dy = e.clientY - downPos.y;
    if (Math.hypot(dx, dy) < 8) handleTap(e.clientX, e.clientY);
    downPos = null;
  });

  function onResize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener("resize", onResize);

  const clock = new THREE.Clock();
  let spawnTimer = 0;

  function screenPos(worldPos) {
    const v = worldPos.clone().project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * innerWidth,
      y: (-v.y * 0.5 + 0.5) * innerHeight,
      visible: v.z < 1,
    };
  }

  function stationWorldTop(index) {
    const s = stations[index];
    const p = s.position.clone();
    p.y += 1.3;
    return p;
  }

  function setLocked(index, locked) {
    stations[index].userData.veil.visible = locked;
  }

  function bounce(index) {
    stations[index].userData.bounce = 1;
  }

  function setChefCount(index, count) {
    const s = stations[index];
    const chefs = s.userData.chefs;
    while (chefs.length < count) {
      const chef = makeChef(STATION_COLORS[index]);
      const n = chefs.length;
      chef.position.set(0.5 + n * 0.32, 0, 0.65);
      s.add(chef);
      chefs.push(chef);
    }
    while (chefs.length > count) {
      const chef = chefs.pop();
      s.remove(chef);
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    lanterns.forEach((l) => {
      l.rotation.z = Math.sin(t * 0.8 + l.userData.swingOffset) * 0.12;
    });

    stations.forEach((s) => {
      if (s.userData.bounce > 0) {
        s.userData.bounce = Math.max(0, s.userData.bounce - dt * 2.2);
      }
      const b = s.userData.bounce;
      const top = s.userData.top;
      if (top) top.position.y = top.position.y; // placeholder (scale handled below)
      s.scale.y = 1 + Math.sin(b * Math.PI) * 0.08;
      s.userData.chefs.forEach((chef, i) => {
        chef.position.y = Math.sin(t * 3 + chef.userData.bobOffset) * 0.03 + 0.02;
        chef.rotation.y = Math.sin(t * 0.5 + i) * 0.3;
      });
    });

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnTimer = 3 + Math.random() * 4;
      spawnCustomer();
    }
    for (let i = customers.length - 1; i >= 0; i--) {
      const c = customers[i];
      c.position.lerp(c.userData.target, dt * 0.6);
      c.userData.life -= dt;
      if (c.userData.life < 1) c.scale.setScalar(Math.max(0, c.userData.life));
      if (c.userData.life <= 0) {
        scene.remove(c);
        customers.splice(i, 1);
      }
    }

    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  return {
    setLocked,
    bounce,
    setChefCount,
    stationScreenPos: (i) => screenPos(stationWorldTop(i)),
    stationCount,
  };
}
