/* Canvas HUD and soliton radar rendering for NikitaGame. */
import {
  CELL_SIZE, DECOY_LIFE, GLIDE, GRID_SIZE, GUN_SPEED, HOVER_SPEED_MAX, LOG_EVERY_STEPS, LOG_LINES, PROBE_RANGE, SENTRY_VISION, SPEED_MODES, XMAP_COLORS
} from './constants.js';
import { _v1, _v2, gridToWorldX, gridToWorldZ } from './math.js';

// preallocated line-dash patterns: setLineDash with an array literal allocates on every call, every frame
const DASH_LEAD = [3, 4], DASH_NONE = [], DASH_6 = [6, 6], DASH_4 = [4, 4], DASH_43 = [4, 3], DASH_24 = [2, 4], DASH_3 = [3, 3];

// power-up map marks: colour and letter by pickup type (colours match the pickups themselves; DOCK is the hidden fuel recharge dock)
const PICKUP_MARK = { AMMO: ['#ffdd55', 'A'], ROCKETS: ['#ffaa00', 'R'], BOOST: ['#00e5ff', 'B'], REPAIR: ['#44ff88', '+'], STEALTH: ['#aa66ff', 'S'], OVERCHARGE: ['#ff3344', 'O'], DOCK: ['#7fe8ff', 'D'] };
const PICKUP_MARK_OTHER = ['#ffffff', '?'];

const RADAR_HALF = GRID_SIZE * 0.5;   // radar / map world -> cell: (world / CELL_SIZE + RADAR_HALF) * scale
const HEADING_DIRS = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

export const hudMethods = {

  // Colour of a collision-probe distance read-out (red close, amber near, green clear).
  probeColor(d) { return d < 2.5 ? '#ff3344' : (d < 5.5 ? '#ffaa00' : '#00ff88'); },

  // One collision marker (bar + distance) at the ring: ux / uy is the direction it sits in.
  drawProbeMark(ctx, cx, cy, gap, d, ux, uy) {
    if (d >= PROBE_RANGE - 0.05) return;
    const c = this.probeColor(d), x0 = cx + ux * gap, y0 = cy + uy * gap;
    ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0 - uy * 7, y0 + ux * 7); ctx.lineTo(x0 + uy * 7, y0 - ux * 7);   // bar across the ring
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + ux * 7, y0 + uy * 7);
    ctx.stroke();
    ctx.font = 'bold 11px Consolas, monospace';
    ctx.textAlign = ux < 0 ? 'right' : 'left';
    ctx.fillText(d.toFixed(1) + 'm', ux !== 0 ? x0 + ux * 11 : x0 + 10, ux !== 0 ? y0 + 4 : y0 + uy * 4 + 4);
  },

  drawBrackets(ctx, sx, sy, halfW, halfH, arm, color, lineW) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(sx - halfW + arm, sy - halfH);
    ctx.lineTo(sx - halfW, sy - halfH);
    ctx.lineTo(sx - halfW, sy + halfH);
    ctx.lineTo(sx - halfW + arm, sy + halfH);
    ctx.moveTo(sx + halfW - arm, sy - halfH);
    ctx.lineTo(sx + halfW, sy - halfH);
    ctx.lineTo(sx + halfW, sy + halfH);
    ctx.lineTo(sx + halfW - arm, sy + halfH);
    ctx.stroke();
  },

  // [ ] bracket on a unit thermal currently sees (w / h: the HUD canvas size, m: the missile).
  renderLOSBracket(ctx, w, h, m, ref, label, aimY) {
    if (!ref.active) return;
    if (this.lockedEnemy && this.lockedEnemy.ref === ref) return;
    if (!this.los3(m.pos.x, m.pos.y, m.pos.z, ref.pos.x, ref.pos.y, ref.pos.z)) return;
    _v2.set(ref.pos.x, ref.pos.y + aimY, ref.pos.z);
    const dist = Math.round(_v2.distanceTo(m.pos));
    if (dist > 95) return;
    _v1.copy(_v2).project(this.camera);
    if (_v1.z > 1) return;
    const sx = (_v1.x * 0.5 + 0.5) * w;
    const sy = (-_v1.y * 0.5 + 0.5) * h;
    if (sx < 10 || sx > w - 10 || sy < 10 || sy > h - 10) return;
    ctx.save();
    this.drawBrackets(ctx, sx, sy, 14, 16, 5, 'rgba(255, 95, 110, 0.78)', 1.5);
    ctx.fillStyle = 'rgba(255, 140, 150, 0.85)';
    ctx.font = '9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${label} ${dist}m`, sx, sy + 26);
    ctx.restore();
  },

  /* ------------------------------------------------------------------------
     VECTOR HUD CANVAS (ARTIFICIAL HORIZON, COMPASS, 15° SEEKER, TARGET LOCKS)
     ------------------------------------------------------------------------ */
  renderHUDCanvas() {
    const ctx = this.hudCtx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    if (this.state !== 'PLAYING' && this.state !== 'KILLCAM' && this.state !== 'READY') return;

    const m = this.missile;
    const cx = w * 0.5;
    const cy = h * 0.5;

    const headingDeg = (((-m.yaw * 180 / Math.PI) % 360) + 360) % 360;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.72)';
    ctx.fillStyle = '#00ff88';
    ctx.font = '11px Consolas, monospace';
    ctx.textAlign = 'center';
    const tapeW = 240;
    ctx.beginPath();
    ctx.moveTo(cx - tapeW * 0.5, 30);
    ctx.lineTo(cx + tapeW * 0.5, 30);
    ctx.stroke();

    for (let deg = Math.floor(headingDeg - 45); deg <= headingDeg + 45; deg += 5) {
      const norm = ((deg % 360) + 360) % 360;
      if (norm % 15 !== 0) continue;
      const px = cx + (deg - headingDeg) * (tapeW / 90);
      if (px < cx - tapeW * 0.5 || px > cx + tapeW * 0.5) continue;
      const isMajor = norm % 45 === 0;
      ctx.beginPath();
      ctx.moveTo(px, 30);
      ctx.lineTo(px, isMajor ? 20 : 25);
      ctx.stroke();
      if (HEADING_DIRS[norm]) ctx.fillText(HEADING_DIRS[norm], px, 16);
    }
    ctx.fillStyle = '#ffaa00';
    ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, cx, 42);
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(m.active ? (this.camRoll || 0) : 0);
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.36)';
    ctx.lineWidth = 1.2;
    const pitchPx = Math.asin(Math.sin(m.pitch)) * 220;   // elevation above the horizon (stays valid through loops)
    for (let deg = -30; deg <= 30; deg += 15) {
      const ly = pitchPx - (deg * Math.PI / 180) * 220;
      if (Math.abs(ly) > 130) continue;
      const barW = deg === 0 ? 95 : 46;
      ctx.beginPath();
      ctx.moveTo(-barW, ly); ctx.lineTo(-16, ly);
      ctx.moveTo(16, ly); ctx.lineTo(barW, ly);
      ctx.stroke();
    }
    ctx.restore();

    // 15-Degree Seeker Acquisition Cone Ring
    const coneRadiusPx = Math.max(46, Math.min(w, h) * 0.14);
    ctx.save();
    ctx.strokeStyle = this.homingLocked
      ? 'rgba(255, 51, 68, 0.72)'
      : (this.lockedEnemy ? 'rgba(0, 229, 255, 0.65)' : 'rgba(0, 255, 136, 0.24)');
    ctx.lineWidth = this.lockedEnemy ? 1.6 : 1.0;
    ctx.setLineDash(DASH_6);
    ctx.beginPath();
    ctx.arc(cx, cy, coneRadiusPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash(DASH_NONE);
    ctx.fillStyle = this.lockedEnemy ? 'rgba(0, 229, 255, 0.75)' : 'rgba(0, 255, 136, 0.42)';
    ctx.font = '8.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${this.lidarParams(true).seekerDeg}° SEEKER`, cx, cy + coneRadiusPx + 11);
    ctx.restore();

    ctx.strokeStyle = 'rgba(0, 255, 136, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.moveTo(cx - 24, cy); ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx + 10, cy); ctx.lineTo(cx + 24, cy);
    ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy - 10);
    ctx.stroke();

    // collision markers: distance from the hull to the wall (left, right), roof (up) and floor (down)
    if (m.active && m.probe && this.state === 'PLAYING') {
      const P = m.probe, gap = coneRadiusPx + 5;
      ctx.save();
      this.drawProbeMark(ctx, cx, cy, gap, P.l, -1, 0); this.drawProbeMark(ctx, cx, cy, gap, P.r, 1, 0);
      this.drawProbeMark(ctx, cx, cy, gap, P.u, 0, -1); this.drawProbeMark(ctx, cx, cy, gap, P.d, 0, 1);
      ctx.restore();
    }

    if (m.wallProximity > 0.35) {
      ctx.strokeStyle = `rgba(255, 170, 0, ${m.wallProximity * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 34, -0.5, 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 34, Math.PI - 0.5, Math.PI + 0.5);
      ctx.stroke();
    }

    for (let ti = 0; ti < this.targets.length; ti++) {
      const t = this.targets[ti];
      if (!t.active) continue;
      if (this.lockedEnemy && this.lockedEnemy.ref === t) continue;
      // a primary target is only marked on screen once thermal shows its heat signature; until then the HUD gives just a
      // direction hint at the screen edge (off screen / behind), never a marker or bracket on the target itself
      const revealed = Boolean(t.mesh.userData._tv);
      const inLOS = revealed && m.active && this.los3(m.pos.x, m.pos.y, m.pos.z, t.pos.x, t.pos.y, t.pos.z);
      _v1.copy(t.pos).project(this.camera);
      const behind = _v1.z > 1;
      let sx = (_v1.x * 0.5 + 0.5) * w;
      let sy = (-_v1.y * 0.5 + 0.5) * h;
      if (!revealed && !behind && sx >= 28 && sx <= w - 28 && sy >= 56 && sy <= h - 28) continue;
      if (behind) { sx = w - sx; sy = h - 32; }
      sx = Math.max(28, Math.min(w - 28, sx));
      sy = Math.max(56, Math.min(h - 28, sy));
      const dist = Math.round(t.pos.distanceTo(m.pos));

      ctx.save();
      if (inLOS && !behind) {
        this.drawBrackets(ctx, sx, sy, 18, 18, 7, '#ffaa00', 2.0);
        ctx.fillStyle = '#ffaa00';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`TGT-${t.id} ${dist}m`, sx, sy - 23);
      } else {
        ctx.strokeStyle = 'rgba(255, 170, 0, 0.52)';
        ctx.lineWidth = 1.3;
        ctx.translate(sx, sy);
        ctx.beginPath();
        ctx.moveTo(0, -10); ctx.lineTo(10, 0); ctx.lineTo(0, 10); ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 170, 0, 0.7)';
        ctx.font = '10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`TGT-${t.id} ${dist}m`, 0, -15);
      }
      ctx.restore();
    }

    if (m.active) {
      // [ ] brackets only on what thermal currently sees
      for (let i = 0; i < this.sentries.length; i++) if (this.sentries[i].thermalVis) this.renderLOSBracket(ctx, w, h, m, this.sentries[i], 'SENTRY', 1.25);
      for (let i = 0; i < this.turrets.length; i++) if (this.turrets[i].mesh.userData._tv) this.renderLOSBracket(ctx, w, h, m, this.turrets[i], 'CIWS', 0);
      for (let i = 0; i < this.lasers.length; i++) { const l = this.lasers[i]; if (l.boxVis && l.lockRef.active) this.renderLOSBracket(ctx, w, h, m, l.lockRef, 'LASER BOX', 0); }

      // "?" = heard something / suspicious, "!" = alerted (shown through walls: you know when you are loud)
      for (let i = 0; i < this.sentries.length; i++) {
        const sn = this.sentries[i];
        if (!sn.active || (!sn.alerted && sn.invT <= 0 && sn.detectMeter <= 0.2)) continue;
        _v2.set(sn.pos.x, sn.pos.y + 2.7, sn.pos.z);
        if (_v2.distanceTo(m.pos) > 85) continue;
        _v1.copy(_v2).project(this.camera);
        if (_v1.z > 1) continue;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        if (sx < 12 || sx > w - 12 || sy < 12 || sy > h - 12) continue;
        ctx.save();
        ctx.font = 'bold 22px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = sn.alerted ? '#ff3344' : '#ffaa00';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 8;
        ctx.fillText(sn.alerted ? '!' : '?', sx, sy);
        ctx.restore();
      }

      // opened secret chambers: mark their power-ups
      for (let i = 0; i < this.pickups.length; i++) {
        const pk = this.pickups[i];
        if (!pk.active || pk.owner.active) continue;
        if (pk.owner.shaft ? pk.pos.distanceTo(m.pos) > 40 : !this.los3(m.pos.x, m.pos.y, m.pos.z, pk.pos.x, pk.pos.y, pk.pos.z)) continue;
        _v1.copy(pk.pos).project(this.camera);
        if (_v1.z > 1) continue;
        const sx = (_v1.x * 0.5 + 0.5) * w;
        const sy = (-_v1.y * 0.5 + 0.5) * h;
        if (sx < 10 || sx > w - 10 || sy < 10 || sy > h - 10) continue;
        ctx.save();
        ctx.fillStyle = '#00e5ff';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${pk.type} ${Math.round(pk.pos.distanceTo(m.pos))}m`, sx, sy - 26);
        ctx.restore();
      }
    }

    // 15° Auto-Highlighted Candidate / Active Homing Lock Reticle
    if (m.active && this.lockedEnemy && this.lockedEnemy.ref && this.lockedEnemy.ref.active && this.contactRevealed(this.lockedEnemy.type, this.lockedEnemy.ref)) {   // never on an unrevealed sentry / turret
      const eRef = this.lockedEnemy.ref;
      _v2.set(eRef.pos.x, eRef.pos.y + this.lockedEnemy.aimY, eRef.pos.z);
      const dist = Math.round(_v2.distanceTo(m.pos));
      _v1.copy(_v2).project(this.camera);
      const behind = _v1.z > 1;
      let sx = (_v1.x * 0.5 + 0.5) * w;
      let sy = (-_v1.y * 0.5 + 0.5) * h;
      if (behind) { sx = w - sx; sy = h - 32; }
      sx = Math.max(30, Math.min(w - 30, sx));
      sy = Math.max(58, Math.min(h - 30, sy));

      ctx.save();
      if (this.homingLocked) {
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
        ctx.setLineDash(DASH_4);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.setLineDash(DASH_NONE);

        const pulse = 18 + Math.sin(performance.now() * 0.025) * 3;
        this.drawBrackets(ctx, sx, sy, pulse, pulse, 8, '#ff3344', 2.5);
        this.drawBrackets(ctx, sx, sy, pulse + 5, pulse + 5, 5, '#00e5ff', 1.3);

        ctx.fillStyle = '#00e5ff';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`[ LOCKED // ${this.lockedEnemy.type} ${dist}m ]`, sx, sy + pulse + 16);
      } else if (!behind) {
        const pulse = 16 + Math.sin(performance.now() * 0.014) * 2;
        this.drawBrackets(ctx, sx, sy, pulse, pulse + 2, 7, '#00ff88', 2.2);
        ctx.fillStyle = '#00ff88';
        ctx.font = 'bold 9.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`[15° ACQ] TAP LOCK: ${this.lockedEnemy.type} ${dist}m`, sx, sy + 28);
      }
      ctx.restore();
      this.drawLeadPip(ctx, w, h, sx, sy, behind);
    }

    const E = this.el;
    this.cText(E.speedReadout, `${m.vel.length().toFixed(1)} u/s`);
    this.updateLandIndicator(m);
    // autonomous flight (m.auto): the gauges follow the real velocity and the burn model every frame (m.eff / m.fuelBurn come from the
    // actual speed, not from the manual lever) and settle faster, so they move while the autopilot accelerates and cruises
    const live = Boolean(m.auto && this.pilot && this.pilot.active);
    this.fuelBurnAvg = (this.fuelBurnAvg || 2.4) + ((m.fuelBurn || 0) - (this.fuelBurnAvg || 2.4)) * (live ? 0.15 : 0.05);
    const fuelSecs = this.fuelBurnAvg > 0.05 && !this.cfg.infFuel ? Math.min(999, Math.round(m.fuel / this.fuelBurnAvg)) : 999;
    this.cText(E.valFuel, `${Math.round(m.fuel)}% ${fuelSecs < 999 ? fuelSecs + 's' : ''}`);
    this.cStyle(E.valFuel, 'color', fuelSecs < 8 ? '#ff3344' : (m.fuel < 20 ? '#ffaa00' : ''));
    this.cStyle(E.fillFuel, 'width', `${Math.round(m.fuel)}%`);
    const coasting = m.eff === undefined || m.eff < 0;
    if (this.effAvg === undefined) this.effAvg = 1;
    if (!coasting) this.effAvg += (m.eff - this.effAvg) * (live ? 0.25 : 0.08);
    const effPct = Math.round(Math.max(0, Math.min(1, this.effAvg)) * 100);
    this.cText(E.valEff, m.eff === -2 ? 'IDLE' : coasting ? 'COAST' : `${effPct >= 90 ? 'ECO' : (effPct >= 70 ? 'OK' : 'WASTE')} ${effPct}%`);
    this.cStyle(E.fillEff, 'width', `${coasting ? 0 : effPct}%`);
    this.cStyle(E.fillEff, 'background', effPct >= 90 ? '#00ff88' : (effPct >= 70 ? '#ffaa00' : '#ff3344'));
    if (m.boostDepleted) {
      this.cText(E.valBoost, `${Math.round(m.boost)}% RCHG`);
      this.cStyle(E.valBoost, 'color', '#ff3344');
      this.cStyle(E.fillBoost, 'background', '#ff3344');
    } else {
      this.cText(E.valBoost, `${Math.round(m.boost)}%`);
      this.cStyle(E.valBoost, 'color', '');
      this.cStyle(E.fillBoost, 'background', '#00e5ff');
    }
    this.cStyle(E.fillBoost, 'width', `${Math.round(m.boost)}%`);
    this.cText(E.valHull, `${Math.round(m.hull)}%`);
    this.cStyle(E.fillHull, 'width', `${Math.round(m.hull)}%`);
    this.cText(E.valSignal, `${Math.round(m.signal)}%`);
    this.cStyle(E.fillSignal, 'width', `${Math.round(m.signal)}%`);
  },

  // Gun lead pip: where to point the nose so a round meets a MOVING acquired / locked contact. Uses only the contact's own world velocity
  // (sentries carry vx / vy / vz from the simulation; turrets, boxes and primary targets never move): lead = target + v * tof, with
  // tof = distance / (GUN_SPEED + craft speed) as fireGunRound launches it. The craft's velocity is never subtracted. A contact slower
  // than 0.5 m/s needs no lead, so no pip. Render path only, zero allocation (scratch vector from math.js).
  drawLeadPip(ctx, w, h, tsx, tsy, behind) {
    const m = this.missile, L = this.lockedEnemy, R = L && L.ref;
    if (!R || !R.active || behind || !this.contactRevealed(L.type, R)) return;
    const vx = R.vx || 0, vy = R.vy || 0, vz = R.vz || 0;
    if (vx * vx + vy * vy + vz * vz < 0.25) return;
    const tx = R.pos.x, ty = R.pos.y + L.aimY, tz = R.pos.z;
    if (!this.los3(m.pos.x, m.pos.y, m.pos.z, tx, ty, tz)) return;
    const dist = Math.hypot(tx - m.pos.x, ty - m.pos.y, tz - m.pos.z), tof = dist / (GUN_SPEED + (m.currentSpeed || 0));
    _v1.set(tx + vx * tof, ty + vy * tof, tz + vz * tof).project(this.camera);
    if (_v1.z > 1) return;
    const px = (_v1.x * 0.5 + 0.5) * w, py = (-_v1.y * 0.5 + 0.5) * h;
    if (px < 8 || px > w - 8 || py < 8 || py > h - 8) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 221, 85, 0.55)'; ctx.lineWidth = 1;
    ctx.setLineDash(DASH_LEAD);
    ctx.beginPath(); ctx.moveTo(tsx, tsy); ctx.lineTo(px, py); ctx.stroke();
    ctx.setLineDash(DASH_NONE);
    ctx.strokeStyle = '#ffdd55'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px - 7, py); ctx.lineTo(px - 2, py); ctx.moveTo(px + 2, py); ctx.lineTo(px + 7, py);
    ctx.moveTo(px, py - 7); ctx.lineTo(px, py - 2); ctx.moveTo(px, py + 2); ctx.lineTo(px, py + 7);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  },

  /* ------------------------------------------------------------------------
     SIDE-MOUNTED SOLITON TOP-DOWN TACTICAL RADAR
     ------------------------------------------------------------------------ */
  renderSolitonRadar() {
    if (!this.radarOpen) return;
    if (this.state !== 'PLAYING' && this.state !== 'KILLCAM' && this.state !== 'RESPAWNING') return;
    this._radarTick = (this._radarTick + 1) | 0;
    if ((this._radarTick & 1) === 1) return; // ~30 fps is plenty for the minimap
    const ctx = this.radarCtx;
    const size = this.radarCanvas.width;
    const scale = size / (this.gridN || GRID_SIZE);

    this.drawXmapBase();                                               // the explore map is the map (route, autopilot legs)
    ctx.save(); ctx.translate(-(this.gridOff || 0) * scale, -(this.gridOff || 0) * scale);   // the sector's window of the 128 grid
    this.drawRadarLayers(ctx, scale, 1);
    ctx.restore();
  },

  // Everything drawn over the explore map, in grid-cell units (scale px per cell, origin = grid corner): shared by the radar and the
  // full-screen map. k scales the markers that must stay readable when the map is big. Visual only.
  drawRadarLayers(ctx, scale, k) {
    const curF = this._radarFloor = Math.max(0, Math.min(this.nFloors - 1, this.floorOfY(this.missile.pos.y)));

    for (let iEz = 0, aEz = this.ecmZones; iEz < aEz.length; iEz++) {
      const ez = aEz[iEz];
      if (!ez.mesh.userData._tv) continue;
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(((ez.pos.x) / CELL_SIZE + RADAR_HALF) * scale, ((ez.pos.z) / CELL_SIZE + RADAR_HALF) * scale, (ez.radius / CELL_SIZE) * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let iL = 0, aL = this.lasers; iL < aL.length; iL++) {
      const l = aL[iL];
      if (l.disabled || !l.thermalVis) continue;
      const lx1 = ((l.xMin) / CELL_SIZE + RADAR_HALF) * scale, lx2 = ((l.xMax) / CELL_SIZE + RADAR_HALF) * scale, lz = ((l.z) / CELL_SIZE + RADAR_HALF) * scale;
      ctx.save();
      if (l.state === 'ACTIVE') {
        ctx.strokeStyle = '#ff2244';
        ctx.lineWidth = 2.0;
        ctx.setLineDash(DASH_NONE);
      } else if (l.state === 'ARMING') {
        ctx.strokeStyle = '#ffaa00';
        ctx.lineWidth = 1.6;
        ctx.setLineDash(DASH_43);
      } else {
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash(DASH_24);
      }
      ctx.beginPath();
      ctx.moveTo(lx1, lz);
      ctx.lineTo(lx2, lz);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255, 170, 0, 0.8)';
    for (let iBh = 0, aBh = this.bulkheads; iBh < aBh.length; iBh++) {
      const bh = aBh[iBh];
      if (!bh.mesh.userData._tv) continue;
      ctx.fillRect(((bh.x) / CELL_SIZE + RADAR_HALF) * scale - 2, ((bh.z) / CELL_SIZE + RADAR_HALF) * scale - 4, 4, 8);
    }
    ctx.fillStyle = '#ff2244';
    for (let iTu = 0, aTu = this.turrets; iTu < aTu.length; iTu++) {
      const tu = aTu[iTu];
      if (!tu.active || !tu.mesh.userData._tv) continue;
      ctx.globalAlpha = this.floorOfY(tu.pos.y - 2) === curF ? 1 : 0.05;
      const tx = ((tu.pos.x) / CELL_SIZE + RADAR_HALF) * scale, tz = ((tu.pos.z) / CELL_SIZE + RADAR_HALF) * scale;
      ctx.beginPath();
      ctx.moveTo(tx, tz - 3.5); ctx.lineTo(tx + 3.5, tz + 3); ctx.lineTo(tx - 3.5, tz + 3);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#ff4433';
    for (let iB = 0, aB = this.barrels; iB < aB.length; iB++) {
      const b = aB[iB];
      if (!b.active || !b.thermalVis) continue;
      ctx.globalAlpha = this.floorOfY(b.pos.y) === curF ? 1 : 0.05;
      ctx.fillRect(((b.pos.x) / CELL_SIZE + RADAR_HALF) * scale - 2, ((b.pos.z) / CELL_SIZE + RADAR_HALF) * scale - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // power-ups the thermal sensor has shown (they stay marked once seen): a filled diamond in the pickup's colour, with its letter on the big map
    const pr = k > 1 ? 3.6 : 2.8;
    for (let iP = 0, aP = this.pickups; iP < aP.length; iP++) {
      const pk = aP[iP];
      if (!pk.active || !(pk._seen || pk.mesh.userData._tv)) continue;
      const mk = PICKUP_MARK[pk.type] || PICKUP_MARK_OTHER;
      ctx.globalAlpha = this.floorOfY(pk.pos.y) === curF ? 1 : 0.05;
      const px = ((pk.pos.x) / CELL_SIZE + RADAR_HALF) * scale, pz = ((pk.pos.z) / CELL_SIZE + RADAR_HALF) * scale;
      ctx.fillStyle = mk[0];
      ctx.beginPath();
      ctx.moveTo(px, pz - pr); ctx.lineTo(px + pr, pz); ctx.lineTo(px, pz + pr); ctx.lineTo(px - pr, pz);
      ctx.closePath();
      ctx.fill();
      if (k > 1) { ctx.font = 'bold 9px Consolas, monospace'; ctx.textAlign = 'left'; ctx.fillText(mk[1], px + pr + 2, pz + 3); }
    }
    ctx.globalAlpha = 1;

    for (let iT = 0, aT = this.targets; iT < aT.length; iT++) {
      const t = aT[iT];
      if (!t.active) continue;
      ctx.globalAlpha = this.floorOfY(t.pos.y) === curF ? 1 : 0.05;
      const rx = ((t.pos.x) / CELL_SIZE + RADAR_HALF) * scale, rz = ((t.pos.z) / CELL_SIZE + RADAR_HALF) * scale;
      ctx.strokeStyle = '#ffaa00';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rx, rz - 5); ctx.lineTo(rx + 5, rz); ctx.lineTo(rx, rz + 5); ctx.lineTo(rx - 5, rz);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    for (let iS = 0, aS = this.sentries; iS < aS.length; iS++) {
      const s = aS[iS];
      if (!s.thermalVis && s.active) continue;
      ctx.globalAlpha = this.floorOfY(s.pos.y + 1) === curF ? 1 : 0.05;
      const rx = ((s.pos.x) / CELL_SIZE + RADAR_HALF) * scale, rz = ((s.pos.z) / CELL_SIZE + RADAR_HALF) * scale;
      if (!s.active) {
        ctx.strokeStyle = 'rgba(140, 180, 160, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(rx - 3, rz - 3); ctx.lineTo(rx + 3, rz + 3);
        ctx.moveTo(rx + 3, rz - 3); ctx.lineTo(rx - 3, rz + 3);
        ctx.stroke();
        continue;
      }

      const coneRange = (SENTRY_VISION / CELL_SIZE) * scale;
      const ang = Math.atan2(-Math.cos(s.yaw), -Math.sin(s.yaw));
      ctx.fillStyle = s.alerted ? 'rgba(255, 40, 60, 0.38)' : (s.invT > 0 ? 'rgba(255, 170, 0, 0.3)' : 'rgba(0, 255, 136, 0.22)');
      ctx.beginPath();
      ctx.moveTo(rx, rz);
      ctx.arc(rx, rz, coneRange, ang - 0.54, ang + 0.54);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = s.alerted ? '#ff3344' : (s.invT > 0 ? '#ffaa00' : '#66ffaa');
      ctx.beginPath();
      ctx.arc(rx, rz, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    for (let iD = 0, aD = this.decoyObjs; iD < aD.length; iD++) {
      const d = aD[iD];
      ctx.strokeStyle = 'rgba(51, 221, 255, 0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(((d.pos.x) / CELL_SIZE + RADAR_HALF) * scale, ((d.pos.z) / CELL_SIZE + RADAR_HALF) * scale, 3 + ((DECOY_LIFE - d.t) % 1.2) * 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.missile.active) {
      // noise ring: how far sentries can hear the rocket right now
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 170, 0, ${0.3 + pulse * 0.3})`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash(DASH_3);
      ctx.beginPath();
      ctx.arc(((this.missile.pos.x) / CELL_SIZE + RADAR_HALF) * scale, ((this.missile.pos.z) / CELL_SIZE + RADAR_HALF) * scale, (this.noiseRadius / CELL_SIZE) * scale, 0, Math.PI * 2);
      ctx.stroke();
      // scan ranges: lidar (green) and thermal (red-orange)
      const LP = this.lidarParams();
      ctx.setLineDash(DASH_NONE);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0, 255, 136, 0.28)';
      ctx.beginPath(); ctx.arc(((this.missile.pos.x) / CELL_SIZE + RADAR_HALF) * scale, ((this.missile.pos.z) / CELL_SIZE + RADAR_HALF) * scale, (LP.range / CELL_SIZE) * scale, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 80, 30, 0.6)';
      ctx.beginPath(); ctx.arc(((this.missile.pos.x) / CELL_SIZE + RADAR_HALF) * scale, ((this.missile.pos.z) / CELL_SIZE + RADAR_HALF) * scale, (LP.thermal / CELL_SIZE) * scale, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    if (this.missile.active) {
      const mx = ((this.missile.pos.x) / CELL_SIZE + RADAR_HALF) * scale;
      const mz = ((this.missile.pos.z) / CELL_SIZE + RADAR_HALF) * scale;
      ctx.fillStyle = '#00e5ff';
      ctx.beginPath();
      ctx.arc(mx, mz, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx, mz);
      ctx.lineTo(mx - Math.sin(this.missile.yaw) * 10, mz - Math.cos(this.missile.yaw) * 10);
      ctx.stroke();
    }
    this.drawImpactMarker(ctx, scale, k);
    this.drawWaypointMarker(ctx, scale, k);
  },

  // Pulsing X + expanding ring where the last blast went off.
  drawImpactMarker(ctx, scale, k) {
    const li = this.lastImpact;
    if (!li) return;
    const x = (li.x / CELL_SIZE + GRID_SIZE * 0.5) * scale, z = (li.z / CELL_SIZE + GRID_SIZE * 0.5) * scale;
    const ph = (performance.now() % 1200) / 1200, a = 1 - ph, r = (5 + ph * 9) * k, c = 4.2 * k;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255, 90, 40, ${(0.25 + a * 0.7).toFixed(2)})`;
    ctx.lineWidth = 1.5 * Math.sqrt(k);
    ctx.beginPath(); ctx.arc(x, z, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffe6c8'; ctx.shadowColor = '#ff5a28'; ctx.shadowBlur = 6 * k;
    ctx.lineWidth = 2 * Math.sqrt(k);
    ctx.beginPath();
    ctx.moveTo(x - c, z - c); ctx.lineTo(x + c, z + c);
    ctx.moveTo(x + c, z - c); ctx.lineTo(x - c, z + c);
    ctx.stroke();
    ctx.restore();
  },

  // Glowing magenta beacon on the pilot's waypoint.
  drawWaypointMarker(ctx, scale, k) {
    const W = this.waypoint;
    if (!W) return;
    const x = (W.x / CELL_SIZE + GRID_SIZE * 0.5) * scale, z = (W.z / CELL_SIZE + GRID_SIZE * 0.5) * scale;
    const ph = (performance.now() % 1500) / 1500, d = 4.5 * k;
    ctx.save();
    ctx.shadowColor = '#ff55ff'; ctx.shadowBlur = 10 * k;
    ctx.strokeStyle = `rgba(255, 120, 255, ${(1 - ph).toFixed(2)})`; ctx.lineWidth = 1.4 * Math.sqrt(k);
    ctx.beginPath(); ctx.arc(x, z, d * (1 + ph * 2.2), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ff55ff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2 * Math.sqrt(k);
    ctx.beginPath(); ctx.moveTo(x, z - d); ctx.lineTo(x + d, z); ctx.lineTo(x, z + d); ctx.lineTo(x - d, z); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  },

  /* ------------------------------------------------------------------------
     FULL-SCREEN MAP (long-press the radar): pan, zoom, drop a waypoint. Visual / UI only: it never touches the simulation,
     except setWaypoint / clearWaypoint, which set the pilot's goal between steps (input events).
     ------------------------------------------------------------------------ */
  fullMapAllowed() {
    return this.state === 'PLAYING' || this.state === 'READY' || this.state === 'KILLCAM' || this.state === 'RESPAWNING';
  },

  openFullMap() {
    const F = this.fmap;
    if (F.open || !this.fullMapAllowed() || this.paused) return;
    F.open = true; F.ptrs.clear(); F.tap = null; F.pinch = 0;
    this.resetAllInputs();                                           // flight pointer steering stays off while the map is up
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    document.getElementById('map-overlay').style.display = 'block';
    this.vibrate(18);
    this.fullMapResize(true);
    this.fullMapRefreshUI();
  },

  closeFullMap() {
    const F = this.fmap;
    if (!F || !F.open) return;
    F.open = false; F.ptrs.clear(); F.tap = null;
    document.getElementById('map-overlay').style.display = 'none';
  },

  // Canvas size follows the window; on open the view is fitted to the sector.
  fullMapResize(fit) {
    const F = this.fmap, cv = document.getElementById('map-canvas');
    const w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight), dpr = Math.min(2, window.devicePixelRatio || 1);
    F.w = w; F.h = h; F.dpr = dpr;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const N = this.gridN || GRID_SIZE;
    F.minZoom = Math.min(w, h) / N * 0.96;
    F.maxZoom = F.minZoom * 10;
    if (fit || !F.fitted) {
      const o = this.gridOff || 0;
      F.zoom = F.minZoom; F.cx = o + N * 0.5; F.cz = o + N * 0.5; F.fitted = true;
    }
    this.fullMapClamp();
  },

  // Zoom within [minZoom, maxZoom] and keep the view centre inside the sector window.
  fullMapClamp() {
    const F = this.fmap, N = this.gridN || GRID_SIZE, o = this.gridOff || 0;
    F.zoom = Math.max(F.minZoom, Math.min(F.maxZoom, F.zoom));
    const hx = Math.max(0, N * 0.5 - F.w * 0.5 / F.zoom), hz = Math.max(0, N * 0.5 - F.h * 0.5 / F.zoom), mx = o + N * 0.5;
    F.cx = Math.max(mx - hx, Math.min(mx + hx, F.cx));
    F.cz = Math.max(mx - hz, Math.min(mx + hz, F.cz));
  },

  // Zoom keeping the grid point under the screen position (sx, sy) fixed.
  fullMapZoomAt(sx, sy, zoom) {
    const F = this.fmap;
    const gx = F.cx + (sx - F.w * 0.5) / F.zoom, gz = F.cz + (sy - F.h * 0.5) / F.zoom;
    F.zoom = Math.max(F.minZoom, Math.min(F.maxZoom, zoom));
    F.cx = gx - (sx - F.w * 0.5) / F.zoom; F.cz = gz - (sy - F.h * 0.5) / F.zoom;
    this.fullMapClamp();
  },

  fullMapPan(dxPx, dyPx) {
    const F = this.fmap;
    F.cx -= dxPx / F.zoom; F.cz -= dyPx / F.zoom;
    this.fullMapClamp();
  },

  // Screen tap -> waypoint on an open, explored floor tile. Returns true when it was placed.
  fullMapTap(sx, sy) {
    const F = this.fmap, G = GRID_SIZE, GG = G * G;
    const gx = Math.floor(F.cx + (sx - F.w * 0.5) / F.zoom), gz = Math.floor(F.cz + (sy - F.h * 0.5) / F.zoom);
    const o = this.gridOff || 0, N = this.gridN || G;
    const X = this.xgrid, f = Math.max(0, Math.min(this.nFloors - 1, this.floorOfY(this.missile.pos.y)));
    if (!X || gx < o || gz < o || gx >= o + N || gz >= o + N) return false;
    const tile = f * GG + gz * G + gx;
    if (!(this.pilot ? this.pilot.flyable(X[tile]) : X[tile] === 5)) { this.pushFeed('WAYPOINT: TAP OPEN, EXPLORED FLOOR', 'amber'); return false; }
    this.setWaypoint(gridToWorldX(gx), gridToWorldZ(gz), tile);
    return true;
  },

  setWaypoint(x, z, tile) {
    this.waypoint = { x, z, tile };
    this.waypointSeq++;
    if (this.pilot) this.pilot._decT = 0;                            // the ladder looks at it at once
    this.pushFeed(this.missile.auto ? 'WAYPOINT SET — AUTOPILOT FLYING THERE' : 'WAYPOINT SET — ENGAGE THE AUTOPILOT (V) TO FLY THERE', 'cyan');
    this.vibrate(14);
    this.fullMapRefreshUI();
  },

  clearWaypoint(silent) {
    if (!this.waypoint) return;
    this.waypoint = null;
    this.waypointSeq++;
    if (!silent) this.pushFeed('WAYPOINT CLEARED', 'cyan');
    this.fullMapRefreshUI();
  },

  fullMapRefreshUI() {
    const b = document.getElementById('map-wp-clear');
    if (b) b.disabled = !this.waypoint;
  },

  renderFullMap() {
    const F = this.fmap;
    if (!F.open) return;
    if (!this.fullMapAllowed()) { this.closeFullMap(); return; }
    const cv = document.getElementById('map-canvas'), ctx = cv.getContext('2d');
    if (cv.clientWidth !== F.w || cv.clientHeight !== F.h) this.fullMapResize(false);
    const G = GRID_SIZE, GG = G * G, o = this.gridOff || 0, N = this.gridN || G, z = F.zoom;
    ctx.setTransform(F.dpr, 0, 0, F.dpr, 0, 0);
    ctx.fillStyle = '#010503'; ctx.fillRect(0, 0, F.w, F.h);
    ctx.save();
    ctx.translate(F.w * 0.5 - F.cx * z, F.h * 0.5 - F.cz * z);
    ctx.fillStyle = '#020a06'; ctx.fillRect(o * z, o * z, N * z, N * z);
    const X = this.xgrid, curF = Math.max(0, Math.min(this.nFloors - 1, this.floorOfY(this.missile.pos.y)));
    if (X) {
      const x0 = Math.max(o, Math.floor(F.cx - F.w * 0.5 / z)), x1 = Math.min(o + N - 1, Math.ceil(F.cx + F.w * 0.5 / z));
      const z0 = Math.max(o, Math.floor(F.cz - F.h * 0.5 / z)), z1 = Math.min(o + N - 1, Math.ceil(F.cz + F.h * 0.5 / z));
      const pad = z > 6 ? 0.5 : 0;                                   // thin gaps between tiles once they are big enough
      for (let gz = z0; gz <= z1; gz++) {
        for (let gx = x0; gx <= x1; gx++) {
          const v = X[curF * GG + gz * G + gx];
          if (!v) continue;
          ctx.fillStyle = XMAP_COLORS[v]; ctx.fillRect(gx * z, gz * z, z + 0.5 - pad, z + 0.5 - pad);
        }
      }
    }
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.55)'; ctx.lineWidth = 1.5; ctx.strokeRect(o * z, o * z, N * z, N * z);
    this.drawXmapRoute(ctx, z, curF);
    this.drawRadarLayers(ctx, z, 2.2);
    ctx.restore();
    const info = this._mapInfoEl || (this._mapInfoEl = document.getElementById('map-info'));
    if (info) {
      const txt = `${Math.round(z / F.minZoom * 100)}% · ` + (this.waypoint ? `WAYPOINT SET${this.missile.auto && this.pilot && this.pilot.mission === 'WAYPOINT' ? ' · AUTOPILOT EN ROUTE' : ''}` : 'NO WAYPOINT');
      if (info._t !== txt) { info._t = txt; info.textContent = txt; }
    }
  },

  updateSpeedBadgeUI() {
    const mode = this.missile.activeSpeedMode;
    const badge = document.getElementById('speed-tier-badge');
    const p = SPEED_MODES[mode];
    badge.textContent = p.name;
    badge.className = p.badgeClass;
    const pct = Math.round(this.missile.throttle * 100);
    const fill = document.getElementById('thr-fill');
    const thumb = document.getElementById('thr-thumb');
    const readout = document.getElementById('thr-readout');
    if (fill) fill.style.height = `${pct}%`;
    if (thumb) thumb.style.bottom = `calc(${pct}% - 8px)`;
    if (readout) readout.textContent = this.missile.hover ? `${(this.missile.throttle * HOVER_SPEED_MAX).toFixed(1)} m/s` : `${this.throttleSpeed(this.missile.throttle).toFixed(0)} m/s`;
  },

  // Autopilot flying: the speed lever and the stick show what it commands (render path, visual only: reads pilot._prevCmd
  // and missile.autoSpeed, writes nothing the simulation reads). Both turn cyan; manual control takes over as before.
  /* ---- Telemetry log: a LOG_LINES ring buffer of compact one-line entries (oldest overwritten). Everything here only reads game state: it never
     writes simulation state or draws random numbers. Times are mission-clock seconds. Lines are built only on an event or every LOG_EVERY_STEPS. ---- */
  logPush(line) {
    this._logLines[this._logHead] = line;
    this._logHead = (this._logHead + 1) % LOG_LINES;
    if (this._logCount < LOG_LINES) this._logCount++;
  },

  logEvent(tag, text) { this.logPush(`t=${this.missionTime.toFixed(1)}s #${tag} ${text}`); },

  logReset() {
    for (let i = 0; i < LOG_LINES; i++) this._logLines[i] = '';
    this._logHead = 0; this._logCount = 0; this._logStep = 0; this._logState = this.state; this._logHull = this.missile ? this.missile.hull : 100;
    this.logPush(`t=0.0s #SECTOR SEC${String(this.level).padStart(2, '0')}:${this.seedStr} START`);
  },

  // once per fixed step: state changes, hull hits, and a sample every LOG_EVERY_STEPS while the autopilot flies
  logTick() {
    const m = this.missile, P = this.pilot;
    if (this.state !== this._logState) { this.logEvent('STATE', `${this._logState}>${this.state}`); this._logState = this.state; }
    if (m.hull !== this._logHull) { if (m.hull < this._logHull) this.logEvent('HIT', `HULL ${Math.round(this._logHull)}>${Math.round(m.hull)} AT(${m.pos.x.toFixed(1)},${m.pos.y.toFixed(1)},${m.pos.z.toFixed(1)})`); this._logHull = m.hull; }
    if (this.state === 'PLAYING' && m.auto && P && P.active && P.t) {
      if (++this._logStep >= LOG_EVERY_STEPS) { this._logStep = 0; this.logPush(this.logSample(m, P)); }
    } else this._logStep = 0;
  },

  logSample(m, P) {
    const G = P.gate, sh = P.shot;
    const sub = G ? (G.phase === 'GO' ? '(GATE_GO)' : (G.waitT > 0 ? '(GATE_WAIT)' : '(GATE_APPROACH)')) : (P.boxWait ? '(BOX_WAIT)' : (P.scan ? '(SCAN)' : (P.engT && P.engT.atSpot ? '(AT_SPOT)' : (P.dockHold ? '(DOCK)' : ''))));
    const fire = sh ? `${sh.kind} ${Math.round(sh.d)}m${this.gunHeld ? ' FIRING' : ''}` : (this.gunHeld ? 'GUN' : 'NONE');
    return `t=${this.missionTime.toFixed(1)}s SEC${String(this.level).padStart(2, '0')}:${this.seedStr} POS(${m.pos.x.toFixed(1)},${m.pos.y.toFixed(1)},${m.pos.z.toFixed(1)}) SPD=${m.currentSpeed.toFixed(1)} HDG=${Math.round(P.t.heading)} FUEL=${Math.round(P.t.fuel)}% HULL=${Math.round(m.hull)} PILOT=${P.terminal ? 'TERMINAL_IMPACT' : (P.resupply ? 'RESUPPLY' : P.mission)}${sub} FIRE=${fire}`;
  },

  // header + the buffered lines, oldest first
  logText() {
    const n = this._logCount, start = (this._logHead - n + LOG_LINES) % LOG_LINES;
    let out = `NIKITA v${window.APP_VERSION || '?'} | SEC ${this.level} | SEED ${this.seedStr} | LINES ${n}/${LOG_LINES}`;
    for (let i = 0; i < n; i++) out += '\n' + this._logLines[(start + i) % LOG_LINES];
    return out;
  },

  // Autopilot debug read-out (Dev Override): shown only while the flight HUD is up, the game is running and no modal is open; back on
  // resume. Visual only: it touches the DOM, never the simulation. The display style is written only when the answer changes.
  syncApDebugUI() {
    const E = this._apdEl || (this._apdEl = { el: document.getElementById('ap-debug-box'), hud: document.getElementById('hud-layer'), shown: false, modals: ['pause-modal', 'autopilot-modal', 'upgrade-modal', 'briefing-modal', 'clear-modal', 'fail-modal', 'nk-share'].map((id) => document.getElementById(id)) });
    if (!E.el) return;
    let want = !!(this.cfg.apDebug && !this.paused && E.hud && E.hud.style.display === 'block');
    for (let i = 0; want && i < E.modals.length; i++) { const m = E.modals[i]; if (m && m.style.display && m.style.display !== 'none') want = false; }
    if (want !== E.shown) { E.shown = want; E.el.style.display = want ? 'block' : 'none'; }
    this._apDbgShown = want;
  },

  updateAutoControlsUI(dt) {
    const m = this.missile, P = this.pilot;
    const on = !!(P && P.active && m.active && m.auto && this.state === 'PLAYING');
    const E = this._acEl || (this._acEl = { lever: document.getElementById('throttle-lever'), fill: document.getElementById('thr-fill'), thumb: document.getElementById('thr-thumb'),
      readout: document.getElementById('thr-readout'), gimbal: document.getElementById('joy-gimbal'), knob: document.getElementById('joy-knob'), kx: 0, ky: 0, px: 1e9, py: 1e9, pct: -1, v10: -1 });
    if (on !== this._acOn) {
      this._acOn = on;
      if (E.lever) E.lever.classList.toggle('auto', on);
      if (E.gimbal) E.gimbal.classList.toggle('auto', on);
      if (!on) {
        E.kx = E.ky = 0; E.px = E.py = 1e9; E.pct = E.v10 = -1;
        if (E.knob && this.touchInput.joyId === null) E.knob.style.transform = 'translate3d(0px, 0px, 0px)';   // the player's thumb keeps the knob
        this.updateSpeedBadgeUI();                                                                              // back to the real lever position
      }
    }
    if (!on || !E.knob) return;
    const c = P._prevCmd, R = 48, k = 1 - Math.exp(-dt * 10);
    E.kx += (-c.yaw * R - E.kx) * k; E.ky += (-c.climb * R - E.ky) * k;               // stick right = yaw right, stick up = climb
    const d = Math.hypot(E.kx, E.ky), s = d > R ? R / d : 1, x = E.kx * s, y = E.ky * s;
    if (Math.abs(x - E.px) > 0.3 || Math.abs(y - E.py) > 0.3) { E.px = x; E.py = y; E.knob.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0px)`; }
    const v = m.autoSpeed || 0, pct = Math.round(Math.max(0, Math.min(1, v / this.maxSpeed())) * 100), v10 = Math.round(v * 10);
    if (pct !== E.pct) { E.pct = pct; if (E.fill) E.fill.style.height = `${pct}%`; if (E.thumb) E.thumb.style.bottom = `calc(${pct}% - 8px)`; }
    if (v10 !== E.v10 && E.readout) { E.v10 = v10; E.readout.textContent = `${(v10 / 10).toFixed(1)} m/s AUTO`; }
  },

  // Landing indicator: shown when the rocket is slow enough to land and close to a flat floor.
  updateLandIndicator(m) {
    const el = this._landEl || (this._landEl = document.getElementById('hud-land'));
    if (!el) return;
    let txt = '', cls = '';
    if (m.active && m.fuelOut >= 0 && this.state === 'PLAYING') {           // dead stick: glide state, stall warning, standstill countdown
      const v = m.currentSpeed || 0;
      if (m.deadT > 0) { txt = `DEAD STOP — SELF-DESTRUCT ${Math.max(0, GLIDE.deadTime - m.deadT).toFixed(1)}s`; cls = 'warn'; }
      else if (m.skidAt !== undefined && this.gameClock - m.skidAt >= 0 && this.gameClock - m.skidAt < 0.15) { txt = `DEAD STICK — SKIDDING ${Math.round(v)} m/s`; cls = 'glide'; }
      else if (v < GLIDE.stall) { txt = 'ENGINE OUT — STALL · PITCH DOWN'; cls = 'warn'; }
      else { txt = `ENGINE OUT — GLIDING ${Math.round(v)} m/s`; cls = 'glide'; }
    }
    this.cText(el, txt);
    if (el._cls !== cls) { el._cls = cls; el.className = cls; }
    this.cStyle(el, 'display', txt ? 'block' : 'none');
    const ab = this._autoBtn || (this._autoBtn = document.getElementById('tbtn-auto'));
    if (ab) { const on = Boolean(this.autoPlay && (this.state === 'PLAYING' || this.state === 'READY' || this.state === 'KILLCAM' || this.state === 'RESPAWNING')); if (ab._on !== on) { ab._on = on; ab.classList.toggle('on', on); } this.cText(ab, on ? 'AUTO\n' + (m.auto && this.pilot && this.pilot.active ? this.pilot.mission : 'ON') : 'AUTO'); }
    const hb = this._hoverBtn || (this._hoverBtn = document.getElementById('tbtn-hover'));
    if (hb) { const on = Boolean(m.active && (m.hover || m.dash) && this.state === 'PLAYING'); if (hb._on !== on) { hb._on = on; hb.classList.toggle('on', on); } this.cText(hb, on ? 'HOVER\nON' : 'HOVER'); }
  },
};
