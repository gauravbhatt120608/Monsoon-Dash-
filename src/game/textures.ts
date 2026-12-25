import * as THREE from 'three';

export interface ProceduralTextureSet {
  roadMap: THREE.CanvasTexture;
  roadRoughnessMap: THREE.CanvasTexture;
  roadBumpMap: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  buildingFacades: THREE.CanvasTexture[];
  buildingEmissives: THREE.CanvasTexture[];
  neonSigns: THREE.CanvasTexture[];
  barricadeMap: THREE.CanvasTexture;
  plateMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  rippleRingMap: THREE.CanvasTexture;
  sprayMap: THREE.CanvasTexture;
  lightPoolMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createRoadTextures(maxAnisotropy: number) {
  const w = 512;
  const h = 512;
  const rng = makeSeededRandom(101);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const c = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const r = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const b = bumpCanvas.getContext('2d')!;

  // Rich deep midnight wet asphalt
  c.fillStyle = '#0f1422';
  c.fillRect(0, 0, w, h);
  r.fillStyle = '#a8a8a8';
  r.fillRect(0, 0, w, h);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, w, h);

  // Subtle damp tire track wear bands aligned with the 3 lanes
  const laneCenters = [w * 0.22, w * 0.5, w * 0.78];
  for (const cx of laneCenters) {
    for (const offset of [-26, 26]) {
      const grad = c.createLinearGradient(cx + offset - 22, 0, cx + offset + 22, 0);
      grad.addColorStop(0, 'rgba(6, 9, 18, 0)');
      grad.addColorStop(0.5, 'rgba(4, 6, 14, 0.34)');
      grad.addColorStop(1, 'rgba(6, 9, 18, 0)');
      c.fillStyle = grad;
      c.fillRect(cx + offset - 22, 0, 44, h);

      const rGradTrack = r.createLinearGradient(cx + offset - 18, 0, cx + offset + 18, 0);
      rGradTrack.addColorStop(0, 'rgba(168,168,168,0)');
      rGradTrack.addColorStop(0.5, 'rgba(92,92,92,0.55)');
      rGradTrack.addColorStop(1, 'rgba(168,168,168,0)');
      r.fillStyle = rGradTrack;
      r.fillRect(cx + offset - 18, 0, 36, h);
    }
  }

  // Asphalt aggregate speckles
  for (let i = 0; i < 6500; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const sz = 1 + rng() * 1.8;
    const shade = 12 + Math.floor(rng() * 24);
    c.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 14})`;
    c.fillRect(x, y, sz, sz);

    const bv = 88 + Math.floor(rng() * 88);
    b.fillStyle = `rgb(${bv},${bv},${bv})`;
    b.fillRect(x, y, sz, sz);
  }

  // Glossy mirror-like rain puddles painted into color + low-roughness map
  for (let i = 0; i < 10; i++) {
    const px = 48 + rng() * (w - 96);
    const py = rng() * h;
    const rx = 26 + rng() * 54;
    const ry = 34 + rng() * 60;

    const pGrad = c.createRadialGradient(px, py, rx * 0.1, px, py, rx);
    pGrad.addColorStop(0, 'rgba(6, 14, 30, 0.85)');
    pGrad.addColorStop(0.7, 'rgba(10, 20, 42, 0.42)');
    pGrad.addColorStop(1, 'rgba(10, 20, 42, 0)');
    c.save();
    c.translate(px, py);
    c.scale(1, ry / rx);
    c.fillStyle = pGrad;
    c.beginPath();
    c.arc(0, 0, rx, 0, Math.PI * 2);
    c.fill();
    c.restore();

    const rGrad = r.createRadialGradient(px, py, rx * 0.1, px, py, rx);
    rGrad.addColorStop(0, 'rgba(10, 10, 10, 0.98)');
    rGrad.addColorStop(0.72, 'rgba(28, 28, 28, 0.68)');
    rGrad.addColorStop(1, 'rgba(168, 168, 168, 0)');
    r.save();
    r.translate(px, py);
    r.scale(1, ry / rx);
    r.fillStyle = rGrad;
    r.beginPath();
    r.arc(0, 0, rx, 0, Math.PI * 2);
    r.fill();
    r.restore();

    // Smooth bump inside puddles
    b.save();
    b.translate(px, py);
    b.scale(1, ry / rx);
    b.fillStyle = 'rgba(128,128,128,0.72)';
    b.beginPath();
    b.arc(0, 0, rx * 0.78, 0, Math.PI * 2);
    b.fill();
    b.restore();
  }

  // Painted edge shoulder lines (warm marigold/amber weathered)
  c.fillStyle = 'rgba(244, 180, 26, 0.84)';
  c.fillRect(14, 0, 8, h);
  c.fillRect(w - 22, 0, 8, h);

  // Dashed white lane dividers between lane 0|1 and lane 1|2
  const dividerXs = [w * 0.36, w * 0.64];
  for (const dx of dividerXs) {
    for (let y = 16; y < h; y += 84) {
      c.fillStyle = 'rgba(226, 232, 240, 0.82)';
      c.fillRect(dx - 4, y, 8, 44);
      c.fillStyle = 'rgba(15, 20, 34, 0.35)';
      c.fillRect(dx - 4, y + 12 + rng() * 14, 8, 3);
    }
  }

  // Subtle reflected neon colour sheen along curbs from Mumbai shopfronts
  const edgeReflectLeft = c.createLinearGradient(0, 0, w * 0.32, 0);
  edgeReflectLeft.addColorStop(0, 'rgba(255, 165, 50, 0.22)');
  edgeReflectLeft.addColorStop(1, 'rgba(255, 165, 50, 0)');
  c.fillStyle = edgeReflectLeft;
  c.fillRect(0, 0, w * 0.32, h);

  const edgeReflectRight = c.createLinearGradient(w, 0, w * 0.68, 0);
  edgeReflectRight.addColorStop(0, 'rgba(45, 212, 191, 0.2)');
  edgeReflectRight.addColorStop(1, 'rgba(45, 212, 191, 0)');
  c.fillStyle = edgeReflectRight;
  c.fillRect(w * 0.68, 0, w * 0.32, h);

  return {
    roadMap: configureTexture(colorCanvas, true, maxAnisotropy, 1, 2),
    roadRoughnessMap: configureTexture(roughCanvas, false, maxAnisotropy, 1, 2),
    roadBumpMap: configureTexture(bumpCanvas, false, maxAnisotropy, 1, 2),
  };
}

function createCurbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const stripeW = 32;
  for (let x = 0; x < 256; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#eab308' : '#1f2937';
    ctx.fillRect(x, 0, stripeW, 64);
  }
  // Rain grime overlay
  ctx.fillStyle = 'rgba(10, 14, 26, 0.22)';
  ctx.fillRect(0, 42, 256, 22);
  const tex = configureTexture(canvas, true, maxAnisotropy, 6, 1);
  return tex;
}

function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#252c3f';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(10, 14, 24, 0.65)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const rng = makeSeededRandom(303);
  for (let i = 0; i < 650; i++) {
    const shade = 30 + Math.floor(rng() * 28);
    ctx.fillStyle = `rgba(${shade}, ${shade + 5}, ${shade + 16}, 0.5)`;
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  return configureTexture(canvas, true, maxAnisotropy, 2, 8);
}

function createBuildingFacadePair(seed: number, wallHex: string, maxAnisotropy: number) {
  const w = 256;
  const h = 512;
  const rng = makeSeededRandom(seed);

  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const c = albedo.getContext('2d')!;

  const emissive = document.createElement('canvas');
  emissive.width = w;
  emissive.height = h;
  const e = emissive.getContext('2d')!;

  c.fillStyle = wallHex;
  c.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);

  // Horizontal cornice / floor slabs
  const floors = 7;
  const floorH = Math.floor((h - 90) / floors);
  for (let f = 0; f < floors; f++) {
    const y = f * floorH + 14;
    c.fillStyle = 'rgba(0, 0, 0, 0.25)';
    c.fillRect(0, y + floorH - 8, w, 6);
    c.fillStyle = 'rgba(255, 255, 255, 0.05)';
    c.fillRect(0, y + floorH - 12, w, 4);

    // 4 windows per floor
    for (let col = 0; col < 4; col++) {
      const wx = 18 + col * 58;
      const wy = y + 6;
      const ww = 34;
      const wh = floorH - 22;

      // Window recess frame
      c.fillStyle = '#0d1322';
      c.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      const litRoll = rng();
      if (litRoll < 0.36) {
        // Warm golden Mumbai flat interior
        const warmColor =
          litRoll < 0.14 ? '#ffd07d' : litRoll < 0.28 ? '#f59e0b' : '#7dd3fc';
        c.fillStyle = warmColor;
        c.fillRect(wx, wy, ww, wh);
        e.fillStyle = warmColor;
        e.fillRect(wx, wy, ww, wh);
        // Curtain / mullion silhouette
        e.fillStyle = 'rgba(15, 20, 35, 0.55)';
        e.fillRect(wx + ww * 0.48, wy, 2, wh);
        e.fillRect(wx, wy + wh * 0.55, ww, 2);
      } else {
        c.fillStyle = '#182238';
        c.fillRect(wx, wy, ww, wh);
      }

      // Occasional metal AC box below window
      if (rng() < 0.22) {
        c.fillStyle = '#334155';
        c.fillRect(wx + ww - 14, wy + wh + 3, 14, 9);
      }
    }
  }

  // Monsoon vertical rain streaks along concrete
  for (let i = 0; i < 18; i++) {
    const sx = rng() * w;
    c.fillStyle = 'rgba(5, 8, 18, 0.18)';
    c.fillRect(sx, 0, 3 + rng() * 6, h);
  }

  // Ground floor shuttered storefront bay
  c.fillStyle = '#131a2b';
  c.fillRect(0, h - 86, w, 86);
  c.fillStyle = '#28334d';
  for (let x = 14; x < w - 14; x += 116) {
    c.fillRect(x, h - 72, 102, 70);
    // Horizontal rolling shutter lines
    c.fillStyle = 'rgba(0,0,0,0.45)';
    for (let sy = h - 68; sy < h; sy += 6) {
      c.fillRect(x, sy, 102, 2);
    }
    if (rng() < 0.42) {
      // Cozy recessed midnight shop glow with vertical mullions
      e.fillStyle = rng() < 0.5 ? '#b45309' : '#0f766e';
      e.fillRect(x + 12, h - 58, 78, 42);
      e.fillStyle = 'rgba(8, 12, 24, 0.68)';
      e.fillRect(x + 36, h - 58, 4, 42);
      e.fillRect(x + 62, h - 58, 4, 42);
      e.fillRect(x + 12, h - 38, 78, 3);
    }
    c.fillStyle = '#28334d';
  }

  return {
    albedo: configureTexture(albedo, true, maxAnisotropy, 1, 1),
    emissive: configureTexture(emissive, true, maxAnisotropy, 1, 1),
  };
}

function createNeonSignTexture(
  title: string,
  subtitle: string,
  borderColor: string,
  bgColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);

  // Outer glowing border
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 120);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 54px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = borderColor;
  ctx.shadowBlur = 18;
  ctx.fillText(title, 256, 68);

  ctx.shadowBlur = 10;
  ctx.fillStyle = borderColor;
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createBarricadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = '#111827';
  for (let x = -128; x < 640; x += 72) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 36, 0);
    ctx.lineTo(x - 24, 128);
    ctx.lineTo(x - 60, 128);
    ctx.closePath();
    ctx.fill();
  }

  // Center label badge
  ctx.fillStyle = '#111827';
  ctx.fillRect(156, 36, 200, 56);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.strokeRect(156, 36, 200, 56);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 28px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MCGM WORK', 256, 64);

  return configureTexture(canvas, true, maxAnisotropy, 1, 1);
}

function createPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = '#111827';
  ctx.font = '700 36px "Chakra Petch", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MH 01 AR', 128, 42);
  return configureTexture(canvas, true, maxAnisotropy, 1, 1);
}

function createRadialTexture(
  stops: Array<[number, string]>,
  size = 128,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) {
    g.addColorStop(offset, color);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRippleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(64, 64, 34, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const road = createRoadTextures(maxAnisotropy);
  const curbMap = createCurbTexture(maxAnisotropy);
  const sidewalkMap = createSidewalkTexture(maxAnisotropy);

  const facadePairs = [
    createBuildingFacadePair(11, '#2a324b', maxAnisotropy),
    createBuildingFacadePair(29, '#332d45', maxAnisotropy),
    createBuildingFacadePair(47, '#223544', maxAnisotropy),
    createBuildingFacadePair(73, '#3b2e3c', maxAnisotropy),
  ];

  const signSpecs: Array<[string, string, string, string]> = [
    ['CHAI POINT', 'CUTTING · HOT 24H', '#fbbf24', '#261408'],
    ['VADA PAV', 'DADAR SPECIAL', '#fb7185', '#2a0b15'],
    ['AUTO WORKS', 'METERS & TYRES', '#34d399', '#072219'],
    ['SEA VIEW', 'MARINE HOTEL', '#38bdf8', '#081b2e'],
    ['MASALA DOSA', 'SOUTH CORNER', '#f97316', '#281207'],
    ['NIGHT PHARMA', 'OPEN ALL NIGHT', '#2dd4bf', '#082423'],
    ['METRO BAKERY', 'IRANI CAFE', '#facc15', '#251d07'],
    ['ROYAL PAAN', 'COLABA EXPRESS', '#e879f9', '#25092b'],
  ];

  const neonSigns = signSpecs.map(([title, sub, border, bg]) =>
    createNeonSignTexture(title, sub, border, bg, maxAnisotropy),
  );

  const barricadeMap = createBarricadeTexture(maxAnisotropy);
  const plateMap = createPlateTexture(maxAnisotropy);
  const contactShadowMap = createRadialTexture([
    [0, 'rgba(0, 0, 0, 0.72)'],
    [0.55, 'rgba(0, 0, 0, 0.34)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ]);
  const rippleRingMap = createRippleTexture();
  const sprayMap = createRadialTexture([
    [0, 'rgba(224, 242, 254, 0.9)'],
    [0.5, 'rgba(186, 230, 253, 0.45)'],
    [1, 'rgba(186, 230, 253, 0)'],
  ]);
  const lightPoolMap = createRadialTexture([
    [0, 'rgba(255, 210, 120, 0.75)'],
    [0.45, 'rgba(251, 191, 36, 0.25)'],
    [1, 'rgba(251, 191, 36, 0)'],
  ]);

  const allTextures: THREE.Texture[] = [
    road.roadMap,
    road.roadRoughnessMap,
    road.roadBumpMap,
    curbMap,
    sidewalkMap,
    ...facadePairs.map((f) => f.albedo),
    ...facadePairs.map((f) => f.emissive),
    ...neonSigns,
    barricadeMap,
    plateMap,
    contactShadowMap,
    rippleRingMap,
    sprayMap,
    lightPoolMap,
  ];

  return {
    roadMap: road.roadMap,
    roadRoughnessMap: road.roadRoughnessMap,
    roadBumpMap: road.roadBumpMap,
    curbMap,
    sidewalkMap,
    buildingFacades: facadePairs.map((f) => f.albedo),
    buildingEmissives: facadePairs.map((f) => f.emissive),
    neonSigns,
    barricadeMap,
    plateMap,
    contactShadowMap,
    rippleRingMap,
    sprayMap,
    lightPoolMap,
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}
