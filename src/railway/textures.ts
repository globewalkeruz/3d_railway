import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
  } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb !== false ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (options.repeatX || options.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = options.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  ballastMap: THREE.CanvasTexture;
  ballastBump: THREE.CanvasTexture;
  terrainMap: THREE.CanvasTexture;
  concourseFloorMap: THREE.CanvasTexture;
  platformDeckMap: THREE.CanvasTexture;
  timetableBoardMap: THREE.CanvasTexture;
  suburbanRouteBoardMap: THREE.CanvasTexture;
  centralSignMap: THREE.CanvasTexture;
  suburbanSignMap: THREE.CanvasTexture;
  trainLedSignMap: THREE.CanvasTexture;
  ds1MonitorMap: THREE.CanvasTexture;
  svnCabinetFaceMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(maxAnisotropy, 8);
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Crushed granite railway ballast (albedo + bump)
  const ballastCanvas = document.createElement('canvas');
  ballastCanvas.width = 256;
  ballastCanvas.height = 256;
  const bCtx = ballastCanvas.getContext('2d')!;
  bCtx.fillStyle = '#5e5b55';
  bCtx.fillRect(0, 0, 256, 256);

  const ballastBumpCanvas = document.createElement('canvas');
  ballastBumpCanvas.width = 256;
  ballastBumpCanvas.height = 256;
  const bbCtx = ballastBumpCanvas.getContext('2d')!;
  bbCtx.fillStyle = '#707070';
  bbCtx.fillRect(0, 0, 256, 256);

  const randB = seededRand(42);
  for (let i = 0; i < 1900; i++) {
    const x = randB() * 256;
    const y = randB() * 256;
    const r = 1.6 + randB() * 4.4;
    const tone = Math.floor(72 + randB() * 78);
    const warm = Math.floor(randB() * 14);
    bCtx.fillStyle = `rgb(${tone + warm}, ${tone + Math.floor(warm * 0.6)}, ${tone})`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, r, r * (0.55 + randB() * 0.45), randB() * Math.PI, 0, Math.PI * 2);
    bCtx.fill();

    const h = Math.floor(80 + randB() * 165);
    bbCtx.fillStyle = `rgb(${h},${h},${h})`;
    bbCtx.beginPath();
    bbCtx.ellipse(x, y, r * 0.85, r * 0.6, randB() * Math.PI, 0, Math.PI * 2);
    bbCtx.fill();
  }

  const ballastMap = track(
    finalizeTexture(ballastCanvas, { srgb: true, repeatX: 60, repeatY: 2, anisotropy: aniso }),
  );
  const ballastBump = track(
    finalizeTexture(ballastBumpCanvas, { srgb: false, repeatX: 60, repeatY: 2, anisotropy: aniso }),
  );

  // 2. Natural steppe / parklands terrain texture
  const terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = 512;
  terrainCanvas.height = 512;
  const tCtx = terrainCanvas.getContext('2d')!;
  tCtx.fillStyle = '#5c724c';
  tCtx.fillRect(0, 0, 512, 512);
  const randT = seededRand(101);
  for (let i = 0; i < 3200; i++) {
    const x = randT() * 512;
    const y = randT() * 512;
    const r = 3 + randT() * 18;
    const pick = randT();
    tCtx.fillStyle =
      pick < 0.35
        ? 'rgba(79, 102, 62, 0.28)'
        : pick < 0.7
          ? 'rgba(116, 126, 82, 0.22)'
          : 'rgba(62, 82, 50, 0.25)';
    tCtx.beginPath();
    tCtx.arc(x, y, r, 0, Math.PI * 2);
    tCtx.fill();
  }
  const terrainMap = track(
    finalizeTexture(terrainCanvas, { srgb: true, repeatX: 18, repeatY: 18, anisotropy: aniso }),
  );

  // 3. Concourse polished travertine-granite floor tile
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fCtx = floorCanvas.getContext('2d')!;
  fCtx.fillStyle = '#b9b0a1';
  fCtx.fillRect(0, 0, 512, 512);
  const tile = 64;
  const randF = seededRand(202);
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      const alt = (gx + gy) % 2 === 0 ? 0 : -14;
      const shade = 186 + alt + Math.floor(randF() * 14);
      fCtx.fillStyle = `rgb(${shade}, ${shade - 6}, ${shade - 15})`;
      fCtx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
    }
  }
  fCtx.strokeStyle = 'rgba(72, 68, 60, 0.42)';
  fCtx.lineWidth = 2;
  for (let g = 0; g <= 512; g += tile) {
    fCtx.beginPath();
    fCtx.moveTo(g, 0);
    fCtx.lineTo(g, 512);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(0, g);
    fCtx.lineTo(512, g);
    fCtx.stroke();
  }
  // Subtle geometric architectural inlay band
  fCtx.fillStyle = 'rgba(54, 64, 76, 0.24)';
  fCtx.fillRect(0, 244, 512, 24);
  const concourseFloorMap = track(
    finalizeTexture(floorCanvas, { srgb: true, repeatX: 10, repeatY: 4, anisotropy: aniso }),
  );

  // 4. Platform concrete deck texture
  const platCanvas = document.createElement('canvas');
  platCanvas.width = 256;
  platCanvas.height = 256;
  const pCtx = platCanvas.getContext('2d')!;
  pCtx.fillStyle = '#b9bcc0';
  pCtx.fillRect(0, 0, 256, 256);
  const randP = seededRand(303);
  for (let i = 0; i < 650; i++) {
    const shade = 165 + Math.floor(randP() * 35);
    pCtx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    pCtx.fillRect(randP() * 256, randP() * 256, 4 + randP() * 12, 4 + randP() * 12);
  }
  pCtx.strokeStyle = 'rgba(80,85,92,0.28)';
  pCtx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    pCtx.beginPath();
    pCtx.moveTo(i, 0);
    pCtx.lineTo(i, 256);
    pCtx.stroke();
    pCtx.beginPath();
    pCtx.moveTo(0, i);
    pCtx.lineTo(256, i);
    pCtx.stroke();
  }
  const platformDeckMap = track(
    finalizeTexture(platCanvas, { srgb: true, repeatX: 22, repeatY: 3, anisotropy: aniso }),
  );

  // 5. Central Station Departure / Arrival LED Board
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 512;
  const bdCtx = boardCanvas.getContext('2d')!;
  bdCtx.fillStyle = '#0c1520';
  bdCtx.fillRect(0, 0, 1024, 512);
  bdCtx.fillStyle = '#142436';
  bdCtx.fillRect(0, 0, 1024, 86);
  bdCtx.fillStyle = '#dc2626';
  bdCtx.fillRect(0, 82, 1024, 6);

  bdCtx.fillStyle = '#f8fafc';
  bdCtx.font = 'bold 34px sans-serif';
  bdCtx.fillText('TOSHKENT MARKAZIY  ·  DEPARTURES', 36, 56);
  bdCtx.fillStyle = '#38bdf8';
  bdCtx.font = 'bold 26px monospace';
  bdCtx.fillText('1520 mm · 25 kV AC', 735, 54);

  const rows = [
    ['EP3D-0137', 'CHILONZOR DEPOT', 'PLAT 1', 'BOARDING', '#22c55e'],
    ['EP3D-0152', 'EXPRESS LOOP', 'PLAT 2', 'ON TIME', '#38bdf8'],
    ['EP3D-0153', 'BEKOBOD REGIONAL', 'PLAT 1', '14:25', '#f59e0b'],
    ['EP3D-0137', 'SERGELI COMMUTER', 'PLAT 1', '14:48', '#e2e8f0'],
    ['EP3D-0152', 'YANGIYOL EXPRESS', 'PLAT 2', '15:10', '#e2e8f0'],
  ];
  rows.forEach((row, i) => {
    const y = 152 + i * 68;
    bdCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
    bdCtx.fillRect(24, y - 42, 976, 56);
    bdCtx.fillStyle = '#f8fafc';
    bdCtx.font = 'bold 28px monospace';
    bdCtx.fillText(row[0], 42, y - 4);
    bdCtx.font = '600 28px sans-serif';
    bdCtx.fillText(row[1], 240, y - 4);
    bdCtx.fillStyle = '#94a3b8';
    bdCtx.font = 'bold 26px monospace';
    bdCtx.fillText(row[2], 620, y - 4);
    bdCtx.fillStyle = row[4];
    bdCtx.fillText(row[3], 780, y - 4);
  });
  const timetableBoardMap = track(finalizeTexture(boardCanvas, { srgb: true, anisotropy: aniso }));

  // 6. Suburban Depot Route & SVN Telemetry Board
  const subBoard = document.createElement('canvas');
  subBoard.width = 1024;
  subBoard.height = 512;
  const sbCtx = subBoard.getContext('2d')!;
  sbCtx.fillStyle = '#0f1722';
  sbCtx.fillRect(0, 0, 1024, 512);
  sbCtx.fillStyle = '#1c2b3a';
  sbCtx.fillRect(0, 0, 1024, 84);
  sbCtx.fillStyle = '#0ea5e9';
  sbCtx.fillRect(0, 80, 1024, 5);
  sbCtx.fillStyle = '#f8fafc';
  sbCtx.font = 'bold 32px sans-serif';
  sbCtx.fillText('CHILONZOR DEPOT  ·  SVN DISPATCH & ROUTE MAP', 34, 54);

  // Stylized oval loop diagram
  sbCtx.strokeStyle = '#dc2626';
  sbCtx.lineWidth = 10;
  sbCtx.beginPath();
  sbCtx.roundRect(120, 150, 784, 210, 105);
  sbCtx.stroke();

  sbCtx.strokeStyle = '#38bdf8';
  sbCtx.lineWidth = 5;
  sbCtx.beginPath();
  sbCtx.roundRect(140, 170, 744, 170, 85);
  sbCtx.stroke();

  // Station markers
  sbCtx.fillStyle = '#ffffff';
  sbCtx.beginPath();
  sbCtx.arc(512, 150, 16, 0, Math.PI * 2);
  sbCtx.fill();
  sbCtx.beginPath();
  sbCtx.arc(512, 360, 16, 0, Math.PI * 2);
  sbCtx.fill();

  sbCtx.fillStyle = '#f8fafc';
  sbCtx.font = 'bold 26px sans-serif';
  sbCtx.fillText('CHILONZOR DEPOT (HERE)', 355, 126);
  sbCtx.fillText('TOSHKENT MARKAZIY HUB', 355, 412);
  sbCtx.fillStyle = '#94a3b8';
  sbCtx.font = '22px monospace';
  sbCtx.fillText('SVN PIPELINE: ONBOARD NVR -> EXPORT -> AI COUNT -> DISPATCH SERVER', 84, 472);
  const suburbanRouteBoardMap = track(finalizeTexture(subBoard, { srgb: true, anisotropy: aniso }));

  // 7. Station Nameplates
  const makeStationSign = (title: string, subtitle: string, accent: string) => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#121d2b';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 1024, 18);
    ctx.fillRect(0, 238, 1024, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 68px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 512, 132);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 32px monospace';
    ctx.fillText(subtitle, 512, 194);
    return track(finalizeTexture(c, { srgb: true, anisotropy: aniso }));
  };

  const centralSignMap = makeStationSign('TOSHKENT MARKAZIY', 'PLATFORM 1  ·  EP3D BROAD GAUGE 1520 mm', '#dc2626');
  const suburbanSignMap = makeStationSign('CHILONZOR DEPOT', 'SUBURBAN TERMINAL  ·  SVN DISPATCH', '#0284c7');

  // 8. Train Head LED Matrix Display
  const ledCanvas = document.createElement('canvas');
  ledCanvas.width = 512;
  ledCanvas.height = 128;
  const lCtx = ledCanvas.getContext('2d')!;
  lCtx.fillStyle = '#080c10';
  lCtx.fillRect(0, 0, 512, 128);
  lCtx.fillStyle = '#f59e0b';
  lCtx.font = 'bold 54px monospace';
  lCtx.textAlign = 'center';
  lCtx.fillText('ЭП3Д-0137', 256, 82);
  const trainLedSignMap = track(finalizeTexture(ledCanvas, { srgb: true, anisotropy: aniso }));

  // 9. Assistant Driver ДС-1 CCTV Display (КЖИС.469535.035-06)
  const dsCanvas = document.createElement('canvas');
  dsCanvas.width = 512;
  dsCanvas.height = 384;
  const dCtx = dsCanvas.getContext('2d')!;
  dCtx.fillStyle = '#09131c';
  dCtx.fillRect(0, 0, 512, 384);
  dCtx.strokeStyle = '#38bdf8';
  dCtx.lineWidth = 4;
  dCtx.strokeRect(8, 8, 496, 368);
  dCtx.beginPath();
  dCtx.moveTo(256, 8);
  dCtx.lineTo(256, 376);
  dCtx.moveTo(8, 192);
  dCtx.lineTo(504, 192);
  dCtx.stroke();
  const camLabels = ['CAM 082 · VESTIBULE 1', 'CAM 083 · SALOON', 'CAM 082 · VESTIBULE 2', 'CAM 081 · FORWARD'];
  camLabels.forEach((lbl, idx) => {
    const cx = (idx % 2) * 248 + 20;
    const cy = Math.floor(idx / 2) * 184 + 34;
    dCtx.fillStyle = '#0e2233';
    dCtx.fillRect(cx, cy + 12, 224, 130);
    dCtx.fillStyle = '#38bdf8';
    dCtx.font = 'bold 16px monospace';
    dCtx.fillText(lbl, cx + 6, cy + 6);
    dCtx.fillStyle = '#22c55e';
    dCtx.fillText('SVN COUNT: ACTIVE', cx + 10, cy + 128);
  });
  const ds1MonitorMap = track(finalizeTexture(dsCanvas, { srgb: true, anisotropy: aniso }));

  // 10. SVN Cabinet Faceplate (Drawing 1.3.2.13 — Шкаф СВН)
  const svnCanvas = document.createElement('canvas');
  svnCanvas.width = 256;
  svnCanvas.height = 512;
  const sCtx = svnCanvas.getContext('2d')!;
  sCtx.fillStyle = '#26303c';
  sCtx.fillRect(0, 0, 256, 512);
  sCtx.strokeStyle = '#64748b';
  sCtx.lineWidth = 6;
  sCtx.strokeRect(8, 8, 240, 496);
  const rackUnits = [
    { y: 24, h: 92, label: 'NVR ТТСК.465000.047', color: '#1e293b', led: '#22c55e' },
    { y: 130, h: 52, label: 'SW ТТСК.465000.019', color: '#0f172a', led: '#38bdf8' },
    { y: 196, h: 52, label: 'PoE ТТСК.465000.053', color: '#0f172a', led: '#38bdf8' },
    { y: 262, h: 56, label: 'PSU ТТСК.560000.016', color: '#334155', led: '#f59e0b' },
    { y: 332, h: 48, label: 'ABB S201M-B6UC', color: '#cbd5e1', led: '#dc2626', darkText: true },
    { y: 396, h: 86, label: 'LTE ICOMERA', color: '#1e293b', led: '#22c55e' },
  ];
  rackUnits.forEach((u) => {
    sCtx.fillStyle = u.color;
    sCtx.fillRect(22, u.y, 212, u.h);
    sCtx.fillStyle = u.led;
    sCtx.fillRect(204, u.y + 14, 14, 14);
    sCtx.fillStyle = u.darkText ? '#0f172a' : '#e2e8f0';
    sCtx.font = 'bold 14px monospace';
    sCtx.fillText(u.label, 30, u.y + u.h * 0.58);
  });
  const svnCabinetFaceMap = track(finalizeTexture(svnCanvas, { srgb: true, anisotropy: aniso }));

  // 11. Soft Radial Contact Shadow
  const shadCanvas = document.createElement('canvas');
  shadCanvas.width = 128;
  shadCanvas.height = 128;
  const shCtx = shadCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 10, 16, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 10, 16, 0.35)');
  grad.addColorStop(1, 'rgba(6, 10, 16, 0.0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = track(finalizeTexture(shadCanvas, { srgb: true, anisotropy: 1 }));

  return {
    ballastMap,
    ballastBump,
    terrainMap,
    concourseFloorMap,
    platformDeckMap,
    timetableBoardMap,
    suburbanRouteBoardMap,
    centralSignMap,
    suburbanSignMap,
    trainLedSignMap,
    ds1MonitorMap,
    svnCabinetFaceMap,
    contactShadowMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
