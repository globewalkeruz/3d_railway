import * as THREE from 'three';
import type { RailwayMaterialLibrary } from './materials';
import { MAIN_TRACK_CONFIG } from './trackMath';

const PLATFORM_TOP_Y = MAIN_TRACK_CONFIG.railTopY + 1.12; // 1.64m world Y -> flush with EP3D vestibule floor!

/**
 * Builds Station 1: TOSHKENT MARKAZIY (Central Hub Terminal)
 * Positioned along the South Straight (z = +44 track center, platform edge at z = +45.82 -> +53.6,
 * grand vaulted concourse hall interior from z = +53.6 -> +68.5).
 * Designed for unobstructed exterior viewing AND smooth interior walkthroughs!
 */
export function buildCentralStation(mats: RailwayMaterialLibrary): THREE.Group {
  const station = new THREE.Group();
  const trackZ = MAIN_TRACK_CONFIG.curveRadiusM; // +44
  const platEdgeZ = trackZ + 1.84; // Flush 10cm clearance from 3.48m car body (half-width 1.74)
  const platDepth = 7.8;
  const platLength = 108;
  const platMidZ = platEdgeZ + platDepth * 0.5;

  // 1. Concrete High-Level Platform Deck & Foundation Skirt
  const platBase = new THREE.Mesh(
    new THREE.BoxGeometry(platLength, PLATFORM_TOP_Y, platDepth),
    mats.travertineStone,
  );
  platBase.position.set(0, PLATFORM_TOP_Y * 0.5, platMidZ);
  platBase.receiveShadow = true;
  platBase.castShadow = true;
  station.add(platBase);

  const platTop = new THREE.Mesh(
    new THREE.BoxGeometry(platLength, 0.06, platDepth),
    mats.platformDeck,
  );
  platTop.position.set(0, PLATFORM_TOP_Y + 0.02, platMidZ);
  platTop.receiveShadow = true;
  station.add(platTop);

  // Yellow tactile safety line along platform edge
  const tactile = new THREE.Mesh(
    new THREE.BoxGeometry(platLength - 1, 0.025, 0.34),
    mats.tactileYellow,
  );
  tactile.position.set(0, PLATFORM_TOP_Y + 0.055, platEdgeZ + 0.55);
  station.add(tactile);

  // 2. Grand Concourse Interior Hall (z = platEdgeZ + platDepth .. +15.2m deeper, x = -34 .. +34)
  const hallW = 68;
  const hallD = 15.2;
  const hallStartZ = platEdgeZ + platDepth;
  const hallMidZ = hallStartZ + hallD * 0.5;
  const hallBackZ = hallStartZ + hallD;

  const hallFloorBase = new THREE.Mesh(
    new THREE.BoxGeometry(hallW, PLATFORM_TOP_Y, hallD),
    mats.travertineStone,
  );
  hallFloorBase.position.set(0, PLATFORM_TOP_Y * 0.5, hallMidZ);
  hallFloorBase.receiveShadow = true;
  station.add(hallFloorBase);

  const hallTileFloor = new THREE.Mesh(
    new THREE.BoxGeometry(hallW - 0.2, 0.06, hallD - 0.2),
    mats.concourseFloor,
  );
  hallTileFloor.position.set(0, PLATFORM_TOP_Y + 0.03, hallMidZ);
  hallTileFloor.receiveShadow = true;
  station.add(hallTileFloor);

  // Exterior arrival stairs on South entrance
  for (let s = 0; s < 5; s++) {
    const stepH = PLATFORM_TOP_Y * (1 - (s + 1) / 6);
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(16, stepH, 0.55),
      mats.travertineStone,
    );
    step.position.set(0, stepH * 0.5, hallBackZ + 0.3 + s * 0.55);
    station.add(step);
  }

  // 3. Rhythmic Vaulted Steel-and-Glass Skylight Trusses spanning Concourse + Platform!
  const archSpanZ = platDepth + hallD - 0.8;
  const archCenterZ = platEdgeZ + archSpanZ * 0.5 + 0.2;
  const archSpringY = PLATFORM_TOP_Y + 5.6;
  const archRise = 3.8;

  const ribCount = 9;
  const ribSpanX = 64;
  for (let i = 0; i < ribCount; i++) {
    const rx = -ribSpanX * 0.5 + (i / (ribCount - 1)) * ribSpanX;

    // Platform-side & Concourse-side architectural travertine-clad steel columns
    for (const cz of [platEdgeZ + 5.8, hallBackZ - 0.45]) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, archSpringY - PLATFORM_TOP_Y, 0.68),
        mats.travertineStone,
      );
      col.position.set(rx, PLATFORM_TOP_Y + (archSpringY - PLATFORM_TOP_Y) * 0.5, cz);
      col.castShadow = true;
      col.receiveShadow = true;
      station.add(col);

      // Dark steel capital bracket
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.32, 0.86),
        mats.stationSteelDark,
      );
      cap.position.set(rx, archSpringY, cz);
      station.add(cap);
    }

    // Curved arched truss rib via TubeGeometry
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rx, archSpringY - 0.1, platEdgeZ - 0.4),
      new THREE.Vector3(rx, archSpringY + archRise * 0.68, platEdgeZ + archSpanZ * 0.25),
      new THREE.Vector3(rx, archSpringY + archRise, archCenterZ),
      new THREE.Vector3(rx, archSpringY + archRise * 0.68, platEdgeZ + archSpanZ * 0.75),
      new THREE.Vector3(rx, archSpringY - 0.1, hallBackZ + 0.4),
    ]);
    const ribGeo = new THREE.TubeGeometry(archCurve, 20, 0.2, 8, false);
    const ribMesh = new THREE.Mesh(ribGeo, mats.stationSteelDark);
    ribMesh.castShadow = true;
    station.add(ribMesh);
  }

  // Longitudinal steel purlins + warm illuminated ceiling light strips
  const purlinOffsets = [
    { z: platEdgeZ + 1.2, y: archSpringY + 1.1 },
    { z: platEdgeZ + 5.6, y: archSpringY + 2.75 },
    { z: archCenterZ, y: archSpringY + archRise + 0.05 },
    { z: hallBackZ - 5.2, y: archSpringY + 2.75 },
    { z: hallBackZ - 1.0, y: archSpringY + 1.1 },
  ];
  for (const p of purlinOffsets) {
    const purlin = new THREE.Mesh(
      new THREE.BoxGeometry(ribSpanX + 3, 0.22, 0.24),
      mats.stationSteelDark,
    );
    purlin.position.set(0, p.y, p.z);
    station.add(purlin);

    // Warm architectural LED strip along underside of central purlins
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(ribSpanX - 2, 0.06, 0.14),
      mats.stationLightStrip,
    );
    led.position.set(0, p.y - 0.13, p.z);
    station.add(led);
  }

  // Vaulted Translucent Skylight Canopy Shell + Cedar Acoustic Soffit Wings
  const glassCanopyLeft = new THREE.Mesh(
    new THREE.BoxGeometry(ribSpanX + 3, 0.09, archSpanZ * 0.44),
    mats.stationGlass,
  );
  glassCanopyLeft.position.set(0, archSpringY + archRise * 0.76, archCenterZ - archSpanZ * 0.2);
  glassCanopyLeft.rotation.x = -0.34;
  station.add(glassCanopyLeft);

  const glassCanopyRight = new THREE.Mesh(
    new THREE.BoxGeometry(ribSpanX + 3, 0.09, archSpanZ * 0.44),
    mats.stationGlass,
  );
  glassCanopyRight.position.set(0, archSpringY + archRise * 0.76, archCenterZ + archSpanZ * 0.2);
  glassCanopyRight.rotation.x = 0.34;
  station.add(glassCanopyRight);

  // Extended platform wing canopies beyond the central concourse hall (x = ±34 .. ±52)
  for (const side of [-1, 1]) {
    const wingX = side * 43;
    const wingRoof = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.22, 6.4),
      mats.stationSteelDark,
    );
    wingRoof.position.set(wingX, PLATFORM_TOP_Y + 4.8, platMidZ);
    wingRoof.castShadow = true;
    station.add(wingRoof);

    const wingSoffit = new THREE.Mesh(
      new THREE.BoxGeometry(17.4, 0.06, 5.8),
      mats.cedarWood,
    );
    wingSoffit.position.set(wingX, PLATFORM_TOP_Y + 4.67, platMidZ);
    station.add(wingSoffit);

    for (const px of [-5, 5]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 4.7, 10),
        mats.stationSteelDark,
      );
      post.position.set(wingX + px, PLATFORM_TOP_Y + 2.35, platMidZ + 0.5);
      station.add(post);
    }
  }

  // South Concourse Glazed Facade (leaving a wide grand open central entrance bay!)
  for (const side of [-1, 1]) {
    const wallX = side * 21;
    const glassWall = new THREE.Mesh(
      new THREE.BoxGeometry(26, archSpringY - PLATFORM_TOP_Y, 0.14),
      mats.stationGlass,
    );
    glassWall.position.set(wallX, PLATFORM_TOP_Y + (archSpringY - PLATFORM_TOP_Y) * 0.5, hallBackZ - 0.1);
    station.add(glassWall);
  }

  // 4. INTERIOR ARCHITECTURE & PASSENGER AMENITIES (Visible in Concourse Interior Tour!)

  // A. Ticket Office Pavilion (East Concourse Interior)
  const ticketGroup = new THREE.Group();
  ticketGroup.position.set(16, PLATFORM_TOP_Y + 0.05, hallMidZ + 1.8);
  const ticketBase = new THREE.Mesh(
    new THREE.BoxGeometry(12, 1.15, 3.6),
    mats.travertineStone,
  );
  ticketBase.position.y = 0.575;
  ticketGroup.add(ticketBase);

  const ticketCounter = new THREE.Mesh(
    new THREE.BoxGeometry(12.3, 0.12, 3.9),
    mats.cedarWood,
  );
  ticketCounter.position.y = 1.18;
  ticketGroup.add(ticketCounter);

  const ticketGlass = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 1.8, 0.12),
    mats.stationGlass,
  );
  ticketGlass.position.set(0, 2.1, -1.55);
  ticketGroup.add(ticketGlass);

  const ticketHeader = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 0.55, 3.8),
    mats.stationSteelDark,
  );
  ticketHeader.position.y = 3.25;
  ticketGroup.add(ticketHeader);

  const ticketGlow = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.08, 0.35),
    mats.stationLightStrip,
  );
  ticketGlow.position.set(0, 2.95, -1.35);
  ticketGroup.add(ticketGlow);
  station.add(ticketGroup);

  // B. Giant Glowing Departure / Arrival Timetable Wall (Center-North Interior Anchor)
  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 4.9, 0.36),
    mats.stationSteelDark,
  );
  boardFrame.position.set(14, PLATFORM_TOP_Y + 3.4, hallStartZ - 0.4);
  station.add(boardFrame);

  const boardFaceFront = new THREE.Mesh(
    new THREE.PlaneGeometry(9.1, 4.45),
    mats.timetableBoard,
  );
  boardFaceFront.position.set(14, PLATFORM_TOP_Y + 3.4, hallStartZ - 0.2);
  station.add(boardFaceFront);

  const boardFaceBack = new THREE.Mesh(
    new THREE.PlaneGeometry(9.1, 4.45),
    mats.timetableBoard,
  );
  boardFaceBack.position.set(14, PLATFORM_TOP_Y + 3.4, hallStartZ - 0.6);
  boardFaceBack.rotation.y = Math.PI;
  station.add(boardFaceBack);

  // C. Automated Fare Turnstile Gate Array (separating Concourse Hall from Platform 1)
  for (let t = 0; t < 7; t++) {
    const tx = -12 + t * 2.1;
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.02, 1.48),
      mats.trainSteelBrushed,
    );
    pillar.position.set(tx, PLATFORM_TOP_Y + 0.54, hallStartZ);
    station.add(pillar);

    const statusCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.06, 0.35),
      mats.trainDoorWarningIdle,
    );
    statusCap.position.set(tx, PLATFORM_TOP_Y + 1.06, hallStartZ);
    station.add(statusCap);
  }

  // D. Architectural Timber & Steel Waiting Benches (Inside Concourse & Along Platform)
  const buildBench = (bx: number, bz: number, rotY = 0) => {
    const bench = new THREE.Group();
    bench.position.set(bx, PLATFORM_TOP_Y + 0.05, bz);
    bench.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.72), mats.cedarWood);
    seat.position.y = 0.48;
    bench.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.48, 0.08), mats.cedarWood);
    back.position.set(0, 0.78, 0.32);
    bench.add(back);
    for (const lx of [-1.25, 0, 1.25]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.64), mats.stationSteelDark);
      leg.position.set(lx, 0.23, 0);
      bench.add(leg);
    }
    station.add(bench);
  };

  // Concourse interior benches
  buildBench(-16, hallMidZ + 1.6, 0);
  buildBench(-8, hallMidZ + 1.6, 0);
  buildBench(-16, hallMidZ - 2.6, Math.PI);
  buildBench(-8, hallMidZ - 2.6, Math.PI);
  // Platform waiting benches
  buildBench(-22, platEdgeZ + 4.4, 0);
  buildBench(0, platEdgeZ + 4.4, 0);
  buildBench(22, platEdgeZ + 4.4, 0);

  // E. Indoor Architectural Planters in Concourse
  for (const px of [-24, -2, 26]) {
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.78, 1.6),
      mats.travertineStone,
    );
    planter.position.set(px, PLATFORM_TOP_Y + 0.42, hallMidZ - 0.5);
    station.add(planter);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 1.65, 8),
      mats.cedarWood,
    );
    trunk.position.set(px, PLATFORM_TOP_Y + 1.5, hallMidZ - 0.5);
    station.add(trunk);

    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.95, 1),
      new THREE.MeshStandardMaterial({ color: 0x3b6b3e, roughness: 0.8 }),
    );
    foliage.position.set(px, PLATFORM_TOP_Y + 2.45, hallMidZ - 0.5);
    station.add(foliage);
  }

  // F. Overhead Station Nameplate Signboards (Toshkent Markaziy)
  for (const sx of [-18, 18]) {
    const signBox = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.6, 0.24),
      mats.stationSteelDark,
    );
    signBox.position.set(sx, PLATFORM_TOP_Y + 4.2, platEdgeZ + 2.6);
    station.add(signBox);

    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 1.42), mats.centralSign);
    signFront.position.set(sx, PLATFORM_TOP_Y + 4.2, platEdgeZ + 2.46);
    signFront.rotation.y = Math.PI;
    station.add(signFront);

    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 1.42), mats.centralSign);
    signBack.position.set(sx, PLATFORM_TOP_Y + 4.2, platEdgeZ + 2.74);
    station.add(signBack);
  }

  return station;
}

/**
 * Builds Station 2: CHILONZOR DEPOT (Suburban Terminal & SVN Dispatch Relay)
 * Positioned along the North Straight (z = -44 track center, platform edge at z = -45.84 -> -53.2,
 * modern glazed commuter pavilion interior from z = -53.2 -> -62.4).
 */
export function buildSuburbanStation(mats: RailwayMaterialLibrary): THREE.Group {
  const station = new THREE.Group();
  const trackZ = -MAIN_TRACK_CONFIG.curveRadiusM; // -44
  const platEdgeZ = trackZ - 1.84;
  const platDepth = 7.4;
  const platLength = 102;
  const platMidZ = platEdgeZ - platDepth * 0.5;

  // 1. Platform Base & Deck
  const platBase = new THREE.Mesh(
    new THREE.BoxGeometry(platLength, PLATFORM_TOP_Y, platDepth),
    mats.stationSteelDark,
  );
  platBase.position.set(0, PLATFORM_TOP_Y * 0.5, platMidZ);
  platBase.receiveShadow = true;
  station.add(platBase);

  const platTop = new THREE.Mesh(
    new THREE.BoxGeometry(platLength, 0.06, platDepth),
    mats.platformDeck,
  );
  platTop.position.set(0, PLATFORM_TOP_Y + 0.02, platMidZ);
  platTop.receiveShadow = true;
  station.add(platTop);

  // Yellow tactile edge strip
  const tactile = new THREE.Mesh(
    new THREE.BoxGeometry(platLength - 1, 0.025, 0.34),
    mats.tactileYellow,
  );
  tactile.position.set(0, PLATFORM_TOP_Y + 0.055, platEdgeZ - 0.55);
  station.add(tactile);

  // 2. Cantilevered Modern Steel-and-Cedar Canopy on V-Strut Columns
  const canopyLen = 84;
  const canopyRoof = new THREE.Mesh(
    new THREE.BoxGeometry(canopyLen, 0.34, 8.6),
    mats.stationSteelDark,
  );
  canopyRoof.position.set(0, PLATFORM_TOP_Y + 5.1, platMidZ - 0.6);
  canopyRoof.castShadow = true;
  station.add(canopyRoof);

  const cedarSoffit = new THREE.Mesh(
    new THREE.BoxGeometry(canopyLen - 1.2, 0.08, 7.8),
    mats.cedarWood,
  );
  cedarSoffit.position.set(0, PLATFORM_TOP_Y + 4.9, platMidZ - 0.6);
  station.add(cedarSoffit);

  const canopyLed = new THREE.Mesh(
    new THREE.BoxGeometry(canopyLen - 4, 0.06, 0.22),
    mats.stationLightStrip,
  );
  canopyLed.position.set(0, PLATFORM_TOP_Y + 4.84, platMidZ + 1.2);
  station.add(canopyLed);

  for (let i = -3; i <= 3; i++) {
    const cx = i * 12;
    for (const ang of [-0.22, 0.22]) {
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 5.05, 10),
        mats.stationSteelDark,
      );
      strut.position.set(cx + ang * 3.8, PLATFORM_TOP_Y + 2.45, platMidZ - 1.5);
      strut.rotation.z = ang;
      strut.castShadow = true;
      station.add(strut);
    }
  }

  // 3. Enclosed Glazed Commuter Waiting Pavilion Interior (z = platEdgeZ - platDepth .. -9.2m)
  const pavW = 40;
  const pavD = 9.2;
  const pavStartZ = platEdgeZ - platDepth;
  const pavMidZ = pavStartZ - pavD * 0.5;
  const pavBackZ = pavStartZ - pavD;

  const pavFloorBase = new THREE.Mesh(
    new THREE.BoxGeometry(pavW, PLATFORM_TOP_Y, pavD),
    mats.travertineStone,
  );
  pavFloorBase.position.set(0, PLATFORM_TOP_Y * 0.5, pavMidZ);
  station.add(pavFloorBase);

  const pavFloorTile = new THREE.Mesh(
    new THREE.BoxGeometry(pavW - 0.2, 0.06, pavD - 0.2),
    mats.concourseFloor,
  );
  pavFloorTile.position.set(0, PLATFORM_TOP_Y + 0.03, pavMidZ);
  pavFloorTile.receiveShadow = true;
  station.add(pavFloorTile);

  const pavRoof = new THREE.Mesh(
    new THREE.BoxGeometry(pavW + 1.4, 0.36, pavD + 1.2),
    mats.stationSteelDark,
  );
  pavRoof.position.set(0, PLATFORM_TOP_Y + 4.95, pavMidZ);
  station.add(pavRoof);

  // Back solid travertine accent wall + side panoramic glass curtain walls
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(pavW, 4.8, 0.35),
    mats.travertineStone,
  );
  backWall.position.set(0, PLATFORM_TOP_Y + 2.4, pavBackZ);
  station.add(backWall);

  for (const side of [-1, 1]) {
    const sideGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 4.7, pavD - 0.4),
      mats.stationGlass,
    );
    sideGlass.position.set(side * (pavW * 0.5 - 0.1), PLATFORM_TOP_Y + 2.35, pavMidZ);
    station.add(sideGlass);
  }

  // SVN Route & Dispatch Telemetry Wall Display inside the pavilion
  const routeFrame = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 4.2, 0.24),
    mats.stationSteelDark,
  );
  routeFrame.position.set(-4, PLATFORM_TOP_Y + 2.5, pavBackZ + 0.32);
  station.add(routeFrame);

  const routeFace = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 3.85),
    mats.suburbanRouteBoard,
  );
  routeFace.position.set(-4, PLATFORM_TOP_Y + 2.5, pavBackZ + 0.46);
  station.add(routeFace);

  // Self-service Ticket Kiosks inside pavilion
  for (const kx of [8.5, 11.2, 13.9]) {
    const kiosk = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 2.05, 0.72),
      mats.stationSteelDark,
    );
    kiosk.position.set(kx, PLATFORM_TOP_Y + 1.05, pavBackZ + 1.1);
    station.add(kiosk);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.52),
      mats.ds1MonitorMat,
    );
    screen.position.set(kx, PLATFORM_TOP_Y + 1.38, pavBackZ + 1.48);
    station.add(screen);
  }

  // Interior waiting benches
  for (const bx of [-12, -2, 6]) {
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.72), mats.cedarWood);
    benchSeat.position.set(bx, PLATFORM_TOP_Y + 0.52, pavMidZ + 1.2);
    station.add(benchSeat);
    const benchLegs = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.46, 0.58), mats.stationSteelDark);
    benchLegs.position.set(bx, PLATFORM_TOP_Y + 0.25, pavMidZ + 1.2);
    station.add(benchLegs);
  }

  // Station Nameplate Signboards
  for (const sx of [-16, 16]) {
    const signBox = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 1.5, 0.22),
      mats.stationSteelDark,
    );
    signBox.position.set(sx, PLATFORM_TOP_Y + 4.05, platEdgeZ - 2.3);
    station.add(signBox);

    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 1.32), mats.suburbanSign);
    signFront.position.set(sx, PLATFORM_TOP_Y + 4.05, platEdgeZ - 2.18);
    station.add(signFront);
  }

  // 4. Trackside LTE Dispatch Relay Tower (Page 8 SVN-to-Server Telemetry Uplink!)
  const tower = new THREE.Group();
  tower.position.set(-28, 0, pavBackZ - 3.5);

  const towerBase = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.4, 2.6),
    mats.travertineStone,
  );
  towerBase.position.y = 0.7;
  tower.add(towerBase);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.42, 14.5, 8),
    mats.catenaryPole,
  );
  mast.position.y = 8.4;
  mast.castShadow = true;
  tower.add(mast);

  // 3 Directional LTE Sector Antennas at top
  for (let a = 0; a < 3; a++) {
    const angle = (a / 3) * Math.PI * 2;
    const ant = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.85, 0.16),
      mats.trainBodyWhite,
    );
    ant.position.set(Math.cos(angle) * 0.65, 14.6, Math.sin(angle) * 0.65);
    ant.rotation.y = -angle;
    tower.add(ant);
  }

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    mats.trainTaillightEmissive,
  );
  beacon.position.y = 15.85;
  tower.add(beacon);

  station.add(tower);

  return station;
}
