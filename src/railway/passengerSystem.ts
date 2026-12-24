import { CAR_SPECS, TRACK_SPEC } from './ep3dSpecs';
import {
  MAIN_TRACK_CONFIG,
  computeConsistPlacements,
  getOvalTrackLength,
} from './trackMath';

export type StationId = 'central' | 'suburban';
export type PassengerRole = 'boarding' | 'alighting';
export type PassengerPhase =
  | 'entering-platform'
  | 'waiting'
  | 'boarding-walk'
  | 'boarded'
  | 'inside-train'
  | 'alighting-walk'
  | 'exited';

export interface StationDoorWaypoint {
  carIndex: number;
  doorCode: 'НПСД1' | 'НПСД4';
  doorX: number;
  vestibuleZ: number; // Inside the car vestibule (past open plug-sliding doors)
  thresholdZ: number; // Right at the retractable boarding step / door sill
  queueZ: number; // Waiting behind yellow tactile safety strip on platform
  concourseZ: number; // Inside the station concourse hall / lounge
}

export interface PassengerAgentState {
  id: number;
  stationId: StationId;
  role: PassengerRole;
  doorIndex: number;
  queueOrder: number;
  phase: PassengerPhase;
  x: number;
  z: number;
  yaw: number;
  walkSpeed: number;
  walkCycle: number;
  delayTimer: number;
  // Static target waypoints for this agent
  concourseX: number;
  concourseZ: number;
  queueX: number;
  queueZ: number;
  doorX: number;
  thresholdZ: number;
  vestibuleZ: number;
  // Computed per-frame articulation pose
  visible: boolean;
  scale: number;
  bobY: number;
  leftLegRotX: number;
  rightLegRotX: number;
  leftArmRotX: number;
  rightArmRotX: number;
}

/**
 * Computes exact millimeter-aligned world doorway waypoints for all 8 platform-side
 * exterior doors (НПСД1 & НПСД4 across the 4-car EP3D-0137 consist) when stopped at
 * Toshkent Markaziy (heroS = 0, z = +44) or Chilonzor Depot (heroS = L/2, z = -44).
 */
export function computeStationDoorWaypoints(stationId: StationId): StationDoorWaypoint[] {
  const trackL = getOvalTrackLength(MAIN_TRACK_CONFIG);
  const stopS = stationId === 'central' ? 0 : trackL * 0.5;
  const placements = computeConsistPlacements(stopS, MAIN_TRACK_CONFIG, 1);

  // Platform lies on +Z at Central (+45.84..+53.64) and -Z at Suburban (-45.84..-53.64)
  const platSign = stationId === 'central' ? 1 : -1;
  const trackZ = platSign * MAIN_TRACK_CONFIG.curveRadiusM;

  const waypoints: StationDoorWaypoint[] = [];
  for (const p of placements) {
    const spec = CAR_SPECS[p.modelType];
    const halfL = spec.lengthM * 0.5;
    const isHead = p.modelType === 'head';
    const rearEndX = -halfL + 0.18;
    const frontStraightX = isHead ? halfL - 3.35 : halfL - 0.18;
    const vest1X = isHead ? frontStraightX - 2.3 : halfL - 2.55;
    const vest2X = rearEndX + 2.35;

    const cosYaw = Math.cos(p.yaw);
    const doors: Array<{ code: 'НПСД1' | 'НПСД4'; localX: number }> = [
      { code: 'НПСД1', localX: vest1X },
      { code: 'НПСД4', localX: vest2X },
    ];

    for (const d of doors) {
      const worldDoorX = p.x + cosYaw * d.localX;
      waypoints.push({
        carIndex: p.carIndex,
        doorCode: d.code,
        doorX: worldDoorX,
        vestibuleZ: trackZ + platSign * 0.35, // Deep inside vestibule doorway
        thresholdZ: trackZ + platSign * 1.92, // Right across door sill & step
        queueZ: trackZ + platSign * 3.1, // Safely behind yellow tactile line
        concourseZ: trackZ + platSign * (stationId === 'central' ? 11.4 : 10.2),
      });
    }
  }

  return waypoints;
}

/**
 * Deterministic seeded initial commuter crowd for both stations.
 * Places boarding passengers in a natural mix of walking out from the concourse
 * and queuing beside all 8 EP3D vestibule doors, plus alighting passengers ready
 * inside the train vestibules to step out when doors open.
 */
export function createInitialPassengerAgents(): PassengerAgentState[] {
  const agents: PassengerAgentState[] = [];
  let nextId = 0;

  const populateStation = (stationId: StationId, boardersPerDoor: number, alightersPerDoor: number) => {
    const doors = computeStationDoorWaypoints(stationId);
    const platSign = stationId === 'central' ? 1 : -1;
    const faceTrainYaw = platSign > 0 ? Math.PI : 0; // +Z platform faces -Z (PI); -Z platform faces +Z (0)

    doors.forEach((door, dIdx) => {
      // Boarding commuters walking out from concourse onto platform -> into train door
      for (let q = 0; q < boardersPerDoor; q++) {
        const lateralJitter = (q % 2 === 0 ? -0.45 : 0.45) + ((dIdx % 3) - 1) * 0.12;
        const queueDepth = q * 0.92;
        const queueX = door.doorX + lateralJitter;
        const queueZ = door.queueZ + platSign * queueDepth;
        const concourseX = Math.max(-30, Math.min(30, door.doorX * 0.72 + (q - 0.5) * 2.2));
        const concourseZ = door.concourseZ + platSign * (q * 1.1 + (dIdx % 2) * 1.2);

        // Start first wave already at platform edge/mid-walk so platform feels alive on frame 1!
        const startWalkingFromConcourse = q >= 1;
        const startLerp = q === 1 ? 0.55 : 0.18;
        const startX = startWalkingFromConcourse
          ? concourseX + (queueX - concourseX) * startLerp
          : queueX;
        const startZ = startWalkingFromConcourse
          ? concourseZ + (queueZ - concourseZ) * startLerp
          : queueZ;

        agents.push({
          id: nextId++,
          stationId,
          role: 'boarding',
          doorIndex: dIdx,
          queueOrder: q,
          phase: startWalkingFromConcourse ? 'entering-platform' : 'waiting',
          x: startX,
          z: startZ,
          yaw: faceTrainYaw,
          walkSpeed: 1.45 + ((dIdx + q) % 4) * 0.14,
          walkCycle: (dIdx * 1.3 + q * 2.1) % (Math.PI * 2),
          delayTimer: q * 0.55 + (dIdx % 3) * 0.15,
          concourseX,
          concourseZ,
          queueX,
          queueZ,
          doorX: door.doorX,
          thresholdZ: door.thresholdZ,
          vestibuleZ: door.vestibuleZ,
          visible: true,
          scale: 1,
          bobY: 0,
          leftLegRotX: 0,
          rightLegRotX: 0,
          leftArmRotX: 0,
          rightArmRotX: 0,
        });
      }

      // Alighting commuters emerging out of the open train doors onto the platform -> concourse
      for (let a = 0; a < alightersPerDoor; a++) {
        const exitOffsetX = a % 2 === 0 ? 0.35 : -0.35;
        const concourseX = Math.max(-31, Math.min(31, door.doorX * 0.86 + exitOffsetX * 2.5));
        const concourseZ = door.concourseZ + platSign * (0.6 + a * 0.7);
        const exitYaw = platSign > 0 ? 0 : Math.PI;

        agents.push({
          id: nextId++,
          stationId,
          role: 'alighting',
          doorIndex: dIdx,
          queueOrder: a,
          phase: 'inside-train',
          x: door.doorX + exitOffsetX * 0.4,
          z: door.vestibuleZ,
          yaw: exitYaw,
          walkSpeed: 1.75 + ((dIdx + a) % 3) * 0.14,
          walkCycle: (dIdx * 0.9 + a * 1.7) % (Math.PI * 2),
          delayTimer: 0.25 + a * 0.65 + (dIdx % 2) * 0.2,
          concourseX,
          concourseZ,
          queueX: door.doorX + exitOffsetX,
          queueZ: door.queueZ + platSign * 0.6,
          doorX: door.doorX,
          thresholdZ: door.thresholdZ,
          vestibuleZ: door.vestibuleZ,
          visible: false,
          scale: 0.01,
          bobY: 0,
          leftLegRotX: 0,
          rightLegRotX: 0,
          leftArmRotX: 0,
          rightArmRotX: 0,
        });
      }
    });
  };

  // Toshkent Markaziy: 24 avatars (2 boarders + 1 alighter per door across all 8 EP3D doors)
  populateStation('central', 2, 1);
  // Chilonzor Depot: 16 avatars (1 boarder + 1 alighter per door across all 8 EP3D doors)
  populateStation('suburban', 1, 1);

  return agents;
}

function moveToward(
  x: number,
  z: number,
  tx: number,
  tz: number,
  maxStep: number,
): { x: number; z: number; arrived: boolean; yaw: number; movedDist: number } {
  const dx = tx - x;
  const dz = tz - z;
  const dist = Math.hypot(dx, dz);
  if (dist <= maxStep || dist < 0.001) {
    return {
      x: tx,
      z: tz,
      arrived: true,
      yaw: dist > 0.001 ? Math.atan2(dx, dz) : 0,
      movedDist: dist,
    };
  }
  const inv = maxStep / dist;
  return {
    x: x + dx * inv,
    z: z + dz * inv,
    arrived: false,
    yaw: Math.atan2(dx, dz),
    movedDist: maxStep,
  };
}

function applyWalkArticulation(agent: PassengerAgentState, movedDist: number, dt: number) {
  if (movedDist > 0.0005 && dt > 0) {
    const strideRate = Math.min(11, (movedDist / dt) * 4.8);
    agent.walkCycle = (agent.walkCycle + strideRate * dt) % (Math.PI * 2);
    const swing = Math.sin(agent.walkCycle);
    agent.leftLegRotX = swing * 0.56;
    agent.rightLegRotX = -swing * 0.56;
    agent.leftArmRotX = -swing * 0.42;
    agent.rightArmRotX = swing * 0.42;
    agent.bobY = Math.abs(Math.sin(agent.walkCycle)) * 0.055;
  } else {
    // Smoothly return limbs to natural standing posture
    const relax = Math.max(0, 1 - dt * 10);
    agent.leftLegRotX *= relax;
    agent.rightLegRotX *= relax;
    agent.leftArmRotX *= relax;
    agent.rightArmRotX *= relax;
    agent.bobY *= relax;
  }
}

/**
 * Steps all commuter avatars cleanly through platform arrival, waiting,
 * doorway boarding across the plug-sliding door threshold, and alighting exit.
 * Zero allocations — mutates states in-place for silky-smooth 60 FPS rendering.
 */
export function stepPassengerAgents(
  agents: PassengerAgentState[],
  activeStationId: StationId | null,
  rightDoorOpenProgress: number,
  dt: number,
): void {
  const safeDt = Math.max(0, Math.min(dt, 0.1));
  const doorsOpenForFlow = rightDoorOpenProgress >= 0.48;

  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    const platSign = a.stationId === 'central' ? 1 : -1;
    const faceTrainYaw = platSign > 0 ? Math.PI : 0;
    const trainAtMyStation = activeStationId === a.stationId;
    const canCrossDoor = trainAtMyStation && doorsOpenForFlow;

    let movedDist = 0;

    if (a.role === 'boarding') {
      if (a.phase === 'entering-platform') {
        a.visible = true;
        // Smooth fade/scale in while emerging from station concourse hall
        const distFromBack = Math.abs(a.z - a.concourseZ);
        a.scale = Math.min(1, 0.35 + distFromBack * 0.45);

        const step = moveToward(a.x, a.z, a.queueX, a.queueZ, a.walkSpeed * safeDt);
        a.x = step.x;
        a.z = step.z;
        a.yaw = step.yaw;
        movedDist = step.movedDist;
        if (step.arrived) {
          a.phase = 'waiting';
          a.yaw = faceTrainYaw;
        }
      } else if (a.phase === 'waiting') {
        a.visible = true;
        a.scale = 1;
        a.yaw = faceTrainYaw;

        if (canCrossDoor) {
          if (a.delayTimer > 0) {
            a.delayTimer -= safeDt;
          } else {
            a.phase = 'boarding-walk';
          }
        }
      } else if (a.phase === 'boarding-walk') {
        if (!canCrossDoor) {
          // Doors started closing before passenger crossed threshold -> step safely back to queue!
          const pastThreshold =
            platSign > 0 ? a.z < a.thresholdZ + 0.15 : a.z > a.thresholdZ - 0.15;
          if (!pastThreshold) {
            a.phase = 'entering-platform';
          } else {
            // Already stepping through doorway -> finish stepping inside vestibule quickly
            const step = moveToward(a.x, a.z, a.doorX, a.vestibuleZ, a.walkSpeed * 1.4 * safeDt);
            a.x = step.x;
            a.z = step.z;
            a.yaw = step.yaw;
            movedDist = step.movedDist;
            if (step.arrived) {
              a.phase = 'boarded';
              a.visible = false;
            }
          }
        } else {
          a.visible = true;
          // Two-segment path: first align cleanly with exact door center (doorX, thresholdZ),
          // then walk straight through the open plug-sliding door into vestibuleZ!
          const distToDoorX = Math.abs(a.x - a.doorX);
          const beforeThreshold =
            platSign > 0 ? a.z > a.thresholdZ + 0.12 : a.z < a.thresholdZ - 0.12;
          const targetX = a.doorX;
          const targetZ = beforeThreshold && distToDoorX > 0.18 ? a.thresholdZ : a.vestibuleZ;

          const step = moveToward(a.x, a.z, targetX, targetZ, a.walkSpeed * 1.15 * safeDt);
          a.x = step.x;
          a.z = step.z;
          a.yaw = step.yaw;
          movedDist = step.movedDist;

          // Smoothly shrink/disappear once deep inside the car vestibule
          const distToVest = Math.abs(a.z - a.vestibuleZ);
          a.scale = distToVest < 0.75 ? Math.max(0.05, distToVest / 0.75) : 1;

          if (distToVest <= 0.08 && Math.abs(a.x - a.doorX) <= 0.12) {
            a.phase = 'boarded';
            a.visible = false;
            a.scale = 0.01;
          }
        }
      } else if (a.phase === 'boarded') {
        a.visible = false;
        // Once the train closes doors or departs, a new commuter walks out from concourse for next stop!
        if (!canCrossDoor) {
          a.phase = 'entering-platform';
          a.x = a.concourseX;
          a.z = a.concourseZ;
          a.delayTimer = a.queueOrder * 0.55 + (a.doorIndex % 3) * 0.18;
          a.visible = true;
          a.scale = 0.35;
        }
      }
    } else {
      // ALIGHTING COMMUTERS: emerge from open train doors -> walk across platform into concourse!
      if (a.phase === 'inside-train') {
        a.visible = false;
        a.scale = 0.01;
        a.x = a.doorX;
        a.z = a.vestibuleZ;

        if (canCrossDoor) {
          if (a.delayTimer > 0) {
            a.delayTimer -= safeDt;
          } else {
            a.phase = 'alighting-walk';
            a.visible = true;
            a.scale = 0.25;
          }
        }
      } else if (a.phase === 'alighting-walk') {
        a.visible = true;
        // First step straight out of the doorway past thresholdZ, then stroll to concourse exit
        const insideDoorway =
          platSign > 0 ? a.z < a.thresholdZ + 0.35 : a.z > a.thresholdZ - 0.35;
        const targetX = insideDoorway ? a.doorX : a.concourseX;
        const targetZ = insideDoorway ? a.thresholdZ + platSign * 0.5 : a.concourseZ;

        const step = moveToward(a.x, a.z, targetX, targetZ, a.walkSpeed * safeDt);
        a.x = step.x;
        a.z = step.z;
        a.yaw = step.yaw;
        movedDist = step.movedDist;

        // Smoothly grow as emerging from vestibule, and gently fade when entering deep concourse
        const distFromVest = Math.abs(a.z - a.vestibuleZ);
        const distToConcourse = Math.abs(a.z - a.concourseZ);
        if (distFromVest < 0.85) {
          a.scale = Math.max(0.15, distFromVest / 0.85);
        } else if (distToConcourse < 1.0) {
          a.scale = Math.max(0.15, distToConcourse);
        } else {
          a.scale = 1;
        }

        if (!insideDoorway && step.arrived) {
          a.phase = 'exited';
          a.visible = false;
          a.scale = 0.01;
        }
      } else if (a.phase === 'exited') {
        a.visible = false;
        // Reset inside train once doors close so fresh commuters alight on next stop
        if (!canCrossDoor) {
          a.phase = 'inside-train';
          a.x = a.doorX;
          a.z = a.vestibuleZ;
          a.delayTimer = 0.25 + a.queueOrder * 0.65 + (a.doorIndex % 2) * 0.2;
        }
      }
    }

    applyWalkArticulation(a, movedDist, safeDt);
  }
}

export const CONSIST_DOOR_COUNT = TRACK_SPEC.consistOrder.length * 2;
