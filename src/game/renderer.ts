import { GameEngine, WORLD_RADIUS } from './engine';
import { POWER_UP_CONFIGS } from './powerups';
import { getSkinById } from './skins';
import { PowerUpItem, WormEntity, WormSkin } from './types';

interface OrbSpriteCache {
  [key: string]: HTMLCanvasElement;
}

function colorWithAlpha(color: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  if (color.startsWith('hsl(')) {
    return `hsla(${color.slice(4, -1)}, ${clamped})`;
  }
  if (color.startsWith('rgb(')) {
    return `rgba(${color.slice(4, -1)}, ${clamped})`;
  }
  if (color.startsWith('#')) {
    const hex = color.slice(1);
    const fullHex =
      hex.length === 3
        ? hex
            .split('')
            .map((c) => c + c)
            .join('')
        : hex.slice(0, 6);
    if (fullHex.length === 6) {
      const r = parseInt(fullHex.slice(0, 2), 16);
      const g = parseInt(fullHex.slice(2, 4), 16);
      const b = parseInt(fullHex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return `rgba(${r}, ${g}, ${b}, ${clamped})`;
      }
    }
  }
  return color;
}

export class GameRenderer {
  private orbSprites: OrbSpriteCache = {};
  private cameraPos: { x: number; y: number } = { x: 0, y: 0 };
  private cameraZoom = 1;
  private boostBlend = 0;
  private cameraInitialized = false;
  private lastRenderMs = 0;
  private lastStatus: string | null = null;

  private getOrbSprite(color: string, isSuper: boolean): HTMLCanvasElement {
    const key = `${color}-${isSuper ? 's' : 'n'}`;
    if (this.orbSprites[key]) return this.orbSprites[key];

    const size = isSuper ? 44 : 28;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = size / 2;
      const cy = size / 2;
      const r = size / 2;

      const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.28, color);
      grad.addColorStop(0.6, colorWithAlpha(color, 0.4));
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.orbSprites[key] = canvas;
    return canvas;
  }

  private updateCamera(engine: GameEngine, width: number, dt: number): WormEntity | null {
    const player = engine.getPlayerWorm();
    const targetWorm =
      engine.status === 'TITLE'
        ? engine.worms.reduce<WormEntity | null>(
            (best, w) => (w.alive && (!best || w.score > best.score) ? w : best),
            null
          )
        : player ?? null;

    const responsiveScale = width < 640 ? 0.88 : 1.0;

    if (targetWorm && targetWorm.segments.length > 0) {
      const head = targetWorm.segments[0];
      const isBoosting = engine.status === 'PLAYING' && targetWorm.isBoosting;

      // Smoothly blend boost state for cinematic zoom-in & peripheral speed effect
      const boostTarget = isBoosting ? 1 : 0;
      const boostRate = isBoosting ? 7.5 : 4.2;
      this.boostBlend += (boostTarget - this.boostBlend) * (1 - Math.exp(-boostRate * dt));

      // Look-ahead lead along heading vector (stronger during high-speed boosts)
      const leadDist = engine.status === 'TITLE' ? 18 : 20 + this.boostBlend * 44;
      const desiredX = head.x + Math.cos(targetWorm.angle) * leadDist;
      const desiredY = head.y + Math.sin(targetWorm.angle) * leadDist;

      // Snap immediately on new game start or huge teleport so camera never lags across the map
      const distSq = (desiredX - this.cameraPos.x) ** 2 + (desiredY - this.cameraPos.y) ** 2;
      const justStartedPlaying = engine.status === 'PLAYING' && this.lastStatus !== 'PLAYING';
      if (!this.cameraInitialized || justStartedPlaying || distSq > 650 * 650) {
        this.cameraPos.x = desiredX;
        this.cameraPos.y = desiredY;
        this.cameraInitialized = true;
      } else {
        const followRate = engine.status === 'TITLE' ? 3.2 : 11.5;
        const posLerp = 1 - Math.exp(-followRate * dt);
        this.cameraPos.x += (desiredX - this.cameraPos.x) * posLerp;
        this.cameraPos.y += (desiredY - this.cameraPos.y) * posLerp;
      }

      // Size-based zoom out: larger radius & longer body widen the field of view
      const radiusNorm = Math.max(0, Math.min(1, (targetWorm.radius - 12.5) / 15.5));
      const lengthNorm = Math.max(0, Math.min(1, (targetWorm.segments.length - 14) / 190));
      const sizeFactor = radiusNorm * 0.62 + lengthNorm * 0.38;

      const baseSizeZoom = (1.03 - sizeFactor * 0.36) * responsiveScale;
      const titleZoom = 0.84 * responsiveScale;
      const baseZoom = engine.status === 'TITLE' ? titleZoom : baseSizeZoom;

      // High-speed boost zoom-in for cinematic intensity
      const boostZoomMultiplier = 1 + this.boostBlend * 0.095;
      const desiredZoom = Math.max(0.56, Math.min(1.16, baseZoom * boostZoomMultiplier));

      if (justStartedPlaying) {
        this.cameraZoom = desiredZoom;
      } else {
        const zoomRate = desiredZoom > this.cameraZoom ? 5.8 : 3.8;
        const zoomLerp = 1 - Math.exp(-zoomRate * dt);
        this.cameraZoom += (desiredZoom - this.cameraZoom) * zoomLerp;
      }
    } else {
      // Fallback when player is eliminated: hold position & gently ease zoom out
      this.boostBlend += (0 - this.boostBlend) * (1 - Math.exp(-5 * dt));
      const fallbackZoom = 0.82 * responsiveScale;
      this.cameraZoom += (fallbackZoom - this.cameraZoom) * (1 - Math.exp(-2.5 * dt));
    }

    this.lastStatus = engine.status;
    return targetWorm;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    width: number,
    height: number,
    isTouchLayout: boolean,
    frameDt?: number,
    options?: { showMinimap?: boolean; showGrid?: boolean }
  ): void {
    const showMinimap = options?.showMinimap ?? true;
    const showGrid = options?.showGrid ?? true;
    const nowMs = performance.now();
    const dt =
      frameDt !== undefined
        ? Math.min(frameDt, 0.05)
        : this.lastRenderMs > 0
          ? Math.min((nowMs - this.lastRenderMs) / 1000, 0.05)
          : 0.016;
    this.lastRenderMs = nowMs;

    const trackedWorm = this.updateCamera(engine, width, dt);

    // 1. Deep Obsidian Void Background
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, width, height);

    ctx.save();

    // Camera Shake offset
    let shakeX = 0;
    let shakeY = 0;
    if (engine.shakeTime > 0) {
      const mag = engine.shakeIntensity * (engine.shakeTime / 0.35);
      shakeX = (Math.random() - 0.5) * mag * 2;
      shakeY = (Math.random() - 0.5) * mag * 2;
    }

    const zoom = this.cameraZoom;
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.cameraPos.x, -this.cameraPos.y);

    const viewHalfW = (width / 2) / zoom + 140;
    const viewHalfH = (height / 2) / zoom + 140;
    const minX = this.cameraPos.x - viewHalfW;
    const maxX = this.cameraPos.x + viewHalfW;
    const minY = this.cameraPos.y - viewHalfH;
    const maxY = this.cameraPos.y + viewHalfH;

    // 2. Arena Interior Fill & Subtle Geometric Grid
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, WORLD_RADIUS, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#080E1C';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

    if (showGrid) {
      // Subtle hexagonal/square grid lines
      const gridSize = 96;
      const startGx = Math.floor(minX / gridSize) * gridSize;
      const startGy = Math.floor(minY / gridSize) * gridSize;

      ctx.strokeStyle = 'rgba(30, 48, 82, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = startGx; x <= maxX; x += gridSize) {
        ctx.moveTo(x, minY);
        ctx.lineTo(x, maxY);
      }
      for (let y = startGy; y <= maxY; y += gridSize) {
        ctx.moveTo(minX, y);
        ctx.lineTo(maxX, y);
      }
      ctx.stroke();

      // Subtle intersection dots for futuristic depth
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      for (let x = startGx; x <= maxX; x += gridSize * 2) {
        for (let y = startGy; y <= maxY; y += gridSize * 2) {
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
      }
    }

    ctx.restore();

    // 3. Arena Boundary Glow & Warning Perimeter (including shrinking Battle Royale zone)
    const activeRadius = engine.currentArenaRadius || WORLD_RADIUS;
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.22)';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.arc(0, 0, activeRadius + 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = activeRadius < WORLD_RADIUS ? '#FB7185' : '#EF4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, activeRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 4. Render Glowing Orbs (frustum culled + sprite cached)
    for (let i = 0; i < engine.orbs.length; i++) {
      const orb = engine.orbs[i];
      if (orb.x < minX || orb.x > maxX || orb.y < minY || orb.y > maxY) continue;
      const pulse = 1 + Math.sin(orb.pulsePhase) * (orb.isSuper ? 0.16 : 0.08);
      const sprite = this.getOrbSprite(orb.color, orb.isSuper);
      const drawSize = (orb.radius * 3.1) * pulse;
      ctx.drawImage(sprite, orb.x - drawSize / 2, orb.y - drawSize / 2, drawSize, drawSize);
    }

    // 4.5 Render Special Power-Up Items
    for (let i = 0; i < engine.powerUps.length; i++) {
      const item = engine.powerUps[i];
      if (item.x < minX || item.x > maxX || item.y < minY || item.y > maxY) continue;
      this.drawPowerUpItem(ctx, item, engine.worldTime);
    }

    // 5. Render Single Player Hazards (with clear warmup telegraph)
    if (engine.mode === 'single' || engine.mode === 'ranked_single') {
      const isFrozen = engine.hasPowerUp('freeze');
      for (let i = 0; i < engine.hazards.length; i++) {
        const h = engine.hazards[i];
        if (h.x < minX || h.x > maxX || h.y < minY || h.y > maxY) continue;

        ctx.save();
        ctx.translate(h.x, h.y);
        if (h.warmupTimer > 0) {
          // Telegraph ring before arming
          const progress = 1 - h.warmupTimer / 1.8;
          ctx.strokeStyle = `rgba(245, 158, 11, ${0.4 + Math.sin(h.pulsePhase * 2) * 0.25})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, h.radius * (1.2 - progress * 0.2), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          // Active glowing plasma mine (tinted ice-blue when frozen)
          const glowR = h.radius * 1.6;
          const grad = ctx.createRadialGradient(0, 0, h.radius * 0.2, 0, 0, glowR);
          grad.addColorStop(0, isFrozen ? 'rgba(96, 165, 250, 0.75)' : 'rgba(239, 68, 68, 0.75)');
          grad.addColorStop(0.6, isFrozen ? 'rgba(147, 197, 253, 0.25)' : 'rgba(245, 158, 11, 0.25)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, glowR, 0, Math.PI * 2);
          ctx.fill();

          ctx.rotate(engine.worldTime * (isFrozen ? 0.5 : 1.6) + h.id);
          ctx.fillStyle = '#1E1B2E';
          ctx.strokeStyle = isFrozen ? '#60A5FA' : '#EF4444';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          const spikes = 6;
          for (let s = 0; s < spikes * 2; s++) {
            const rad = s % 2 === 0 ? h.radius : h.radius * 0.62;
            const a = (s * Math.PI) / spikes;
            if (s === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isFrozen ? '#BFDBFE' : '#FCA5A5';
          ctx.beginPath();
          ctx.arc(0, 0, h.radius * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 6. Determine #1 worm for crown indicator
    let leaderId: string | null = null;
    let bestScore = -1;
    for (const w of engine.worms) {
      if (w.alive && w.score > bestScore) {
        bestScore = w.score;
        leaderId = w.id;
      }
    }

    // 7. Render Worms (AI first, Player last so player stands out clearly)
    const sortedWorms = [...engine.worms].sort((a, b) => (a.isPlayer ? 1 : b.isPlayer ? -1 : 0));
    for (const worm of sortedWorms) {
      if (!worm.alive) continue;
      this.drawWorm(
        ctx,
        worm,
        worm.id === leaderId && bestScore > 20,
        engine,
        minX,
        maxX,
        minY,
        maxY
      );
    }

    // 8. Render Pooled Particles
    for (let i = 0; i < engine.particles.length; i++) {
      const p = engine.particles[i];
      if (!p.active) continue;
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 9. Render Floating Score / Kill Popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < engine.floatingTexts.length; i++) {
      const ft = engine.floatingTexts[i];
      if (!ft.active) continue;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `700 ${Math.round(14 * ft.scale)}px "Outfit", sans-serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 10. Cinematic Boost Peripheral Vignette
    if (this.boostBlend > 0.02 && trackedWorm) {
      const skin = getSkinById(trackedWorm.skinId);
      const outerR = Math.hypot(width, height) * 0.56;
      const innerR = outerR * 0.55;
      const vig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        innerR,
        width / 2,
        height / 2,
        outerR
      );
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, skin.glow);
      ctx.save();
      ctx.globalAlpha = this.boostBlend * 0.35;
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // 11. Screen-space Hit Flash (subtle red vignette on player defeat)
    if (engine.playerFlashTimer > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${engine.playerFlashTimer * 0.45})`;
      ctx.fillRect(0, 0, width, height);
    }

    // 11. Integrated Radar Minimap (only during active play or pause)
    if (showMinimap && (engine.status === 'PLAYING' || engine.status === 'PAUSED')) {
      this.drawMinimap(ctx, engine, width, height, isTouchLayout);
    }
  }

  private drawPowerUpItem(ctx: CanvasRenderingContext2D, item: PowerUpItem, worldTime: number): void {
    const cfg = POWER_UP_CONFIGS[item.type];
    const pulse = 1 + Math.sin(item.pulsePhase) * 0.1;
    const r = item.radius * pulse;
    const color =
      item.type === 'rainbow_food'
        ? `hsl(${Math.floor((worldTime * 160 + item.id * 45) % 360)}, 90%, 65%)`
        : cfg.color;

    ctx.save();
    ctx.translate(item.x, item.y);

    // Outer ambient glow
    const glowGrad = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.9);
    glowGrad.addColorStop(0, colorWithAlpha(color, 0.34));
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Rotating dashed orbital ring
    ctx.save();
    ctx.rotate(worldTime * 1.4 + item.id);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Core badge circle
    ctx.fillStyle = '#0B1222';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp Tag inside badge
    ctx.font = '800 10px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(cfg.shortTag, 0, 0.5);

    // Label below item
    ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillText(cfg.label, 1, r + 6);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(cfg.label, 0, r + 5);

    ctx.restore();
  }

  private drawWorm(
    ctx: CanvasRenderingContext2D,
    worm: WormEntity,
    isLeader: boolean,
    engine: GameEngine,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const worldTime = engine.worldTime;
    const skin = getSkinById(worm.skinId);
    const segs = worm.segments;
    if (segs.length === 0) return;

    // Quick visibility check
    let anyVisible = false;
    for (let i = 0; i < segs.length; i += 4) {
      const s = segs[i];
      if (s.x >= minX && s.x <= maxX && s.y >= minY && s.y <= maxY) {
        anyVisible = true;
        break;
      }
    }
    const head = segs[0];
    if (!anyVisible && (head.x < minX || head.x > maxX || head.y < minY || head.y > maxY)) {
      return;
    }

    const isInvisible = engine.hasWormPowerUp(worm, 'invisibility');
    const isShielded = engine.hasWormPowerUp(worm, 'shield');
    const hasMagnet = engine.hasWormPowerUp(worm, 'magnet');
    const hasFireTrail = engine.hasWormPowerUp(worm, 'fire_trail');
    const hasFreeze = engine.hasWormPowerUp(worm, 'freeze');
    const isFrozen = engine.isWormFrozen(worm);

    ctx.save();
    if (isInvisible) {
      ctx.globalAlpha = 0.28 + Math.sin(worldTime * 8) * 0.06;
    } else if (worm.spawnProtection > 0) {
      ctx.globalAlpha = 0.55 + Math.sin(worldTime * 16) * 0.2;
    }

    // Fire Trail or Boost or Freeze spine aura
    if (hasFireTrail) {
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.52)';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = worm.radius * 2.85;
      ctx.beginPath();
      ctx.moveTo(segs[0].x, segs[0].y);
      for (let i = 1; i < segs.length; i += 2) {
        ctx.lineTo(segs[i].x, segs[i].y);
      }
      ctx.stroke();
    } else if (isFrozen) {
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.42)';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = worm.radius * 2.45;
      ctx.beginPath();
      ctx.moveTo(segs[0].x, segs[0].y);
      for (let i = 1; i < segs.length; i += 2) {
        ctx.lineTo(segs[i].x, segs[i].y);
      }
      ctx.stroke();
    } else if (worm.isBoosting) {
      ctx.strokeStyle = skin.glow;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = worm.radius * 2.55;
      ctx.beginPath();
      ctx.moveTo(segs[0].x, segs[0].y);
      for (let i = 1; i < segs.length; i += 2) {
        ctx.lineTo(segs[i].x, segs[i].y);
      }
      ctx.stroke();
    }

    // Draw segments from tail to head so head overlaps cleanly
    const total = segs.length;
    for (let i = total - 1; i >= 0; i--) {
      const seg = segs[i];
      if (seg.x < minX || seg.x > maxX || seg.y < minY || seg.y > maxY) continue;

      // Taper tail smoothly on final 30%
      const tailRatio = i / total;
      const taper = tailRatio > 0.72 ? 1 - ((tailRatio - 0.72) / 0.28) * 0.45 : 1;
      const r = worm.radius * taper;

      const color = this.resolveSegmentColor(skin, i, worldTime, worm.isBoosting);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(seg.x, seg.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner highlight / scale detail on alternating segments
      if (i > 0 && i % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(seg.x, seg.y - r * 0.18, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Head details & dynamic eyes
    if (head.x >= minX && head.x <= maxX && head.y >= minY && head.y <= maxY) {
      const hr = worm.radius * 1.04;
      ctx.fillStyle = skin.primary;
      ctx.beginPath();
      ctx.arc(head.x, head.y, hr, 0, Math.PI * 2);
      ctx.fill();

      // Subtle rim highlight on player head
      if (worm.isPlayer) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(head.x, head.y, hr - 1, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Eyes positioned forward-sideways along worm.angle
      const eyeForward = hr * 0.42;
      const eyeSide = hr * 0.46;
      const eyeRadius = Math.max(3.6, hr * 0.27);
      const cosA = Math.cos(worm.angle);
      const sinA = Math.sin(worm.angle);
      const perpX = -sinA;
      const perpY = cosA;

      const lookCos = Math.cos(worm.targetAngle);
      const lookSin = Math.sin(worm.targetAngle);

      for (const side of [-1, 1]) {
        const ex = head.x + cosA * eyeForward + perpX * eyeSide * side;
        const ey = head.y + sinA * eyeForward + perpY * eyeSide * side;

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex, ey, eyeRadius, 0, Math.PI * 2);
        ctx.fill();

        const pupilOffset = eyeRadius * 0.34;
        ctx.fillStyle = '#090D16';
        ctx.beginPath();
        ctx.arc(
          ex + lookCos * pupilOffset,
          ey + lookSin * pupilOffset,
          eyeRadius * 0.56,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Leader Crown
      if (isLeader) {
        ctx.save();
        ctx.translate(head.x, head.y - hr - 18);
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.moveTo(-8, 4);
        ctx.lineTo(-9, -4);
        ctx.lineTo(-3, 0);
        ctx.lineTo(0, -7);
        ctx.lineTo(3, 0);
        ctx.lineTo(9, -4);
        ctx.lineTo(8, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Shield Energy Barrier around head
      if (isShielded) {
        ctx.save();
        ctx.translate(head.x, head.y);
        ctx.rotate(worldTime * 2.2);
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, hr + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
        ctx.beginPath();
        ctx.arc(0, 0, hr + 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Magnet Attraction Ring around head
      if (hasMagnet) {
        const wave = ((worldTime * 1.4) % 1);
        ctx.save();
        ctx.strokeStyle = `rgba(236, 72, 153, ${0.55 * (1 - wave)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(head.x, head.y, hr + 16 + wave * 36, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Freeze Frost Aura around worm wielding freeze skill
      if (hasFreeze) {
        ctx.save();
        ctx.strokeStyle = 'rgba(147, 197, 253, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(head.x, head.y, hr + 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Clean Name Tag
      ctx.font = worm.isPlayer
        ? '700 13px "Plus Jakarta Sans", sans-serif'
        : '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const labelY = head.y - hr - (isLeader ? 26 : 10);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillText(worm.name, head.x + 1, labelY + 1);
      ctx.fillStyle = worm.isPlayer ? '#A7F3D0' : 'rgba(226, 232, 240, 0.88)';
      ctx.fillText(worm.name, head.x, labelY);
    }

    ctx.restore();
  }

  private resolveSegmentColor(
    skin: WormSkin,
    index: number,
    worldTime: number,
    isBoosting: boolean
  ): string {
    if (isBoosting && index % 4 === Math.floor(worldTime * 18) % 4) {
      return skin.accent;
    }
    switch (skin.pattern) {
      case 'striped':
        return Math.floor(index / 3) % 2 === 0 ? skin.primary : skin.secondary;
      case 'cyber':
        return index % 5 === 0 ? skin.accent : index % 2 === 0 ? skin.primary : skin.secondary;
      case 'scales':
        return index % 3 === 0 ? skin.secondary : skin.primary;
      case 'plasma': {
        const wave = Math.floor(index / 2 + worldTime * 6) % 4;
        return wave === 0 ? skin.accent : wave < 3 ? skin.primary : skin.secondary;
      }
      default:
        return skin.primary;
    }
  }

  private drawMinimap(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    width: number,
    height: number,
    isTouchLayout: boolean
  ): void {
    const isSmall = width < 640;
    const radius = isSmall ? 40 : 54;
    const cx = isTouchLayout ? width / 2 : width - radius - 20;
    const cy = isTouchLayout ? height - radius - 16 : height - radius - 20;

    ctx.save();
    ctx.fillStyle = 'rgba(11, 17, 32, 0.82)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crosshair lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    const scale = (radius - 4) / WORLD_RADIUS;

    if (engine.currentArenaRadius < WORLD_RADIUS) {
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, engine.currentArenaRadius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw special power-ups as bright diamond dots on radar
    for (const item of engine.powerUps) {
      const mx = cx + item.x * scale;
      const my = cy + item.y * scale;
      ctx.fillStyle = POWER_UP_CONFIGS[item.type].color;
      ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }

    // Draw worms as crisp dots
    for (const worm of engine.worms) {
      if (!worm.alive) continue;
      const head = worm.segments[0];
      const mx = cx + head.x * scale;
      const my = cy + head.y * scale;
      if (worm.isPlayer) {
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(mx, my, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.78)';
        ctx.beginPath();
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}

export function drawWormSkinPreview(
  ctx: CanvasRenderingContext2D,
  skinId: string,
  width: number,
  height: number,
  time: number
): void {
  const skin = getSkinById(skinId);
  ctx.clearRect(0, 0, width, height);

  // Subtle dark slate preview backdrop
  ctx.fillStyle = '#0B1221';
  ctx.fillRect(0, 0, width, height);

  const count = 16;
  const startX = width - 42;
  const endX = 30;
  const centerY = height / 2;

  for (let i = count - 1; i >= 0; i--) {
    const t = i / (count - 1);
    const x = startX - t * (startX - endX);
    const y = centerY + Math.sin(time * 4 - i * 0.48) * 11;
    const taper = t > 0.7 ? 1 - ((t - 0.7) / 0.3) * 0.45 : 1;
    const r = 12 * taper;

    let color = skin.primary;
    if (skin.pattern === 'striped') {
      color = Math.floor(i / 2) % 2 === 0 ? skin.primary : skin.secondary;
    } else if (skin.pattern === 'cyber') {
      color = i % 4 === 0 ? skin.accent : i % 2 === 0 ? skin.primary : skin.secondary;
    } else if (skin.pattern === 'scales') {
      color = i % 3 === 0 ? skin.secondary : skin.primary;
    } else if (skin.pattern === 'plasma') {
      const wave = Math.floor(i / 2 + time * 4) % 3;
      color = wave === 0 ? skin.accent : wave === 1 ? skin.primary : skin.secondary;
    }

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head & eyes facing right
  const hx = startX;
  const hy = centerY + Math.sin(time * 4) * 11;
  ctx.fillStyle = skin.primary;
  ctx.beginPath();
  ctx.arc(hx, hy, 13, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    const ex = hx + 5;
    const ey = hy + side * 5.5;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(ex + 1.2, ey, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }
}
