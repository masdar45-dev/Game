(() => {
  const W = 860;
  const H = 520;
  const ARENA_TOP = 56;
  const ARENA_BOTTOM = H - 24;
  const ARENA_LEFT = 24;
  const ARENA_RIGHT = W - 24;

  const WEAPONS = ["rifle", "blade", "scatter"];
  const WEAPON_LABELS = {
    rifle: "Plasma Rifle",
    blade: "Arc Blade",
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
  const logEl = document.getElementById("log");
  const qrBox = document.getElementById("qrBox");
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  let highScore = Number(localStorage.getItem("stickman_arcade_high") || 0);

  // entities: playerId -> stickman state
  const fighters = new Map();
  let enemies = [];     // { id, kind ("runner"|"shooter"|"tank"|"boss"), x, y, vx, vy, r, hp, maxHp, facing, animT, shootCd, hitFlash }
  let projectiles = []; // { x, y, vx, vy, dmg, r, color, fromEnemy }
  let slashes = [];     // { x, y, facing, radius, life, maxLife, color }
  let particles = [];   // { x, y, vx, vy, r, life, maxLife, color }
  let pickups = [];     // { x, y, kind ("upgrade"|"heal"|"gem"), bobT }

  let wave = 1;
  let waveRemainingToSpawn = 0;
  let spawnTimer = 0.5;
  let shakeTime = 0;
  let shakeMag = 0;
  let gameOver = false;
  let ws = null;

  function updateHudSummary() {
    hudSummaryEl.textContent = `Wave ${wave} • High Score: ${highScore}`;
  }

  function addShake(mag = 6, dur = 0.16) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, dur);
  }

  function spawnParticles(x, y, color, count = 10, speed = 180) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2 + Math.random() * 3,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        color
      });
    }
  }

  function makeFighter(p, idx = 0) {
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      x: W * (0.3 + (idx % 4) * 0.12),
      y: H * 0.65,
      vx: 0,
      vy: 0,
      facing: 1,
      animT: 0,
      hp: 100,
      maxHp: 100,
      score: 0,
      combo: 0,
      comboTimer: 0,
      weaponIndex: 0,
      weaponLevel: 1,
      fireCd: 0,
      dashCd: 0,
      dashTimer: 0,
      invuln: 0,
      hitFlash: 0,
      keys: new Set()
    };
  }

  function startWave(nextWaveNum) {
    wave = nextWaveNum;
    const isBossWave = wave % 3 === 0;
    waveRemainingToSpawn = isBossWave ? 5 + wave * 2 : 6 + wave * 3;
    spawnTimer = 0.4;

    if (isBossWave) {
      enemies.push({
        kind: "boss",
        x: W / 2,
        y: ARENA_TOP + 90,
        vx: 95 + wave * 5,
        vy: 0,
        r: 34,
        hp: 220 + wave * 55,
        maxHp: 220 + wave * 55,
        facing: 1,
        animT: 0,
        shootCd: 1.1,
        hitFlash: 0
      });
    }
    updateHudSummary();
  }

  function spawnOneEnemy() {
    const roll = Math.random();
    let kind = "runner";
    if (wave >= 2 && roll > 0.76) kind = "tank";
    else if (roll > 0.48) kind = "shooter";

    const edge = Math.floor(Math.random() * 4);
    let x = ARENA_LEFT + 30;
    let y = ARENA_TOP + 30;
    if (edge === 0) {
      x = ARENA_LEFT + Math.random() * (ARENA_RIGHT - ARENA_LEFT);
      y = ARENA_TOP + 10;
    } else if (edge === 1) {
      x = ARENA_RIGHT - 10;
      y = ARENA_TOP + Math.random() * (ARENA_BOTTOM - ARENA_TOP);
    } else if (edge === 2) {
      x = ARENA_LEFT + Math.random() * (ARENA_RIGHT - ARENA_LEFT);
      y = ARENA_BOTTOM - 10;
    } else {
      x = ARENA_LEFT + 10;
      y = ARENA_TOP + Math.random() * (ARENA_BOTTOM - ARENA_TOP);
    }

    if (kind === "runner") {
      enemies.push({
        kind,
        x,
        y,
        vx: 0,
        vy: 0,
        r: 16,
        hp: 24 + wave * 5,
        maxHp: 24 + wave * 5,
        facing: 1,
        animT: Math.random() * 6,
        shootCd: 99,
        hitFlash: 0
      });
    } else if (kind === "shooter") {
      enemies.push({
        kind,
        x,
        y,
        vx: 0,
        vy: 0,
        r: 17,
        hp: 30 + wave * 6,
        maxHp: 30 + wave * 6,
        facing: 1,
        animT: Math.random() * 6,
        shootCd: 1.3 + Math.random() * 0.8,
        hitFlash: 0
      });
    } else {
      enemies.push({
        kind: "tank",
        x,
        y,
        vx: 0,
        vy: 0,
        r: 23,
        hp: 68 + wave * 14,
        maxHp: 68 + wave * 14,
        facing: 1,
        animT: Math.random() * 6,
        shootCd: 99,
        hitFlash: 0
      });
    }
  }

  function resetGame() {
    gameOver = false;
    enemies = [];
    projectiles = [];
    slashes = [];
    particles = [];
    pickups = [];
    shakeTime = 0;
    shakeMag = 0;

    let idx = 0;
    for (const f of fighters.values()) {
      const fresh = makeFighter(f, idx++);
      fresh.keys = f.keys;
      fighters.set(f.id, fresh);
    }

    if (fighters.size > 0) {
      startWave(1);
    } else {
      wave = 1;
      updateHudSummary();
    }
    renderSlots();
  }

  function syncFighters(list = []) {
    const ids = new Set(list.map((p) => p.id));
    for (const id of Array.from(fighters.keys())) {
      if (!ids.has(id)) fighters.delete(id);
    }
    list.forEach((p, idx) => {
      if (!fighters.has(p.id)) {
        fighters.set(p.id, makeFighter(p, idx));
      } else {
        const cur = fighters.get(p.id);
        cur.name = p.name;
        cur.color = p.color;
        cur.slot = p.slot;
      }
    });

    if (fighters.size > 0 && enemies.length === 0 && waveRemainingToSpawn === 0 && !gameOver) {
      startWave(1);
    }
    renderSlots();
  }

  function renderSlots() {
    const list = Array.from(fighters.values()).sort((a, b) => a.slot - b.slot);
    playerCountEl.textContent = list.length;
    const bySlot = new Map(list.map((f) => [f.slot, f]));
    let html = "";
    for (let s = 1; s <= 4; s++) {
      const f = bySlot.get(s);
      if (f) {
        const wName = WEAPON_LABELS[WEAPONS[f.weaponIndex]];
        html += `
          <div class="slot active" style="border-color: ${f.color};">
            <div style="font-weight: 700; color: ${f.color}; font-size: 13px;">${f.id} • ${f.name}</div>
            <div class="score-num">${f.score} <span class="muted">pts</span></div>
            <div class="muted">HP ${Math.max(0, Math.round(f.hp))}/${f.maxHp} • ${wName} Lv.${f.weaponLevel}</div>
          </div>
        `;
      } else {
        html += `
          <div class="slot">
            <div class="muted">Slot ${s}</div>
            <div class="muted">Kosong</div>
          </div>
        `;
      }
    }
    slotsEl.innerHTML = html;
  }

  function addPoints(fighter, basePts) {
    fighter.combo += 1;
    fighter.comboTimer = 2.6;
    const mult = 1 + Math.min(3, Math.floor((fighter.combo - 1) / 4) * 0.25);
    fighter.score += Math.round(basePts * mult);
    if (fighter.score > highScore) {
      highScore = fighter.score;
      localStorage.setItem("stickman_arcade_high", String(highScore));
      updateHudSummary();
    }
    renderSlots();
  }

  function performPrimaryAttack(f) {
    if (gameOver || f.hp <= 0 || f.fireCd > 0) return;
    const wType = WEAPONS[f.weaponIndex];
    const lvlBonus = (f.weaponLevel - 1) * 0.22;

    if (wType === "rifle") {
      f.fireCd = Math.max(0.09, 0.21 - (f.weaponLevel - 1) * 0.02);
      const speed = 580;
      const dmg = Math.round(14 * (1 + lvlBonus));
      projectiles.push({
        x: f.x + f.facing * 18,
        y: f.y - 6,
        vx: f.facing * speed,
        vy: 0,
        dmg,
        r: 5,
        color: f.color,
        fromEnemy: false,
        ownerId: f.id
      });
    } else if (wType === "blade") {
      f.fireCd = Math.max(0.2, 0.36 - (f.weaponLevel - 1) * 0.03);
      const radius = 64 + (f.weaponLevel - 1) * 10;
      const dmg = Math.round(28 * (1 + lvlBonus));
      slashes.push({
        x: f.x + f.facing * 24,
        y: f.y - 4,
        facing: f.facing,
        radius,
        life: 0.16,
        maxLife: 0.16,
        color: "#7dd3fc"
      });

      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        const dx = e.x - f.x;
        const dy = e.y - f.y;
        const dist = Math.hypot(dx, dy);
        const inFront = f.facing > 0 ? dx >= -16 : dx <= 16;
        if (dist <= radius + e.r && inFront) {
          const kLen = dist || 1;
          e.vx += (dx / kLen) * 320;
          e.vy += (dy / kLen) * 320;
          damageEnemy(i, dmg, f);
        }
      }

      // Tebasan bisa menangkis peluru musuh di dekatnya
      projectiles = projectiles.filter((pr) => {
        if (!pr.fromEnemy) return true;
        return Math.hypot(pr.x - (f.x + f.facing * 24), pr.y - f.y) > radius * 0.85;
      });
    } else if (wType === "scatter") {
      f.fireCd = Math.max(0.28, 0.46 - (f.weaponLevel - 1) * 0.03);
      const pellets = 5 + Math.min(2, Math.floor(f.weaponLevel / 2));
      const spread = 0.42;
      const dmg = Math.round(11 * (1 + lvlBonus));
      for (let i = 0; i < pellets; i++) {
        const t = pellets === 1 ? 0 : i / (pellets - 1) - 0.5;
        const ang = t * spread;
        const spd = 520;
        const vx = Math.cos(ang) * spd * f.facing;
        const vy = Math.sin(ang) * spd;
        projectiles.push({
          x: f.x + f.facing * 16,
          y: f.y - 6,
          vx,
          vy,
          dmg,
          r: 4.5,
          color: "#facc15",
          fromEnemy: false,
          ownerId: f.id
        });
      }
    }
  }

  function performDashOrSwitch(f) {
    if (gameOver || f.hp <= 0) return;
    if (f.dashCd <= 0) {
      f.dashCd = 0.85;
      f.dashTimer = 0.16;
      f.invuln = Math.max(f.invuln, 0.26);
      let dx = 0, dy = 0;
      if (f.keys.has("LEFT")) dx -= 1;
      if (f.keys.has("RIGHT")) dx += 1;
      if (f.keys.has("UP")) dy -= 1;
      if (f.keys.has("DOWN")) dy += 1;
      if (dx === 0 && dy === 0) dx = f.facing;
      const len = Math.hypot(dx, dy) || 1;
      f.vx = (dx / len) * 620;
      f.vy = (dy / len) * 620;
      spawnParticles(f.x, f.y, f.color, 8, 130);
    }
  }

  function cycleWeapon(f) {
    if (gameOver || f.hp <= 0) return;
    f.weaponIndex = (f.weaponIndex + 1) % WEAPONS.length;
    spawnParticles(f.x, f.y - 16, "#38bdf8", 7, 110);
    renderSlots();
  }

  function handlePadInput(msg) {
    const f = fighters.get(msg.playerId);
    if (!f) return;
    if (msg.state === "down") {
      f.keys.add(msg.button);
      if (msg.button === "LEFT") f.facing = -1;
      if (msg.button === "RIGHT") f.facing = 1;
      if (msg.button === "A") performPrimaryAttack(f);
      if (msg.button === "B") {
        // B melakukan Dash, dan jika ditekan berdekatan atau di-tap cepat juga bisa ganti senjata via double-tap
        const now = performance.now();
        if (f._lastB && now - f._lastB < 260) {
          cycleWeapon(f);
        }
        f._lastB = now;
        performDashOrSwitch(f);
      }
    } else if (msg.state === "up") {
      f.keys.delete(msg.button);
    }
  }

  function maybeDropPickup(enemy) {
    const r = Math.random();
    if (enemy.kind === "boss") {
      pickups.push({ x: enemy.x - 18, y: enemy.y, kind: "upgrade", bobT: 0 });
      pickups.push({ x: enemy.x + 18, y: enemy.y, kind: "heal", bobT: 1 });
      pickups.push({ x: enemy.x, y: enemy.y + 16, kind: "gem", bobT: 2 });
      return;
    }
    if (r < 0.16) {
      pickups.push({ x: enemy.x, y: enemy.y, kind: "upgrade", bobT: Math.random() * 5 });
    } else if (r < 0.3) {
      pickups.push({ x: enemy.x, y: enemy.y, kind: "heal", bobT: Math.random() * 5 });
    } else if (r < 0.55) {
      pickups.push({ x: enemy.x, y: enemy.y, kind: "gem", bobT: Math.random() * 5 });
    }
  }

  function damageEnemy(index, dmg, attacker) {
    const e = enemies[index];
    if (!e) return;
    e.hp -= dmg;
    e.hitFlash = 0.08;
    spawnParticles(e.x, e.y, e.kind === "boss" ? "#e879f9" : "#f87171", 5, 140);

    if (e.hp <= 0) {
      const pts = e.kind === "boss" ? 250 : e.kind === "tank" ? 45 : 20;
      if (attacker) addPoints(attacker, pts);
      spawnParticles(e.x, e.y, e.kind === "boss" ? "#c084fc" : "#ef4444", e.kind === "boss" ? 28 : 14, 240);
      addShake(e.kind === "boss" ? 10 : 4, e.kind === "boss" ? 0.28 : 0.1);
      maybeDropPickup(e);
      enemies.splice(index, 1);
    }
  }

  function damageFighter(f, dmg) {
    if (f.invuln > 0 || f.hp <= 0 || gameOver) return;
    f.hp = Math.max(0, f.hp - dmg);
    f.invuln = 0.85;
    f.hitFlash = 0.14;
    f.combo = 0;
    spawnParticles(f.x, f.y, "#ef4444", 12, 180);
    addShake(7, 0.18);
    renderSlots();
  }

  function update(dt) {
    // Partikel & slash selalu jalan agar efek terasa halus
    particles = particles.filter((pt) => {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.08, dt);
      pt.vy *= Math.pow(0.08, dt);
      pt.life -= dt;
      return pt.life > 0;
    });

    slashes = slashes.filter((sl) => {
      sl.life -= dt;
      return sl.life > 0;
    });

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      if (shakeTime === 0) shakeMag = 0;
    }

    if (fighters.size === 0 || gameOver) return;

    const alive = Array.from(fighters.values()).filter((f) => f.hp > 0);
    if (alive.length === 0) {
      gameOver = true;
      return;
    }

    // Update pemain stickman
    for (const f of alive) {
      if (f.fireCd > 0) f.fireCd = Math.max(0, f.fireCd - dt);
      if (f.dashCd > 0) f.dashCd = Math.max(0, f.dashCd - dt);
      if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - dt);
      if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
      if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
      if (f.comboTimer > 0) {
        f.comboTimer -= dt;
        if (f.comboTimer <= 0) f.combo = 0;
      }

      if (f.keys.has("A")) {
        performPrimaryAttack(f);
      }

      if (f.dashTimer <= 0) {
        let mx = 0, my = 0;
        if (f.keys.has("LEFT")) mx -= 1;
        if (f.keys.has("RIGHT")) mx += 1;
        if (f.keys.has("UP")) my -= 1;
        if (f.keys.has("DOWN")) my += 1;

        const moveSpeed = 275;
        if (mx !== 0 || my !== 0) {
          const len = Math.hypot(mx, my);
          f.vx = (mx / len) * moveSpeed;
          f.vy = (my / len) * moveSpeed;
          f.animT += dt * 13;
          if (mx < 0) f.facing = -1;
          else if (mx > 0) f.facing = 1;
        } else {
          f.vx *= Math.pow(0.001, dt);
          f.vy *= Math.pow(0.001, dt);
          f.animT = 0;
        }
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.x = Math.max(ARENA_LEFT + 18, Math.min(ARENA_RIGHT - 18, f.x));
      f.y = Math.max(ARENA_TOP + 28, Math.min(ARENA_BOTTOM - 8, f.y));
    }

    // Spawn gelombang musuh
    if (waveRemainingToSpawn > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0 && enemies.length < 14) {
        spawnOneEnemy();
        waveRemainingToSpawn -= 1;
        spawnTimer = Math.max(0.35, 0.95 - wave * 0.05);
      }
    } else if (enemies.length === 0) {
      startWave(wave + 1);
    }

    // Update musuh & boss
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.animT += dt * 9;

      // Cari pemain terdekat
      let target = alive[0];
      let bestDist = Infinity;
      for (const f of alive) {
        const d = Math.hypot(f.x - e.x, f.y - e.y);
        if (d < bestDist) {
          bestDist = d;
          target = f;
        }
      }

      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      e.facing = dx >= 0 ? 1 : -1;

      if (e.kind === "runner") {
        const spd = 135 + Math.min(90, wave * 7);
        e.vx += ((dx / dist) * spd - e.vx) * Math.min(1, dt * 6);
        e.vy += ((dy / dist) * spd - e.vy) * Math.min(1, dt * 6);
      } else if (e.kind === "tank") {
        const spd = 82 + Math.min(50, wave * 4);
        e.vx += ((dx / dist) * spd - e.vx) * Math.min(1, dt * 5);
        e.vy += ((dy / dist) * spd - e.vy) * Math.min(1, dt * 5);
      } else if (e.kind === "shooter") {
        const desired = 240;
        const dir = dist > desired ? 1 : dist < desired - 50 ? -0.6 : 0.15;
        const spd = 105;
        e.vx += ((dx / dist) * spd * dir - e.vx) * Math.min(1, dt * 5);
        e.vy += ((dy / dist) * spd * dir - e.vy) * Math.min(1, dt * 5);

        e.shootCd -= dt;
        if (e.shootCd <= 0) {
          e.shootCd = Math.max(1.0, 2.1 - wave * 0.08);
          projectiles.push({
            x: e.x + e.facing * 14,
            y: e.y - 4,
            vx: (dx / dist) * 290,
            vy: (dy / dist) * 290,
            dmg: 12,
            r: 5.5,
            color: "#fb923c",
            fromEnemy: true
          });
        }
      } else if (e.kind === "boss") {
        e.x += e.vx * dt;
        if (e.x < ARENA_LEFT + 60 || e.x > ARENA_RIGHT - 60) e.vx *= -1;
        const idealY = ARENA_TOP + 115;
        e.y += (idealY - e.y) * Math.min(1, dt * 2);

        e.shootCd -= dt;
        if (e.shootCd <= 0) {
          e.shootCd = Math.max(0.85, 1.55 - wave * 0.05);
          const baseAng = Math.atan2(dy, dx);
          for (const offset of [-0.35, 0, 0.35]) {
            const ang = baseAng + offset;
            projectiles.push({
              x: e.x,
              y: e.y + 10,
              vx: Math.cos(ang) * 275,
              vy: Math.sin(ang) * 275,
              dmg: 15,
              r: 6.5,
              color: "#e879f9",
              fromEnemy: true
            });
          }
        }
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.x = Math.max(ARENA_LEFT + e.r, Math.min(ARENA_RIGHT - e.r, e.x));
      e.y = Math.max(ARENA_TOP + e.r + 12, Math.min(ARENA_BOTTOM - 6, e.y));

      // Kontak badan musuh ke pemain
      for (const f of alive) {
        if (Math.hypot(f.x - e.x, f.y - e.y) < e.r + 14) {
          damageFighter(f, e.kind === "boss" ? 22 : e.kind === "tank" ? 16 : 11);
        }
      }
    }

    // Update proyektil
    const nextProj = [];
    for (const pr of projectiles) {
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.x < ARENA_LEFT - 20 || pr.x > ARENA_RIGHT + 20 || pr.y < ARENA_TOP - 20 || pr.y > ARENA_BOTTOM + 20) {
        continue;
      }

      if (pr.fromEnemy) {
        let hitF = false;
        for (const f of alive) {
          if (Math.hypot(f.x - pr.x, f.y - 8 - pr.y) < pr.r + 13) {
            damageFighter(f, pr.dmg);
            hitF = true;
            break;
          }
        }
        if (!hitF) nextProj.push(pr);
      } else {
        let hitE = false;
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.r + pr.r) {
            const owner = fighters.get(pr.ownerId) || alive[0];
            damageEnemy(i, pr.dmg, owner);
            hitE = true;
            break;
          }
        }
        if (!hitE) nextProj.push(pr);
      }
    }
    projectiles = nextProj;

    // Update pickups
    pickups = pickups.filter((pk) => {
      pk.bobT += dt * 4;
      for (const f of alive) {
        if (Math.hypot(f.x - pk.x, f.y - pk.y) < 26) {
          if (pk.kind === "upgrade") {
            f.weaponLevel = Math.min(6, f.weaponLevel + 1);
            if (f.weaponLevel % 2 === 0) {
              f.weaponIndex = (f.weaponIndex + 1) % WEAPONS.length;
            }
            addPoints(f, 35);
            spawnParticles(pk.x, pk.y, "#38bdf8", 12, 150);
          } else if (pk.kind === "heal") {
            f.hp = Math.min(f.maxHp, f.hp + 30);
            addPoints(f, 15);
            spawnParticles(pk.x, pk.y, "#4ade80", 12, 150);
          } else {
            addPoints(f, 50);
            spawnParticles(pk.x, pk.y, "#facc15", 10, 140);
          }
          renderSlots();
          return false;
        }
      }
      return true;
    });
  }

  function drawArena() {
    ctx.fillStyle = "#080d18";
    ctx.fillRect(0, 0, W, H);

    // Lantai arena arcade
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    for (let x = ARENA_LEFT + 44; x < ARENA_RIGHT; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, ARENA_TOP);
      ctx.lineTo(x, ARENA_BOTTOM);
      ctx.stroke();
    }
    for (let y = ARENA_TOP + 44; y < ARENA_BOTTOM; y += 44) {
      ctx.beginPath();
      ctx.moveTo(ARENA_LEFT, y);
      ctx.lineTo(ARENA_RIGHT, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.strokeRect(ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP);

    // Bar atas: Wave & Boss HP
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    const statusText =
      waveRemainingToSpawn > 0 || enemies.length > 0
        ? `WAVE ${wave} • Sisa Musuh: ${waveRemainingToSpawn + enemies.length}`
        : `WAVE ${wave} SELESAI`;
    ctx.fillText(statusText, ARENA_LEFT + 6, 34);

    const boss = enemies.find((e) => e.kind === "boss");
    if (boss) {
      const bw = 280;
      const bx = W / 2 - bw / 2;
      const by = 22;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx, by, bw, 14);
      ctx.fillStyle = "#c084fc";
      ctx.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.maxHp), 14);
      ctx.strokeStyle = "#f3e8ff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, bw, 14);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`BOSS HP: ${Math.max(0, Math.ceil(boss.hp))}/${boss.maxHp}`, W / 2, by + 11);
    }
  }

  function drawStickman(x, y, color, facing, animT, scale = 1, weaponType = "rifle", hitFlash = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Bayangan lantai
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 14 * scale, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    const strokeCol = hitFlash ? "#ffffff" : color;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const stride = Math.sin(animT) * 8;
    const headY = -28;
    const shoulderY = -18;
    const hipY = -7;

    // Kaki
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(-stride, 2);
    ctx.moveTo(0, hipY);
    ctx.lineTo(stride, 2);
    ctx.stroke();

    // Badan
    ctx.beginPath();
    ctx.moveTo(0, shoulderY);
    ctx.lineTo(0, hipY);
    ctx.stroke();

    // Kepala
    ctx.beginPath();
    ctx.arc(0, headY, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = "#0b1120";
    ctx.fill();
    ctx.stroke();

    // Mata arah hadap
    ctx.fillStyle = strokeCol;
    ctx.beginPath();
    ctx.arc(facing * 3, headY - 1, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Tangan & Senjata
    const handX = facing * 11;
    const handY = shoulderY + 2;
    ctx.beginPath();
    ctx.moveTo(0, shoulderY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    if (weaponType === "blade") {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + facing * 17, handY - 8);
      ctx.stroke();
    } else if (weaponType === "scatter") {
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + facing * 13, handY);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + facing * 14, handY);
      ctx.stroke();
    }

    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * 2;
      const sy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(sx, sy);
    }

    drawArena();

    // Pickups
    for (const pk of pickups) {
      const py = pk.y + Math.sin(pk.bobT) * 3;
      let col = "#facc15";
      let lbl = "★";
      if (pk.kind === "upgrade") {
        col = "#38bdf8";
        lbl = "▲";
      } else if (pk.kind === "heal") {
        col = "#4ade80";
        lbl = "+";
      }
      ctx.beginPath();
      ctx.arc(pk.x, py, 11, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#090d16";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lbl, pk.x, py + 0.5);
    }

    // Musuh stickman
    ctx.textBaseline = "alphabetic";
    for (const e of enemies) {
      const scale = e.kind === "boss" ? 1.55 : e.kind === "tank" ? 1.22 : 0.96;
      const col = e.kind === "boss" ? "#c084fc" : e.kind === "tank" ? "#a855f7" : e.kind === "shooter" ? "#fb923c" : "#ef4444";
      const wpn = e.kind === "shooter" || e.kind === "boss" ? "rifle" : "blade";
      drawStickman(e.x, e.y + e.r * 0.5, col, e.facing, e.animT, scale, wpn, e.hitFlash > 0);

      if (e.kind !== "boss") {
        const bw = 26;
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(e.x - bw / 2, e.y - scale * 40, bw, 4);
        ctx.fillStyle = col;
        ctx.fillRect(e.x - bw / 2, e.y - scale * 40, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }

    // Pemain stickman
    for (const f of fighters.values()) {
      if (f.hp <= 0) continue;
      if (f.invuln > 0 && Math.floor(f.invuln * 20) % 2 === 0) continue;
      drawStickman(f.x, f.y + 10, f.color, f.facing, f.animT, 1.05, WEAPONS[f.weaponIndex], f.hitFlash > 0);

      // HP bar kecil di atas kepala
      const bw = 34;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(f.x - bw / 2, f.y - 44, bw, 5);
      ctx.fillStyle = f.hp > 35 ? "#4ade80" : "#f87171";
      ctx.fillRect(f.x - bw / 2, f.y - 44, bw * Math.max(0, f.hp / f.maxHp), 5);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      const comboStr = f.combo > 1 ? ` x${f.combo}` : "";
      ctx.fillText(`${f.id} • ${f.score}${comboStr}`, f.x, f.y - 49);
    }

    // Tebasan pedang (Arc Blade)
    for (const sl of slashes) {
      const alpha = Math.max(0, sl.life / sl.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 7;
      ctx.beginPath();
      const startAng = sl.facing > 0 ? -0.9 : Math.PI - 0.9;
      const endAng = sl.facing > 0 ? 0.9 : Math.PI + 0.9;
      ctx.arc(sl.x - sl.facing * 12, sl.y, sl.radius * 0.75, startAng, endAng);
      ctx.stroke();
      ctx.restore();
    }

    // Proyektil
    for (const pr of projectiles) {
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fillStyle = pr.color;
      ctx.fill();
    }

    // Partikel
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (fighters.size === 0) {
      ctx.fillStyle = "rgba(8, 13, 24, 0.72)";
      ctx.fillRect(ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "bold 18px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Hubungkan HP lewat tautan / QR Room untuk mulai Stickman Arcade!", W / 2, H / 2);
    } else if (gameOver) {
      ctx.fillStyle = "rgba(8, 13, 24, 0.82)";
      ctx.fillRect(ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP);
      ctx.fillStyle = "#f87171";
      ctx.font = "bold 34px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("STICKMAN TUMBANG!", W / 2, H / 2 - 14);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "15px system-ui, sans-serif";
      ctx.fillText("Klik 'Main Lagi' di atas untuk memulai Wave 1.", W / 2, H / 2 + 22);
    }
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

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

  updateHudSummary();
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
