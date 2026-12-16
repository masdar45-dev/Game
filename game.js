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
  const startGameBtn = document.getElementById("startGameBtn");
  const fullscreenBtn = document.getElementById("fullscreenBtn");
  const logEl = document.getElementById("log");
  const qrBox = document.getElementById("qrBox");
  const stageBox = document.getElementById("stageBox");

  let highScore = Number(localStorage.getItem("stickman_arena_high") || 0);
  const fighters = new Map();
  let enemies = [];
  let projectiles = [];
  let particles = [];
  let pickups = [];

  let wave = 1;
  let waveToSpawn = 0;
  let spawnTimer = 0.5;
  let matchStarted = false;
  let gameOver = false;
  let ws = null;

  // Mode render: 3D (Three.js) jika didukung, atau 2D fallback jika WebGL gagal
  let use3D = false;
  let modeDecided = false;
  let THREE = null;
  let scene = null;
  let camera = null;
  let renderer = null;
  let canvas2d = null;
  let ctx2d = null;

  function updateHud() {
    hudSummaryEl.textContent = `Wave ${wave} • High Score: ${highScore}`;
  }

  function refreshOverlay() {
    if (matchStarted && !gameOver) {
      overlayMsg.classList.add("hidden");
      startGameBtn.style.display = "none";
      return;
    }

    overlayMsg.classList.remove("hidden");

    if (gameOver) {
      overlayTitle.textContent = "STICKMAN TUMBANG!";
      overlaySub.textContent = "Klik 'Main Lagi' atau tekan mulai di HP untuk ulang dari Wave 1.";
      startGameBtn.textContent = "↻ Main Lagi";
      startGameBtn.style.display = fighters.size > 0 ? "inline-block" : "none";
      return;
    }

    if (fighters.size > 0) {
      const first = Array.from(fighters.values()).sort((a, b) => a.slot - b.slot)[0];
      overlayTitle.textContent = `${first.name} (${first.id}) Siap!`;
      overlaySub.textContent = "Tekan 'Mulai Game' di layar ini atau tombol MULAI di HP pemain pertama.";
      startGameBtn.textContent = "▶ Mulai Game";
      startGameBtn.style.display = "inline-block";
    } else {
      overlayTitle.textContent = "Menunggu Pemain Pertama";
      overlaySub.textContent = "Buka tautan / scan QR Room di HP Anda untuk masuk.";
      startGameBtn.style.display = "none";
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

  function setup2DFallback() {
    if (canvas2d) return;
    canvas2d = document.createElement("canvas");
    canvas2d.width = 860;
    canvas2d.height = 520;
    ctx2d = canvas2d.getContext("2d");
    stageBox.insertBefore(canvas2d, overlayMsg);
    use3D = false;
  }

  function ensureRenderer() {
    if (modeDecided) return;
    if (window.THREE) {
      try {
        THREE = window.THREE;
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x060b16);
        scene.fog = new THREE.FogExp2(0x060b16, 0.02);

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
        stageBox.insertBefore(renderer.domElement, overlayMsg);

        scene.add(new THREE.AmbientLight(0x94a3b8, 1.0));
        const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
        dirLight.position.set(10, 22, 12);
        scene.add(dirLight);

        const floorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(ARENA_HALF_W * 2 + 1, 0.6, ARENA_HALF_D * 2 + 1),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.2 })
        );
        floorMesh.position.y = -0.3;
        scene.add(floorMesh);

        const gridHelper = new THREE.GridHelper(ARENA_HALF_W * 2, 14, 0x38bdf8, 0x1e293b);
        gridHelper.scale.set(1, 1, ARENA_HALF_D / ARENA_HALF_W);
        gridHelper.position.y = 0.01;
        scene.add(gridHelper);

        window.addEventListener("resize", () => {
          if (!renderer || !camera) return;
          const w = stageBox.clientWidth;
          const h = Math.max(1, stageBox.clientHeight);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        });

        use3D = true;
        modeDecided = true;
        return;
      } catch (_) {
        setup2DFallback();
        modeDecided = true;
        return;
      }
    }
    setup2DFallback();
  }

  function createStickman3D(hexColor, scale = 1) {
    if (!use3D || !scene) return null;
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: hexColor, roughness: 0.35, metalness: 0.2 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 16), mat);
    head.position.y = 2.05;
    root.add(head);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.15, 10), mat);
    torso.position.y = 1.15;
    root.add(torso);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.18, 0.6, 0);
    const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.65, 8), mat);
    leftLeg.position.y = -0.32;
    leftLegPivot.add(leftLeg);
    root.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.18, 0.6, 0);
    const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.65, 8), mat);
    rightLeg.position.y = -0.32;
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

  function spawnParticles(x, z, hexColor, count = 8) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 6;
      let mesh = null;
      if (use3D && scene) {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.24, 0.24),
          new THREE.MeshBasicMaterial({ color: hexColor })
        );
        mesh.position.set(x, 1.2, z);
        scene.add(mesh);
      }
      particles.push({
        x,
        y: 1.2,
        z,
        vx: Math.cos(ang) * spd,
        vy: 2 + Math.random() * 4,
        vz: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.2,
        color: hexColor,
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

  function clearEntities() {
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

  function startMatch() {
    if (fighters.size === 0) return;
    gameOver = false;
    matchStarted = true;
    clearEntities();

    let idx = 0;
    for (const f of fighters.values()) {
      if (f.model && scene) scene.remove(f.model.root);
      const fresh = makeFighter(f, idx++);
      fresh.keys = f.keys;
      fighters.set(f.id, fresh);
    }

    startWave(1);
    renderSlots();
    refreshOverlay();
  }

  function prepareLobby() {
    gameOver = false;
    matchStarted = false;
    wave = 1;
    clearEntities();
    updateHud();
    renderSlots();
    refreshOverlay();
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
        if (use3D && !cur.model) cur.model = createStickman3D(p.color, 1.05);
        else if (cur.model && cur.model.mat) cur.model.mat.color.set(p.color);
      }
    });

    if (fighters.size === 0) {
      prepareLobby();
    } else {
      renderSlots();
      refreshOverlay();
    }
  }

  function addScore(f, pts) {
    f.score += pts;
    if (f.score > highScore) {
      highScore = f.score;
      localStorage.setItem("stickman_arena_high", String(highScore));
      updateHud();
    }
    renderSlots();
  }

  function spawnProjectile(x, z, vx, vz, dmg, hexColor, fromEnemy, ownerId = null) {
    let mesh = null;
    if (use3D && scene) {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(fromEnemy ? 0.28 : 0.22, 10, 10),
        new THREE.MeshBasicMaterial({ color: hexColor })
      );
      mesh.position.set(x, 1.35, z);
      scene.add(mesh);
    }
    projectiles.push({
      x,
      z,
      vx,
      vz,
      dmg,
      r: fromEnemy ? 0.45 : 0.35,
      color: hexColor,
      fromEnemy,
      ownerId,
      mesh
    });
  }

  function fireWeapon(f) {
    if (!matchStarted || gameOver || f.hp <= 0 || f.fireCd > 0) return;
    const wType = WEAPONS[f.weaponIndex];
    const dmgScale = 1 + (f.weaponLevel - 1) * 0.25;
    const dirX = Math.sin(f.yaw);
    const dirZ = Math.cos(f.yaw);

    if (wType === "rifle") {
      f.fireCd = Math.max(0.1, 0.22 - (f.weaponLevel - 1) * 0.02);
      const spd = 22;
      spawnProjectile(f.x + dirX * 1.2, f.z + dirZ * 1.2, dirX * spd, dirZ * spd, Math.round(14 * dmgScale), f.color, false, f.id);
    } else if (wType === "scatter") {
      f.fireCd = Math.max(0.28, 0.45 - (f.weaponLevel - 1) * 0.03);
      const spd = 20;
      for (const angOff of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const ang = f.yaw + angOff;
        spawnProjectile(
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
      spawnParticles(bx, bz, 0x38bdf8, 10);
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (Math.hypot(e.x - bx, e.z - bz) < 2.8 + e.r) {
          hitEnemy(i, Math.round(28 * dmgScale), f);
        }
      }
    }
  }

  function dashFighter(f) {
    if (!matchStarted || gameOver || f.hp <= 0 || f.dashCd > 0) return;
    f.dashCd = 0.9;
    f.dashTimer = 0.16;
    f.invuln = Math.max(f.invuln, 0.25);
    f.vx = Math.sin(f.yaw) * 24;
    f.vz = Math.cos(f.yaw) * 24;
    spawnParticles(f.x, f.z, f.color, 9);
  }

  function switchWeapon(f) {
    if (f.hp <= 0) return;
    f.weaponIndex = (f.weaponIndex + 1) % WEAPONS.length;
    spawnParticles(f.x, f.z, 0x38bdf8, 6);
    renderSlots();
  }

  function handlePadInput(msg) {
    const f = fighters.get(msg.playerId);
    if (!f) return;

    if (msg.state === "down") {
      if (msg.button === "START" && f.slot === 1) {
        startMatch();
        return;
      }
      f.keys.add(msg.button);
      if (msg.button === "A") fireWeapon(f);
      if (msg.button === "B") dashFighter(f);
      if (msg.button === "SWITCH") switchWeapon(f);
    } else if (msg.state === "up") {
      f.keys.delete(msg.button);
    }
  }

  function spawnEnemy() {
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
      color,
      mesh: model
    });
  }

  function maybeDrop(x, z, isBoss) {
    const r = Math.random();
    const kind = isBoss || r < 0.2 ? "upgrade" : r < 0.36 ? "heal" : r < 0.62 ? "gem" : null;
    if (!kind) return;
    const color = kind === "upgrade" ? 0x38bdf8 : kind === "heal" ? 0x4ade80 : 0xfacc15;
    let mesh = null;
    if (use3D && scene) {
      mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 })
      );
      mesh.position.set(x, 0.8, z);
      scene.add(mesh);
    }
    pickups.push({ x, z, kind, bobT: Math.random() * 5, color, mesh });
  }

  function hitEnemy(idx, dmg, attacker) {
    const e = enemies[idx];
    if (!e) return;
    e.hp -= dmg;
    spawnParticles(e.x, e.z, e.kind === "boss" ? 0xe879f9 : 0xef4444, 5);
    if (e.hp <= 0) {
      if (attacker) addScore(attacker, e.kind === "boss" ? 250 : e.kind === "tank" ? 45 : 20);
      spawnParticles(e.x, e.z, e.kind === "boss" ? 0xc084fc : 0xf97316, e.kind === "boss" ? 20 : 12);
      maybeDrop(e.x, e.z, e.kind === "boss");
      if (e.mesh && scene) scene.remove(e.mesh.root);
      enemies.splice(idx, 1);
    }
  }

  function hitFighter(f, dmg) {
    if (f.invuln > 0 || f.hp <= 0 || gameOver || !matchStarted) return;
    f.hp = Math.max(0, f.hp - dmg);
    f.invuln = 0.85;
    spawnParticles(f.x, f.z, 0xef4444, 10);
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

    if (!matchStarted || gameOver || fighters.size === 0) return;

    const alive = Array.from(fighters.values()).filter((f) => f.hp > 0);
    if (alive.length === 0) {
      gameOver = true;
      matchStarted = false;
      refreshOverlay();
      return;
    }

    for (const f of alive) {
      if (f.fireCd > 0) f.fireCd = Math.max(0, f.fireCd - dt);
      if (f.dashCd > 0) f.dashCd = Math.max(0, f.dashCd - dt);
      if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - dt);
      if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);

      if (f.keys.has("A")) fireWeapon(f);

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
        spawnEnemy();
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
            spawnProjectile(e.x, e.z + 1.2, Math.sin(ang) * 10, Math.cos(ang) * 10, 14, 0xe879f9, true);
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
            spawnProjectile(e.x, e.z, (dx / dist) * 11, (dz / dist) * 11, 11, 0xfb923c, true);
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
          hitFighter(f, e.kind === "boss" ? 20 : 12);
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
            hitFighter(f, pr.dmg);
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
            hitEnemy(i, pr.dmg, owner);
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
          spawnParticles(pk.x, pk.z, 0x38bdf8, 8);
          if (pk.mesh && scene) scene.remove(pk.mesh);
          return false;
        }
      }
      return true;
    });
  }

  function render2D() {
    if (!ctx2d) return;
    ctx2d.fillStyle = "#060b16";
    ctx2d.fillRect(0, 0, canvas2d.width, canvas2d.height);

    const toPxX = (wx) => canvas2d.width / 2 + (wx / ARENA_HALF_W) * 380;
    const toPxY = (wz) => canvas2d.height / 2 + (wz / ARENA_HALF_D) * 210;

    ctx2d.strokeStyle = "#1e293b";
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(toPxX(-ARENA_HALF_W), toPxY(-ARENA_HALF_D), 760, 420);

    for (const pk of pickups) {
      ctx2d.fillStyle = "#38bdf8";
      ctx2d.beginPath();
      ctx2d.arc(toPxX(pk.x), toPxY(pk.z), 8, 0, Math.PI * 2);
      ctx2d.fill();
    }

    for (const e of enemies) {
      const hex = "#" + e.color.toString(16).padStart(6, "0");
      ctx2d.strokeStyle = hex;
      ctx2d.lineWidth = 3;
      const px = toPxX(e.x);
      const py = toPxY(e.z);
      ctx2d.beginPath();
      ctx2d.arc(px, py - 18, 7, 0, Math.PI * 2);
      ctx2d.moveTo(px, py - 11);
      ctx2d.lineTo(px, py + 6);
      ctx2d.moveTo(px, py + 6);
      ctx2d.lineTo(px - 8, py + 18);
      ctx2d.moveTo(px, py + 6);
      ctx2d.lineTo(px + 8, py + 18);
      ctx2d.stroke();
    }

    for (const f of fighters.values()) {
      if (f.hp <= 0) continue;
      ctx2d.strokeStyle = f.color;
      ctx2d.lineWidth = 3.2;
      const px = toPxX(f.x);
      const py = toPxY(f.z);
      ctx2d.beginPath();
      ctx2d.arc(px, py - 18, 7.5, 0, Math.PI * 2);
      ctx2d.moveTo(px, py - 10.5);
      ctx2d.lineTo(px, py + 6);
      ctx2d.moveTo(px, py + 6);
      ctx2d.lineTo(px - 8, py + 18);
      ctx2d.moveTo(px, py + 6);
      ctx2d.lineTo(px + 8, py + 18);
      ctx2d.stroke();
    }

    for (const pr of projectiles) {
      ctx2d.fillStyle = "#" + pr.color.toString(16).padStart(6, "0");
      ctx2d.beginPath();
      ctx2d.arc(toPxX(pr.x), toPxY(pr.z), 4.5, 0, Math.PI * 2);
      ctx2d.fill();
    }
  }

  let last = performance.now();
  function animate(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ensureRenderer();
    update(dt);

    if (use3D && renderer && scene && camera) {
      renderer.render(scene, camera);
    } else {
      render2D();
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      stageBox.classList.remove("pseudo-fullscreen");
      return;
    }
    if (stageBox.requestFullscreen) {
      stageBox.requestFullscreen().catch(() => {
        stageBox.classList.toggle("pseudo-fullscreen");
      });
    } else {
      stageBox.classList.toggle("pseudo-fullscreen");
    }
  }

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
        prepareLobby();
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
  refreshOverlay();
  fullscreenBtn.addEventListener("click", toggleFullscreen);
  startGameBtn.addEventListener("click", startMatch);
  document.getElementById("restartBtn").addEventListener("click", startMatch);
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
