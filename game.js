(() => {
  const ARENA_HALF_W = 14;
  const ARENA_HALF_D = 10;

  const WEAPONS = ["rifle", "blade", "scatter"];
  const WEAPON_LABELS = {
    rifle: "Plasma Rifle",
    blade: "Pulse Blade",
    scatter: "Scatter Gun"
  };

  const urlParams = new URLSearchParams(location.search);
  let activeRoom = (urlParams.get("room") || "").trim().toUpperCase();

  const connStatus = document.getElementById("connStatus");
  const roomCodeEl = document.getElementById("roomCode");
  const padUrlEl = document.getElementById("padUrl");
  const slotsEl = document.getElementById("slots");
  const playerCountEl = document.getElementById("playerCount");
  const hudSummaryEl = document.getElementById("hudSummary");
  const overlayMsg = document.getElementById("overlayMsg");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySub = document.getElementById("overlaySub");
  const logEl = document.getElementById("log");
  const qrBox = document.getElementById("qrBox");
  const stageBox = document.getElementById("stageBox");

  let highScore = Number(localStorage.getItem("stickman_3d_high") || 0);
  const fighters = new Map();
  let enemies = [];
  let projectiles = [];
  let particles = [];
  let pickups = [];

  let wave = 1;
  let waveToSpawn = 0;
  let spawnTimer = 0.5;
  let gameOver = false;
  let ws = null;
  let threeReady = false;

  // Objek Three.js (diinisialisasi bila THREE tersedia)
  let THREE = null;
  let scene = null;
  let camera = null;
  let renderer = null;

  function updateHud() {
    hudSummaryEl.textContent = `Wave ${wave} • High Score: ${highScore}`;
  }

  function setOverlay(visible, title = "", sub = "") {
    if (visible) {
      overlayTitle.textContent = title;
      overlaySub.textContent = sub;
      overlayMsg.classList.remove("hidden");
    } else {
      overlayMsg.classList.add("hidden");
    }
  }

  function renderSlots() {
    const list = Array.from(fighters.values()).sort((a, b) => a.slot - b.slot);
    playerCountEl.textContent = list.length;
    const bySlot = new Map(list.map((f) => [f.slot, f]));
    let html = "";
    for (let s = 1; s <= 4; s++) {
      const f = bySlot.get(s);
      if (f) {
        html += `
          <div class="slot active" style="border-color: ${f.color};">
            <div style="font-weight: 700; color: ${f.color}; font-size: 13px;">${f.id} • ${f.name}</div>
            <div class="score-num">${f.score} <span class="muted">pts</span></div>
            <div class="muted">HP ${Math.max(0, Math.round(f.hp))} • ${WEAPON_LABELS[WEAPONS[f.weaponIndex]]} Lv.${f.weaponLevel}</div>
          </div>
        `;
      } else {
        html += `<div class="slot"><div class="muted">Slot ${s}</div><div class="muted">Kosong</div></div>`;
      }
    }
    slotsEl.innerHTML = html;
  }

  function initThreeIfNeeded() {
    if (threeReady || !window.THREE) return threeReady;
    THREE = window.THREE;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b16);
    scene.fog = new THREE.FogExp2(0x060b16, 0.022);

    camera = new THREE.PerspectiveCamera(
      52,
      stageBox.clientWidth / Math.max(1, stageBox.clientHeight),
      0.1,
      120
    );
    camera.position.set(0, 15.5, 17.5);
    camera.lookAt(0, 0.8, 0.5);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(stageBox.clientWidth, stageBox.clientHeight);
    renderer.shadowMap.enabled = true;
    stageBox.insertBefore(renderer.domElement, overlayMsg);

    window.addEventListener("resize", () => {
      if (!renderer || !camera) return;
      const w = stageBox.clientWidth;
      const h = Math.max(1, stageBox.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });

    const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.95);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(10, 22, 12);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 1.8, 35);
    rimLight.position.set(0, 6, -8);
    scene.add(rimLight);

    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_HALF_W * 2 + 1, 0.6, ARENA_HALF_D * 2 + 1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.2 })
    );
    floorMesh.position.y = -0.3;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const gridHelper = new THREE.GridHelper(ARENA_HALF_W * 2, 14, 0x38bdf8, 0x1e293b);
    gridHelper.scale.set(1, 1, ARENA_HALF_D / ARENA_HALF_W);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_HALF_W * 2 + 1.4, 1.4, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 })
    );
    backWall.position.set(0, 0.7, -ARENA_HALF_D - 0.5);
    scene.add(backWall);

    threeReady = true;
    return true;
  }

  function createStickman3D(hexColor, scale = 1) {
    if (!initThreeIfNeeded()) return null;

    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: hexColor, roughness: 0.35, metalness: 0.2 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 16), mat);
    head.position.y = 2.05;
    head.castShadow = true;
    root.add(head);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.15, 10), mat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    root.add(torso);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.18, 0.6, 0);
    const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.65, 8), mat);
    leftLeg.position.y = -0.32;
    leftLeg.castShadow = true;
    leftLegPivot.add(leftLeg);
    root.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.18, 0.6, 0);
    const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.65, 8), mat);
    rightLeg.position.y = -0.32;
    rightLeg.castShadow = true;
    rightLegPivot.add(rightLeg);
    root.add(rightLegPivot);

    const armPivot = new THREE.Group();
    armPivot.position.set(0, 1.55, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.65, 8), jointMat);
    arm.position.set(0.35, -0.05, 0);
    arm.rotation.z = -Math.PI / 2.6;
    armPivot.add(arm);

    const gun = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.18, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 })
    );
    gun.position.set(0.75, 0.02, 0);
    armPivot.add(gun);
    root.add(armPivot);

    root.scale.setScalar(scale);
    scene.add(root);

    return { root, leftLegPivot, rightLegPivot, armPivot, mat };
  }

  function spawn3DParticles(x, y, z, hexColor, count = 8) {
    if (!initThreeIfNeeded()) return;
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: hexColor });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 7;
      particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: 2 + Math.random() * 5,
        vz: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.2,
        mesh
      });
    }
  }

  function makeFighter(p, idx = 0) {
    const startX = -4 + (idx % 4) * 2.6;
    const startZ = 3;
    const model = createStickman3D(p.color, 1.05);
    if (model) model.root.position.set(startX, 0, startZ);
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      x: startX,
      z: startZ,
      vx: 0,
      vz: 0,
      yaw: 0,
      animT: 0,
      hp: 100,
      maxHp: 100,
      score: 0,
      weaponIndex: 0,
      weaponLevel: 1,
      fireCd: 0,
      dashCd: 0,
      dashTimer: 0,
      invuln: 0,
      keys: new Set(),
      model
    };
  }

  function clearEntities3D() {
    for (const e of enemies) if (e.mesh && scene) scene.remove(e.mesh.root);
    enemies = [];
    for (const pr of projectiles) if (pr.mesh && scene) scene.remove(pr.mesh);
    projectiles = [];
    for (const pt of particles) if (pt.mesh && scene) scene.remove(pt.mesh);
    particles = [];
    for (const pk of pickups) if (pk.mesh && scene) scene.remove(pk.mesh);
    pickups = [];
  }

  function startWave(num) {
    wave = num;
    const isBoss = wave % 3 === 0;
    waveToSpawn = isBoss ? 5 + wave * 2 : 6 + wave * 3;
    spawnTimer = 0.4;

    if (isBoss) {
      const bossModel = createStickman3D(0xc084fc, 1.85);
      if (bossModel) bossModel.root.position.set(0, 0, -ARENA_HALF_D + 2.2);
      enemies.push({
        kind: "boss",
        x: 0,
        z: -ARENA_HALF_D + 2.2,
        vx: 4.5,
        vz: 0,
        r: 1.5,
        hp: 200 + wave * 50,
        maxHp: 200 + wave * 50,
        yaw: 0,
        animT: 0,
        shootCd: 1.2,
        mesh: bossModel
      });
    }
    updateHud();
  }

  function spawnEnemy3D() {
    const roll = Math.random();
    const kind = wave >= 2 && roll > 0.75 ? "tank" : roll > 0.45 ? "shooter" : "runner";
    const color = kind === "tank" ? 0xa855f7 : kind === "shooter" ? 0xfb923c : 0xef4444;
    const scale = kind === "tank" ? 1.3 : 1.0;

    const side = Math.floor(Math.random() * 4);
    let x = 0;
    let z = -ARENA_HALF_D + 1;
    if (side === 0) {
      x = (Math.random() - 0.5) * (ARENA_HALF_W * 1.8);
      z = -ARENA_HALF_D + 0.8;
    } else if (side === 1) {
      x = ARENA_HALF_W - 0.8;
      z = (Math.random() - 0.5) * (ARENA_HALF_D * 1.8);
    } else if (side === 2) {
      x = -ARENA_HALF_W + 0.8;
      z = (Math.random() - 0.5) * (ARENA_HALF_D * 1.8);
    } else {
      x = (Math.random() - 0.5) * (ARENA_HALF_W * 1.8);
      z = ARENA_HALF_D - 0.8;
    }

    const model = createStickman3D(color, scale);
    if (model) model.root.position.set(x, 0, z);

    enemies.push({
      kind,
      x,
      z,
      vx: 0,
      vz: 0,
      r: kind === "tank" ? 1.05 : 0.75,
      hp: kind === "tank" ? 65 + wave * 12 : 24 + wave * 5,
      maxHp: kind === "tank" ? 65 + wave * 12 : 24 + wave * 5,
      yaw: 0,
      animT: Math.random() * 6,
      shootCd: 1.4 + Math.random(),
      mesh: model
    });
  }

  function resetGame() {
    gameOver = false;
    clearEntities3D();
    let idx = 0;
    for (const f of fighters.values()) {
      if (f.model && scene) scene.remove(f.model.root);
      const fresh = makeFighter(f, idx++);
      fresh.keys = f.keys;
      fighters.set(f.id, fresh);
    }
    if (fighters.size > 0) {
      setOverlay(false);
      startWave(1);
    } else {
      wave = 1;
      updateHud();
      setOverlay(true, "Hubungkan HP untuk Mulai", "Buka tautan / scan QR Room di HP Anda");
    }
    renderSlots();
  }

  function syncFighters(list = []) {
    const ids = new Set(list.map((p) => p.id));
    for (const [id, f] of Array.from(fighters.entries())) {
      if (!ids.has(id)) {
        if (f.model && scene) scene.remove(f.model.root);
        fighters.delete(id);
      }
    }
    list.forEach((p, idx) => {
      if (!fighters.has(p.id)) {
        fighters.set(p.id, makeFighter(p, idx));
      } else {
        const cur = fighters.get(p.id);
        cur.name = p.name;
        cur.color = p.color;
        cur.slot = p.slot;
        if (!cur.model) {
          cur.model = createStickman3D(p.color, 1.05);
        } else if (cur.model.mat) {
          cur.model.mat.color.set(p.color);
        }
      }
    });

    if (fighters.size > 0) {
      if (gameOver) resetGame();
      else setOverlay(false);
      if (enemies.length === 0 && waveToSpawn === 0) startWave(1);
    } else {
      setOverlay(true, "Hubungkan HP untuk Mulai", "Buka tautan / scan QR Room di HP Anda");
    }
    renderSlots();
  }

  function addScore(f, pts) {
    f.score += pts;
    if (f.score > highScore) {
      highScore = f.score;
      localStorage.setItem("stickman_3d_high", String(highScore));
      updateHud();
    }
    renderSlots();
  }

  function spawnProjectile3D(x, z, vx, vz, dmg, hexColor, fromEnemy, ownerId = null) {
    let mesh = null;
    if (initThreeIfNeeded()) {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(fromEnemy ? 0.28 : 0.22, 10, 10),
        new THREE.MeshBasicMaterial({ color: hexColor })
      );
      mesh.position.set(x, 1.35, z);
      scene.add(mesh);
    }
    projectiles.push({ x, z, vx, vz, dmg, r: fromEnemy ? 0.45 : 0.35, fromEnemy, ownerId, mesh });
  }

  function fireWeapon3D(f) {
    if (gameOver || f.hp <= 0 || f.fireCd > 0) return;
    const wType = WEAPONS[f.weaponIndex];
    const dmgScale = 1 + (f.weaponLevel - 1) * 0.25;
    const dirX = Math.sin(f.yaw);
    const dirZ = Math.cos(f.yaw);

    if (wType === "rifle") {
      f.fireCd = Math.max(0.1, 0.22 - (f.weaponLevel - 1) * 0.02);
      const spd = 22;
      spawnProjectile3D(
        f.x + dirX * 1.2,
        f.z + dirZ * 1.2,
        dirX * spd,
        dirZ * spd,
        Math.round(14 * dmgScale),
        f.color,
        false,
        f.id
      );
    } else if (wType === "scatter") {
      f.fireCd = Math.max(0.28, 0.45 - (f.weaponLevel - 1) * 0.03);
      const spd = 20;
      for (const angOff of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const ang = f.yaw + angOff;
        spawnProjectile3D(
          f.x + Math.sin(ang) * 1.1,
          f.z + Math.cos(ang) * 1.1,
          Math.sin(ang) * spd,
          Math.cos(ang) * spd,
          Math.round(11 * dmgScale),
          0xfacc15,
          false,
          f.id
        );
      }
    } else {
      f.fireCd = Math.max(0.22, 0.36 - (f.weaponLevel - 1) * 0.03);
      const bx = f.x + dirX * 1.8;
      const bz = f.z + dirZ * 1.8;
      spawn3DParticles(bx, 1.2, bz, 0x38bdf8, 10);
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (Math.hypot(e.x - bx, e.z - bz) < 2.8 + e.r) {
          hitEnemy3D(i, Math.round(28 * dmgScale), f);
        }
      }
    }
  }

  function dash3D(f) {
    if (gameOver || f.hp <= 0 || f.dashCd > 0) return;
    f.dashCd = 0.9;
    f.dashTimer = 0.16;
    f.invuln = Math.max(f.invuln, 0.25);
    f.vx = Math.sin(f.yaw) * 24;
    f.vz = Math.cos(f.yaw) * 24;
    spawn3DParticles(f.x, 1.0, f.z, f.color, 9);
  }

  function switchWeapon3D(f) {
    if (gameOver || f.hp <= 0) return;
    f.weaponIndex = (f.weaponIndex + 1) % WEAPONS.length;
    spawn3DParticles(f.x, 2.2, f.z, 0x38bdf8, 6);
    renderSlots();
  }

  function handlePadInput(msg) {
    const f = fighters.get(msg.playerId);
    if (!f) return;
    if (msg.state === "down") {
      f.keys.add(msg.button);
      if (msg.button === "A") fireWeapon3D(f);
      if (msg.button === "B") dash3D(f);
      if (msg.button === "SWITCH") switchWeapon3D(f);
    } else if (msg.state === "up") {
      f.keys.delete(msg.button);
    }
  }

  function maybeDrop3D(x, z, isBoss) {
    const r = Math.random();
    const kind = isBoss || r < 0.2 ? "upgrade" : r < 0.36 ? "heal" : r < 0.62 ? "gem" : null;
    if (!kind) return;
    let mesh = null;
    if (initThreeIfNeeded()) {
      const color = kind === "upgrade" ? 0x38bdf8 : kind === "heal" ? 0x4ade80 : 0xfacc15;
      mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 })
      );
      mesh.position.set(x, 0.8, z);
      scene.add(mesh);
    }
    pickups.push({ x, z, kind, bobT: Math.random() * 5, mesh });
  }

  function hitEnemy3D(idx, dmg, attacker) {
    const e = enemies[idx];
    if (!e) return;
    e.hp -= dmg;
    spawn3DParticles(e.x, 1.3, e.z, e.kind === "boss" ? 0xe879f9 : 0xef4444, 5);
    if (e.hp <= 0) {
      if (attacker) addScore(attacker, e.kind === "boss" ? 250 : e.kind === "tank" ? 45 : 20);
      spawn3DParticles(e.x, 1.3, e.z, e.kind === "boss" ? 0xc084fc : 0xf97316, e.kind === "boss" ? 20 : 12);
      maybeDrop3D(e.x, e.z, e.kind === "boss");
      if (e.mesh && scene) scene.remove(e.mesh.root);
      enemies.splice(idx, 1);
    }
  }

  function hitFighter3D(f, dmg) {
    if (f.invuln > 0 || f.hp <= 0 || gameOver) return;
    f.hp = Math.max(0, f.hp - dmg);
    f.invuln = 0.85;
    spawn3DParticles(f.x, 1.3, f.z, 0xef4444, 10);
    renderSlots();
  }

  function update(dt) {
    particles = particles.filter((pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vy -= 14 * dt;
      pt.life -= dt;
      if (pt.mesh) {
        pt.mesh.position.set(pt.x, Math.max(0.1, pt.y), pt.z);
        pt.mesh.rotation.x += 6 * dt;
        pt.mesh.rotation.y += 6 * dt;
      }
      if (pt.life <= 0) {
        if (pt.mesh && scene) scene.remove(pt.mesh);
        return false;
      }
      return true;
    });

    if (fighters.size === 0 || gameOver) return;

    const alive = Array.from(fighters.values()).filter((f) => f.hp > 0);
    if (alive.length === 0) {
      gameOver = true;
      setOverlay(true, "STICKMAN TUMBANG!", "Klik 'Main Lagi' di atas untuk memulai Wave 1.");
      return;
    }

    for (const f of alive) {
      if (f.fireCd > 0) f.fireCd = Math.max(0, f.fireCd - dt);
      if (f.dashCd > 0) f.dashCd = Math.max(0, f.dashCd - dt);
      if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - dt);
      if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);

      if (f.keys.has("A")) fireWeapon3D(f);

      let mx = 0, mz = 0;
      if (f.keys.has("LEFT")) mx -= 1;
      if (f.keys.has("RIGHT")) mx += 1;
      if (f.keys.has("UP")) mz -= 1;
      if (f.keys.has("DOWN")) mz += 1;

      if (f.dashTimer <= 0) {
        const spd = 10.5;
        if (mx !== 0 || mz !== 0) {
          const len = Math.hypot(mx, mz);
          f.vx = (mx / len) * spd;
          f.vz = (mz / len) * spd;
          f.yaw = Math.atan2(mx, mz);
          f.animT += dt * 13;
        } else {
          f.vx = 0;
          f.vz = 0;
          f.animT = 0;
        }
      }

      f.x = Math.max(-ARENA_HALF_W + 0.8, Math.min(ARENA_HALF_W - 0.8, f.x + f.vx * dt));
      f.z = Math.max(-ARENA_HALF_D + 0.8, Math.min(ARENA_HALF_D - 0.8, f.z + f.vz * dt));

      if (f.model) {
        f.model.root.visible = !(f.invuln > 0 && Math.floor(f.invuln * 20) % 2 === 0);
        f.model.root.position.set(f.x, 0, f.z);
        f.model.root.rotation.y = f.yaw;
        f.model.leftLegPivot.rotation.x = Math.sin(f.animT) * 0.7;
        f.model.rightLegPivot.rotation.x = -Math.sin(f.animT) * 0.7;
        f.model.armPivot.rotation.x = f.fireCd > 0.08 ? -0.45 : 0;
      }
    }

    if (waveToSpawn > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0 && enemies.length < 12) {
        spawnEnemy3D();
        waveToSpawn -= 1;
        spawnTimer = Math.max(0.4, 1.0 - wave * 0.05);
      }
    } else if (enemies.length === 0) {
      startWave(wave + 1);
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.animT += dt * 9;

      let target = alive[0];
      let bestD = Infinity;
      for (const f of alive) {
        const d = Math.hypot(f.x - e.x, f.z - e.z);
        if (d < bestD) {
          bestD = d;
          target = f;
        }
      }

      const dx = target.x - e.x;
      const dz = target.z - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      e.yaw = Math.atan2(dx, dz);

      if (e.kind === "boss") {
        e.x += e.vx * dt;
        if (e.x < -ARENA_HALF_W + 2.5 || e.x > ARENA_HALF_W - 2.5) e.vx *= -1;
        e.shootCd -= dt;
        if (e.shootCd <= 0) {
          e.shootCd = Math.max(0.9, 1.6 - wave * 0.05);
          const baseAng = Math.atan2(dx, dz);
          for (const off of [-0.35, 0, 0.35]) {
            const ang = baseAng + off;
            spawnProjectile3D(e.x, e.z + 1.2, Math.sin(ang) * 10, Math.cos(ang) * 10, 14, 0xe879f9, true);
          }
        }
      } else {
        const spd = e.kind === "tank" ? 3.2 : e.kind === "shooter" ? 4.2 : 5.5 + Math.min(3, wave * 0.25);
        e.vx = (dx / dist) * spd;
        e.vz = (dz / dist) * spd;
        e.x = Math.max(-ARENA_HALF_W + 0.8, Math.min(ARENA_HALF_W - 0.8, e.x + e.vx * dt));
        e.z = Math.max(-ARENA_HALF_D + 0.8, Math.min(ARENA_HALF_D - 0.8, e.z + e.vz * dt));

        if (e.kind === "shooter") {
          e.shootCd -= dt;
          if (e.shootCd <= 0) {
            e.shootCd = Math.max(1.2, 2.2 - wave * 0.07);
            spawnProjectile3D(e.x, e.z, (dx / dist) * 11, (dz / dist) * 11, 11, 0xfb923c, true);
          }
        }
      }

      if (e.mesh) {
        e.mesh.root.position.set(e.x, 0, e.z);
        e.mesh.root.rotation.y = e.yaw;
        e.mesh.leftLegPivot.rotation.x = Math.sin(e.animT) * 0.65;
        e.mesh.rightLegPivot.rotation.x = -Math.sin(e.animT) * 0.65;
      }

      for (const f of alive) {
        if (Math.hypot(f.x - e.x, f.z - e.z) < e.r + 0.8) {
          hitFighter3D(f, e.kind === "boss" ? 20 : 12);
        }
      }
    }

    const nextProj = [];
    for (const pr of projectiles) {
      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      if (pr.mesh) pr.mesh.position.set(pr.x, 1.35, pr.z);

      if (Math.abs(pr.x) > ARENA_HALF_W + 2 || Math.abs(pr.z) > ARENA_HALF_D + 2) {
        if (pr.mesh && scene) scene.remove(pr.mesh);
        continue;
      }

      if (pr.fromEnemy) {
        let hitF = false;
        for (const f of alive) {
          if (Math.hypot(f.x - pr.x, f.z - pr.z) < pr.r + 0.7) {
            hitFighter3D(f, pr.dmg);
            hitF = true;
            break;
          }
        }
        if (hitF) {
          if (pr.mesh && scene) scene.remove(pr.mesh);
          continue;
        }
      } else {
        let hitE = false;
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (Math.hypot(e.x - pr.x, e.z - pr.z) < pr.r + e.r) {
            const owner = fighters.get(pr.ownerId) || alive[0];
            hitEnemy3D(i, pr.dmg, owner);
            hitE = true;
            break;
          }
        }
        if (hitE) {
          if (pr.mesh && scene) scene.remove(pr.mesh);
          continue;
        }
      }
      nextProj.push(pr);
    }
    projectiles = nextProj;

    pickups = pickups.filter((pk) => {
      pk.bobT += dt * 4;
      if (pk.mesh) {
        pk.mesh.position.y = 0.8 + Math.sin(pk.bobT) * 0.22;
        pk.mesh.rotation.y += 2.5 * dt;
      }

      for (const f of alive) {
        if (Math.hypot(f.x - pk.x, f.z - pk.z) < 1.35) {
          if (pk.kind === "upgrade") {
            f.weaponLevel = Math.min(6, f.weaponLevel + 1);
            if (f.weaponLevel % 2 === 0) f.weaponIndex = (f.weaponIndex + 1) % WEAPONS.length;
            addScore(f, 35);
          } else if (pk.kind === "heal") {
            f.hp = Math.min(f.maxHp, f.hp + 30);
            addScore(f, 15);
          } else {
            addScore(f, 50);
          }
          spawn3DParticles(pk.x, 1.0, pk.z, 0x38bdf8, 8);
          if (pk.mesh && scene) scene.remove(pk.mesh);
          return false;
        }
      }
      return true;
    });
  }

  let last = performance.now();
  function animate(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    if (initThreeIfNeeded() && renderer && scene && camera) {
      renderer.render(scene, camera);
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  function getPadLink(code) {
    return `${location.origin}/pad?room=${encodeURIComponent(code)}`;
  }

  function renderQr(link) {
    qrBox.innerHTML = "";
    qrBox.style.display = "block";
    const img = document.createElement("img");
    img.width = 72;
    img.height = 72;
    img.alt = "QR Code";
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=72x72&data=${encodeURIComponent(link)}`;
    img.onerror = () => {
      qrBox.style.display = "none";
    };
    qrBox.appendChild(img);
  }

  function addLog(text, color = "#e2e8f0") {
    const div = document.createElement("div");
    div.className = "log-item";
    div.style.color = color;
    div.textContent = `[${new Date().toLocaleTimeString()}] ${text}`;
    logEl.prepend(div);
    if (logEl.children.length > 100) logEl.removeChild(logEl.lastChild);
  }

  function connect(roomParam) {
    if (ws) {
      ws.onclose = null;
      ws.close();
    }
    const wsProto = location.protocol === "https:" ? "wss:" : "ws:";
    const qs = roomParam ? `&room=${encodeURIComponent(roomParam)}` : "";
    ws = new WebSocket(`${wsProto}//${location.host}/?role=dashboard${qs}`);

    ws.onopen = () => {
      connStatus.textContent = "Terhubung ke server";
    };
    ws.onclose = () => {
      connStatus.textContent = "Terputus, menghubungkan ulang...";
      setTimeout(() => connect(activeRoom), 1500);
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === "room_init") {
        activeRoom = msg.roomCode;
        roomCodeEl.textContent = activeRoom;
        const link = getPadLink(activeRoom);
        padUrlEl.textContent = link;
        renderQr(link);
        syncFighters(msg.players || []);
        resetGame();
        const nextUrl = new URL(location.href);
        nextUrl.searchParams.set("room", activeRoom);
        history.replaceState(null, "", nextUrl.toString());
      } else if (msg.type === "players") {
        syncFighters(msg.players || []);
      } else if (msg.type === "input") {
        handlePadInput(msg);
        addLog(`${msg.playerId} → ${msg.button} [${msg.state}]`, msg.color || "#e2e8f0");
      } else if (msg.type === "clear_log") {
        logEl.innerHTML = "";
      }
    };
  }

  updateHud();
  renderSlots();
  document.getElementById("restartBtn").addEventListener("click", resetGame);
  document.getElementById("newRoomBtn").addEventListener("click", () => {
    activeRoom = "";
    logEl.innerHTML = "";
    connect("");
  });
  document.getElementById("copyBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(padUrlEl.textContent);
      addLog("Tautan HP disalin.", "#38bdf8");
    } catch (_) {}
  });
  document.getElementById("clearBtn").addEventListener("click", () => {
    logEl.innerHTML = "";
  });

  connect(activeRoom);
})();
