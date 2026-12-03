import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Avm1Builder,
  circleContour,
  hexColor,
  polygonContour,
  polylineContour,
  rectContour,
  roundedRectContour,
  SwfBuilder,
  synthesizeArpeggio,
  synthesizeTone,
  type VectorContour,
} from './swfEncoder';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'public', 'specimens');
fs.mkdirSync(outDir, { recursive: true });

function rotationMatrix(angleRad: number, tx: number, ty: number, scale = 1) {
  const cos = Math.cos(angleRad) * scale;
  const sin = Math.sin(angleRad) * scale;
  return { a: cos, b: sin, c: -sin, d: cos, tx, ty };
}

/**
 * Specimen 1: Haunted Pendulum Lab (Interactive Physics Courseware)
 * Features: CWS zlib compression, quadratic Bézier protractor & bob, 48-frame harmonic
 * oscillation, interactive Play / Pause / Reset Flash DefineButton2 controls with real
 * AVM1 DoAction bytecode, and embedded PCM chime sound triggered at swing apexes.
 */
function buildHauntedPendulum(): Uint8Array {
  const swf = new SwfBuilder({
    width: 550,
    height: 400,
    frameRate: 24,
    version: 8,
    compress: true,
  });

  swf.setBackgroundColor(hexColor('#0e0c18'));
  swf.metadata(
    '<rdf:RDF><dc:title>Haunted Pendulum Physics Lab</dc:title><dc:description>Classic interactive harmonic motion Flash courseware specimen for LAZARUS.SWF</dc:description></rdf:RDF>',
  );

  // Shape #1: Lab grid & dark slate frame + calibrated protractor ticks
  const gridContours: VectorContour[] = [
    rectContour(16, 16, 518, 300, 1, 1),
  ];
  for (let x = 55; x <= 500; x += 45) {
    gridContours.push(polylineContour([[x, 20], [x, 312]], 2));
  }
  for (let y = 55; y <= 295; y += 45) {
    gridContours.push(polylineContour([[20, y], [530, y]], 2));
  }
  // Calibrated arc ticks below pivot (275, 58)
  const pivotX = 275;
  const pivotY = 58;
  const arcR = 175;
  for (let deg = -50; deg <= 50; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    const r1 = deg % 20 === 0 ? arcR - 14 : arcR - 7;
    const r2 = arcR + 4;
    gridContours.push(
      polylineContour(
        [
          [pivotX + Math.sin(rad) * r1, pivotY + Math.cos(rad) * r1],
          [pivotX + Math.sin(rad) * r2, pivotY + Math.cos(rad) * r2],
        ],
        3,
      ),
    );
  }
  // Ornate gothic beam across top
  gridContours.push(roundedRectContour(155, 36, 240, 22, 6, 2, 3));
  gridContours.push(circleContour(pivotX, pivotY, 11, 11, 3, 4));
  // Bottom control console bay
  gridContours.push(roundedRectContour(16, 328, 518, 56, 10, 4, 1));

  swf.defineShape3({
    id: 1,
    fills: [
      hexColor('#151226', 1),
      hexColor('#27203f', 1),
      hexColor('#fb923c', 1),
      hexColor('#18142b', 1),
    ],
    lines: [
      { width: 2, color: hexColor('#3b3358', 1) },
      { width: 1, color: hexColor('#241f3a', 0.8) },
      { width: 2, color: hexColor('#38f29c', 0.45) },
      { width: 2, color: hexColor('#fef08a', 1) },
    ],
    contours: gridContours,
  });

  // Shape #2: Pendulum rod + spectral glowing emerald/brass bob (origin at pivot 0,0)
  swf.defineShape3({
    id: 2,
    fills: [
      hexColor('#38f29c', 0.18), // outer spectral halo
      hexColor('#22c55e', 0.92), // inner bob
      hexColor('#a7f3d0', 0.9),  // highlight specular
      hexColor('#f59e0b', 1),    // brass collar
    ],
    lines: [
      { width: 4, color: hexColor('#d8b4fe', 0.95) },
      { width: 2.5, color: hexColor('#38f29c', 1) },
    ],
    contours: [
      polylineContour([[0, 0], [0, 178]], 1),
      circleContour(0, 198, 34, 34, 1),
      circleContour(0, 198, 22, 22, 2, 2),
      circleContour(-7, 190, 6, 6, 3),
      roundedRectContour(-6, 168, 12, 10, 3, 4),
    ],
  });

  // Helper to create stylized Flash 8 control buttons (Up, Over, Down)
  const makeButtonShapes = (
    baseId: number,
    accentHex: string,
    hoverHex: string,
    iconContour: VectorContour,
    iconContourHover: VectorContour,
  ) => {
    const upId = baseId;
    const overId = baseId + 1;
    const downId = baseId + 2;
    swf.defineShape3({
      id: upId,
      fills: [hexColor('#221c38', 1), hexColor(accentHex, 1)],
      lines: [{ width: 2, color: hexColor(accentHex, 0.9) }],
      contours: [roundedRectContour(-54, -18, 108, 36, 8, 1, 1), iconContour],
    });
    swf.defineShape3({
      id: overId,
      fills: [hexColor('#2f264f', 1), hexColor(hoverHex, 1)],
      lines: [{ width: 2.5, color: hexColor(hoverHex, 1) }],
      contours: [roundedRectContour(-54, -18, 108, 36, 8, 1, 1), iconContourHover],
    });
    swf.defineShape3({
      id: downId,
      fills: [hexColor('#141022', 1), hexColor('#ffffff', 1)],
      lines: [{ width: 2, color: hexColor('#ffffff', 1) }],
      contours: [roundedRectContour(-52, -16, 104, 32, 7, 1, 1), iconContourHover],
    });
    return { upId, overId, downId };
  };

  // Play Button (#10..12 -> Button #20): Triangle icon
  const playTri = polygonContour([[-8, -9], [12, 0], [-8, 9]], 2);
  const playShapes = makeButtonShapes(10, '#38f29c', '#86efac', playTri, playTri);
  swf.defineButton2({
    id: 20,
    upShapeId: playShapes.upId,
    overShapeId: playShapes.overId,
    downShapeId: playShapes.downId,
    hitShapeId: playShapes.upId,
    onReleaseActions: new Avm1Builder().play().traceString('Pendulum: PLAY').build(),
  });

  // Pause Button (#13..15 -> Button #21): Twin pause bars
  const pauseBarLeft = rectContour(-10, -9, 7, 18, 2);
  const pauseBarRight = rectContour(3, -9, 7, 18, 2);
  swf.defineShape3({
    id: 13,
    fills: [hexColor('#221c38', 1), hexColor('#fb923c', 1)],
    lines: [{ width: 2, color: hexColor('#fb923c', 0.9) }],
    contours: [roundedRectContour(-54, -18, 108, 36, 8, 1, 1), pauseBarLeft, pauseBarRight],
  });
  swf.defineShape3({
    id: 14,
    fills: [hexColor('#342848', 1), hexColor('#fdba74', 1)],
    lines: [{ width: 2.5, color: hexColor('#fdba74', 1) }],
    contours: [roundedRectContour(-54, -18, 108, 36, 8, 1, 1), pauseBarLeft, pauseBarRight],
  });
  swf.defineShape3({
    id: 15,
    fills: [hexColor('#141022', 1), hexColor('#ffffff', 1)],
    lines: [{ width: 2, color: hexColor('#ffffff', 1) }],
    contours: [roundedRectContour(-52, -16, 104, 32, 7, 1, 1), pauseBarLeft, pauseBarRight],
  });
  swf.defineButton2({
    id: 21,
    upShapeId: 13,
    overShapeId: 14,
    downShapeId: 15,
    hitShapeId: 13,
    onReleaseActions: new Avm1Builder().stop().traceString('Pendulum: PAUSE').build(),
  });

  // Reset Button (#16..18 -> Button #22): Rewind double-triangle
  const rewindA = polygonContour([[10, -9], [-2, 0], [10, 9]], 2);
  const rewindB = polygonContour([[-1, -9], [-13, 0], [-1, 9]], 2);
  swf.defineShape3({
    id: 16,
    fills: [hexColor('#221c38', 1), hexColor('#c084fc', 1)],
    lines: [{ width: 2, color: hexColor('#c084fc', 0.9) }],
    contours: [roundedRectContour(-54, -18, 108, 36, 8, 1, 1), rewindA, rewindB],
  });
  swf.defineShape3({
    id: 17,
    fills: [hexColor('#312452', 1), hexColor('#e9d5ff', 1)],
    lines: [{ width: 2.5, color: hexColor('#e9d5ff', 1) }],
    contours: [roundedRectContour(-54, -18, 108, 36, 8, 1, 1), rewindA, rewindB],
  });
  swf.defineShape3({
    id: 18,
    fills: [hexColor('#141022', 1), hexColor('#ffffff', 1)],
    lines: [{ width: 2, color: hexColor('#ffffff', 1) }],
    contours: [roundedRectContour(-52, -16, 104, 32, 7, 1, 1), rewindA, rewindB],
  });
  swf.defineButton2({
    id: 22,
    upShapeId: 16,
    overShapeId: 17,
    downShapeId: 18,
    hitShapeId: 16,
    onReleaseActions: new Avm1Builder().gotoAndPlay(0).traceString('Pendulum: RESET').build(),
  });

  // Energy indicator bar shape (#25)
  swf.defineShape3({
    id: 25,
    fills: [hexColor('#a855f7', 0.9)],
    contours: [roundedRectContour(0, -5, 110, 10, 4, 1)],
  });

  // Embedded Chime PCM Sound (#30)
  const chime = synthesizeTone({
    durationSec: 0.22,
    freqStart: 660,
    freqEnd: 655,
    waveform: 'chime',
    volume: 0.28,
  });
  swf.definePcmSound(30, chime, 22050);

  swf.exportAssets([
    [1, 'LabStageGrid'],
    [2, 'SpectralPendulum'],
    [20, 'BtnPlay'],
    [21, 'BtnPause'],
    [22, 'BtnReset'],
    [25, 'KineticEnergyMeter'],
    [30, 'PendulumChime'],
  ]);

  // 48-frame smooth harmonic motion timeline
  const totalFrames = 48;
  const maxAngle = (44 * Math.PI) / 180;

  for (let f = 0; f < totalFrames; f++) {
    const phase = (f / totalFrames) * Math.PI * 2;
    const angle = Math.sin(phase) * maxAngle;
    const kineticNorm = Math.max(0.08, Math.abs(Math.cos(phase)));

    if (f === 0) {
      swf.frameLabel('equilibrium_start');
      swf.placeObject2({ depth: 1, characterId: 1, name: 'labBackdrop' });
      swf.placeObject2({
        depth: 2,
        characterId: 2,
        matrix: rotationMatrix(angle, pivotX, pivotY),
        name: 'pendulumArm',
      });
      swf.placeObject2({
        depth: 3,
        characterId: 25,
        matrix: { a: kineticNorm, d: 1, tx: 36, ty: 44 },
        name: 'kineticBar',
      });
      swf.placeObject2({ depth: 10, characterId: 20, matrix: { tx: 145, ty: 356 }, name: 'btnPlay' });
      swf.placeObject2({ depth: 11, characterId: 21, matrix: { tx: 275, ty: 356 }, name: 'btnPause' });
      swf.placeObject2({ depth: 12, characterId: 22, matrix: { tx: 405, ty: 356 }, name: 'btnReset' });
      swf.doAction(new Avm1Builder().setVarInt('swings', 0).traceString('Pendulum Lab Initialized').build());
      swf.startSound(30);
    } else {
      if (f === 12) swf.frameLabel('apex_right');
      if (f === 24) {
        swf.frameLabel('equilibrium_return');
        swf.startSound(30);
      }
      if (f === 36) swf.frameLabel('apex_left');

      swf.placeObject2({
        depth: 2,
        move: true,
        matrix: rotationMatrix(angle, pivotX, pivotY),
      });
      swf.placeObject2({
        depth: 3,
        move: true,
        matrix: { a: kineticNorm, d: 1, tx: 36, ty: 44 },
      });
    }
    swf.showFrame();
  }

  return swf.build();
}

/**
 * Specimen 2: Spectral Orbs Motion Tween (Classic Vector Short)
 * Features: FWS uncompressed SWF v8, quadratic Bézier crescent moon, haunted hillside,
 * floating ghost mascot, 3 multi-layer orbiting glowing spirits with MATRIX scale/rotate
 * + CXFORMWITHALPHA pulsing transparency across 60 frames.
 */
function buildSpectralOrbs(): Uint8Array {
  const swf = new SwfBuilder({
    width: 550,
    height: 400,
    frameRate: 24,
    version: 8,
    compress: false,
  });

  swf.setBackgroundColor(hexColor('#0b0718'));
  swf.metadata(
    '<rdf:RDF><dc:title>Spectral Orbs Motion Tween</dc:title><dc:description>Classic Flash vector animation demonstrating multi-layer tweens and alpha transforms</dc:description></rdf:RDF>',
  );

  // Shape #1: Haunted twilight hills + glowing stars + crescent moon
  swf.defineShape3({
    id: 1,
    fills: [
      hexColor('#1b1334', 1), // distant hill
      hexColor('#110b22', 1), // foreground hill
      hexColor('#fef08a', 0.95), // crescent moon
      hexColor('#0b0718', 1), // moon cutout
      hexColor('#e9d5ff', 0.7), // stars
    ],
    contours: [
      {
        fillIndex: 1,
        startX: 0,
        startY: 310,
        segments: [
          { kind: 'Q', cx: 140, cy: 235, x: 290, y: 295 },
          { kind: 'Q', cx: 430, cy: 345, x: 550, y: 265 },
          { kind: 'L', x: 550, y: 400 },
          { kind: 'L', x: 0, y: 400 },
          { kind: 'L', x: 0, y: 310 },
        ],
      },
      {
        fillIndex: 2,
        startX: 0,
        startY: 345,
        segments: [
          { kind: 'Q', cx: 210, cy: 295, x: 370, y: 340 },
          { kind: 'Q', cx: 470, cy: 368, x: 550, y: 325 },
          { kind: 'L', x: 550, y: 400 },
          { kind: 'L', x: 0, y: 400 },
          { kind: 'L', x: 0, y: 345 },
        ],
      },
      circleContour(455, 82, 42, 42, 3),
      circleContour(472, 72, 36, 36, 4),
      circleContour(68, 56, 2.5, 2.5, 5),
      circleContour(142, 92, 2, 2, 5),
      circleContour(218, 44, 3, 3, 5),
      circleContour(334, 70, 2, 2, 5),
      circleContour(96, 152, 2, 2, 5),
      circleContour(388, 134, 2.5, 2.5, 5),
    ],
  });

  // Shape #2: Cute Kiro-inspired Halloween Ghost (origin centered at 0,0)
  swf.defineShape3({
    id: 2,
    fills: [
      hexColor('#a855f7', 0.2), // outer aura
      hexColor('#f5f3ff', 0.96), // ghost cloak
      hexColor('#1e1b4b', 1),    // eyes
      hexColor('#38f29c', 1),    // spectral eye glint
    ],
    lines: [{ width: 2.5, color: hexColor('#c4b5fd', 0.85) }],
    contours: [
      circleContour(0, 0, 62, 68, 1),
      {
        fillIndex: 2,
        lineIndex: 1,
        startX: -42,
        startY: 38,
        segments: [
          { kind: 'L', x: -42, y: -12 },
          { kind: 'Q', cx: -42, cy: -56, x: 0, y: -56 },
          { kind: 'Q', cx: 42, cy: -56, x: 42, y: -12 },
          { kind: 'L', x: 42, y: 38 },
          { kind: 'Q', cx: 28, cy: 52, x: 14, y: 36 },
          { kind: 'Q', cx: 0, cy: 54, x: -14, y: 36 },
          { kind: 'Q', cx: -28, cy: 52, x: -42, y: 38 },
        ],
      },
      circleContour(-15, -14, 7, 9, 3),
      circleContour(15, -14, 7, 9, 3),
      circleContour(-13, -17, 2.5, 2.5, 4),
      circleContour(17, -17, 2.5, 2.5, 4),
    ],
  });

  // Shapes #3, #4, #5: Three colored spirit orbs
  const orbColors: Array<[number, string, string]> = [
    [3, '#38f29c', '#bbf7d0'],
    [4, '#a855f7', '#e9d5ff'],
    [5, '#fb923c', '#fed7aa'],
  ];
  for (const [id, outer, core] of orbColors) {
    swf.defineShape3({
      id,
      fills: [hexColor(outer, 0.28), hexColor(outer, 0.92), hexColor(core, 1)],
      contours: [
        circleContour(0, 0, 24, 24, 1),
        circleContour(0, 0, 12, 12, 2),
        circleContour(-3, -3, 4.5, 4.5, 3),
      ],
    });
  }

  // Soft ghostly chord sound (#10)
  const chord = synthesizeArpeggio([330, 392, 494, 659], 0.11, 22050);
  swf.definePcmSound(10, chord, 22050);

  swf.exportAssets([
    [1, 'MidnightHills'],
    [2, 'PhantomMascot'],
    [3, 'EmeraldOrb'],
    [4, 'VioletOrb'],
    [5, 'PumpkinOrb'],
    [10, 'MidnightChime'],
  ]);

  const totalFrames = 60;
  for (let f = 0; f < totalFrames; f++) {
    const t = (f / totalFrames) * Math.PI * 2;
    const ghostX = 275 + Math.sin(t) * 28;
    const ghostY = 195 + Math.sin(t * 2) * 18;
    const ghostRot = Math.sin(t) * 0.08;

    const orb1X = ghostX + Math.cos(t) * 145;
    const orb1Y = ghostY + Math.sin(t) * 58;
    const orb1Scale = 0.78 + 0.34 * ((Math.sin(t) + 1) / 2);

    const orb2X = ghostX + Math.cos(t + (Math.PI * 2) / 3) * 145;
    const orb2Y = ghostY + Math.sin(t + (Math.PI * 2) / 3) * 58;
    const orb2Scale = 0.78 + 0.34 * ((Math.sin(t + (Math.PI * 2) / 3) + 1) / 2);

    const orb3X = ghostX + Math.cos(t + (Math.PI * 4) / 3) * 145;
    const orb3Y = ghostY + Math.sin(t + (Math.PI * 4) / 3) * 58;
    const orb3Scale = 0.78 + 0.34 * ((Math.sin(t + (Math.PI * 4) / 3) + 1) / 2);

    if (f === 0) {
      swf.frameLabel('midnight_rise');
      swf.placeObject2({ depth: 1, characterId: 1, name: 'nightBackdrop' });
      swf.placeObject2({
        depth: 2,
        characterId: 4,
        matrix: { a: orb2Scale, d: orb2Scale, tx: orb2X, ty: orb2Y },
        colorTransform: { aMult: 0.85 },
        name: 'violetOrb',
      });
      swf.placeObject2({
        depth: 3,
        characterId: 2,
        matrix: rotationMatrix(ghostRot, ghostX, ghostY),
        name: 'ghostMascot',
      });
      swf.placeObject2({
        depth: 4,
        characterId: 3,
        matrix: { a: orb1Scale, d: orb1Scale, tx: orb1X, ty: orb1Y },
        colorTransform: { aMult: 0.95 },
        name: 'emeraldOrb',
      });
      swf.placeObject2({
        depth: 5,
        characterId: 5,
        matrix: { a: orb3Scale, d: orb3Scale, tx: orb3X, ty: orb3Y },
        colorTransform: { aMult: 0.9 },
        name: 'pumpkinOrb',
      });
      swf.startSound(10);
    } else {
      if (f === 20) swf.frameLabel('orbit_zenith');
      if (f === 40) swf.frameLabel('phantom_glow');

      swf.placeObject2({
        depth: 2,
        move: true,
        matrix: { a: orb2Scale, d: orb2Scale, tx: orb2X, ty: orb2Y },
        colorTransform: { aMult: 0.55 + 0.45 * ((Math.sin(t * 2) + 1) / 2) },
      });
      swf.placeObject2({
        depth: 3,
        move: true,
        matrix: rotationMatrix(ghostRot, ghostX, ghostY),
      });
      swf.placeObject2({
        depth: 4,
        move: true,
        matrix: { a: orb1Scale, d: orb1Scale, tx: orb1X, ty: orb1Y },
        colorTransform: { aMult: 0.6 + 0.4 * ((Math.cos(t * 2) + 1) / 2) },
      });
      swf.placeObject2({
        depth: 5,
        move: true,
        matrix: { a: orb3Scale, d: orb3Scale, tx: orb3X, ty: orb3Y },
      });
    }
    swf.showFrame();
  }

  return swf.build();
}

/**
 * Specimen 3: Pumpkin Clicker Mini-Game (Multi-Scene Interactive AVM1 Game)
 * Features: Title screen -> Wave 1 moving pumpkin -> Wave 2 fast ghost-pumpkin -> Victory!
 * Driven 100% by real DefineButton2 click handlers, FrameLabels, gotoAndPlay AVM1 bytecode,
 * and synthesized retro arcade SFX.
 */
function buildPumpkinClicker(): Uint8Array {
  const swf = new SwfBuilder({
    width: 550,
    height: 400,
    frameRate: 20,
    version: 8,
    compress: true,
  });

  swf.setBackgroundColor(hexColor('#120c1d'));
  swf.metadata(
    '<rdf:RDF><dc:title>Pumpkin Clicker Mini-Game</dc:title><dc:description>Interactive multi-scene Flash AVM1 mini-game with moving targets and sound effects</dc:description></rdf:RDF>',
  );

  // Shape #1: Arcade arena border + graveyard floor
  swf.defineShape3({
    id: 1,
    fills: [hexColor('#1a122b', 1), hexColor('#0b0714', 1), hexColor('#2d1f47', 1)],
    lines: [{ width: 3, color: hexColor('#fb923c', 0.7) }],
    contours: [
      roundedRectContour(14, 14, 522, 372, 16, 1, 1),
      rectContour(18, 326, 514, 56, 2),
      // Tombstone silhouettes
      roundedRectContour(65, 285, 36, 44, 14, 3),
      roundedRectContour(442, 278, 42, 51, 16, 3),
    ],
  });

  // Helper: Jack-o'-Lantern target shapes (normal / hover / pressed)
  const makePumpkinShape = (id: number, bodyHex: string, glowHex: string, scale = 1) => {
    const s = scale;
    swf.defineShape3({
      id,
      fills: [
        hexColor(glowHex, 0.25),
        hexColor(bodyHex, 1),
        hexColor('#22c55e', 1),
        hexColor('#fef08a', 1),
      ],
      lines: [{ width: 2, color: hexColor('#7c2d12', 0.9) }],
      contours: [
        circleContour(0, 0, 44 * s, 38 * s, 1),
        // Stem
        roundedRectContour(-5 * s, -42 * s, 10 * s, 16 * s, 3 * s, 3),
        // Pumpkin body
        circleContour(-14 * s, 0, 22 * s, 28 * s, 2, 1),
        circleContour(14 * s, 0, 22 * s, 28 * s, 2, 1),
        circleContour(0, 0, 22 * s, 30 * s, 2, 1),
        // Glowing carved eyes + grin
        polygonContour(
          [
            [-14 * s, -10 * s],
            [-5 * s, -10 * s],
            [-9 * s, -2 * s],
          ],
          4,
        ),
        polygonContour(
          [
            [5 * s, -10 * s],
            [14 * s, -10 * s],
            [9 * s, -2 * s],
          ],
          4,
        ),
        polygonContour(
          [
            [-15 * s, 8 * s],
            [-7 * s, 14 * s],
            [0, 9 * s],
            [7 * s, 14 * s],
            [15 * s, 8 * s],
            [10 * s, 19 * s],
            [-10 * s, 19 * s],
          ],
          4,
        ),
      ],
    });
  };

  makePumpkinShape(10, '#f97316', '#fb923c', 1.15);
  makePumpkinShape(11, '#fb923c', '#fef08a', 1.24);
  makePumpkinShape(12, '#ea580c', '#ffffff', 1.05);

  // Start Button (#20) on Title Scene (clickable big pumpkin!)
  swf.defineButton2({
    id: 20,
    upShapeId: 10,
    overShapeId: 11,
    downShapeId: 12,
    hitShapeId: 10,
    onReleaseActions: new Avm1Builder()
      .setVarInt('score', 0)
      .gotoLabel('wave_1', true)
      .traceString('Hunt started -> Wave 1')
      .build(),
  });

  // Wave 1 moving target (#21) -> advances to Wave 2
  makePumpkinShape(13, '#fb923c', '#38f29c', 0.92);
  makePumpkinShape(14, '#38f29c', '#bbf7d0', 1.02);
  makePumpkinShape(15, '#ffffff', '#38f29c', 0.88);
  swf.defineButton2({
    id: 21,
    upShapeId: 13,
    overShapeId: 14,
    downShapeId: 15,
    hitShapeId: 13,
    onReleaseActions: new Avm1Builder()
      .incrementVar('score', 100)
      .gotoLabel('wave_2', true)
      .traceString('Wave 1 cleared! +100')
      .build(),
  });

  // Wave 2 faster spectral target (#22) -> advances to Victory
  makePumpkinShape(16, '#a855f7', '#38f29c', 0.78);
  makePumpkinShape(17, '#c084fc', '#fef08a', 0.88);
  makePumpkinShape(18, '#38f29c', '#ffffff', 0.72);
  swf.defineButton2({
    id: 22,
    upShapeId: 16,
    overShapeId: 17,
    downShapeId: 18,
    hitShapeId: 16,
    onReleaseActions: new Avm1Builder()
      .incrementVar('score', 250)
      .gotoLabel('victory', false)
      .traceString('Wave 2 cleared! VICTORY!')
      .build(),
  });

  // Victory Star Trophy (#30) + Play Again Button (#23)
  const starPts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 58 : 26;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    starPts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  swf.defineShape3({
    id: 30,
    fills: [hexColor('#38f29c', 0.2), hexColor('#facc15', 1)],
    lines: [{ width: 3, color: hexColor('#fef08a', 1) }],
    contours: [circleContour(0, 0, 74, 74, 1), polygonContour(starPts, 2, 1)],
  });

  // Replay green button shapes (#31..33)
  const replayArrow = polygonContour([[-10, -10], [14, 0], [-10, 10]], 2);
  swf.defineShape3({
    id: 31,
    fills: [hexColor('#1e1933', 1), hexColor('#38f29c', 1)],
    lines: [{ width: 2.5, color: hexColor('#38f29c', 1) }],
    contours: [roundedRectContour(-65, -20, 130, 40, 10, 1, 1), replayArrow],
  });
  swf.defineShape3({
    id: 32,
    fills: [hexColor('#27332e', 1), hexColor('#86efac', 1)],
    lines: [{ width: 3, color: hexColor('#86efac', 1) }],
    contours: [roundedRectContour(-65, -20, 130, 40, 10, 1, 1), replayArrow],
  });
  swf.defineShape3({
    id: 33,
    fills: [hexColor('#12261e', 1), hexColor('#ffffff', 1)],
    lines: [{ width: 2, color: hexColor('#ffffff', 1) }],
    contours: [roundedRectContour(-62, -18, 124, 36, 9, 1, 1), replayArrow],
  });
  swf.defineButton2({
    id: 23,
    upShapeId: 31,
    overShapeId: 32,
    downShapeId: 33,
    hitShapeId: 31,
    onReleaseActions: new Avm1Builder()
      .gotoLabel('title', false)
      .traceString('Returning to Title')
      .build(),
  });

  // Progress pips (#35)
  swf.defineShape3({
    id: 35,
    fills: [hexColor('#38f29c', 0.9)],
    contours: [roundedRectContour(0, 0, 72, 10, 4, 1)],
  });

  // Arcade sounds (#40 = start chime, #41 = level up, #42 = victory fanfare)
  swf.definePcmSound(40, synthesizeTone({ durationSec: 0.16, freqStart: 440, freqEnd: 880, waveform: 'triangle', volume: 0.3 }), 22050);
  swf.definePcmSound(41, synthesizeArpeggio([523, 659, 784], 0.07, 22050), 22050);
  swf.definePcmSound(42, synthesizeArpeggio([523, 659, 784, 1046], 0.09, 22050), 22050);

  swf.exportAssets([
    [1, 'GraveyardArena'],
    [20, 'BtnStartPumpkin'],
    [21, 'TargetWave1'],
    [22, 'TargetWave2'],
    [23, 'BtnPlayAgain'],
    [30, 'VictoryStar'],
    [40, 'SfxStart'],
    [41, 'SfxHit'],
    [42, 'SfxVictory'],
  ]);

  // Frame 1 (index 0): Title Screen (stopped, waiting for click on big pumpkin!)
  swf.frameLabel('title');
  swf.placeObject2({ depth: 1, characterId: 1, name: 'arena' });
  swf.placeObject2({ depth: 5, characterId: 20, matrix: { tx: 275, ty: 195 }, name: 'btnStart' });
  swf.doAction(new Avm1Builder().stop().traceString('Click the Jack-o-Lantern to start!').build());
  swf.showFrame();

  // Frames 2..17 (indices 1..16): Wave 1 (16-frame smooth bouncing pumpkin loop)
  swf.removeObject2(5);
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    const x = 275 + Math.cos(t) * 165;
    const y = 185 + Math.sin(t * 2) * 75;
    if (i === 0) {
      swf.frameLabel('wave_1');
      swf.startSound(40);
      swf.placeObject2({ depth: 3, characterId: 35, matrix: { tx: 36, ty: 32 }, name: 'wave1Pip' });
      swf.placeObject2({ depth: 6, characterId: 21, matrix: { tx: x, ty: y }, name: 'targetWave1' });
    } else {
      swf.placeObject2({ depth: 6, move: true, matrix: { tx: x, ty: y } });
    }
    if (i === 15) {
      // Loop Wave 1 until clicked!
      swf.doAction(new Avm1Builder().gotoLabel('wave_1', true).build());
    }
    swf.showFrame();
  }

  // Frames 18..33 (indices 17..32): Wave 2 (faster figure-8 spectral pumpkin loop)
  swf.removeObject2(6);
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    const x = 275 + Math.sin(t * 2) * 185;
    const y = 180 + Math.cos(t) * 95;
    if (i === 0) {
      swf.frameLabel('wave_2');
      swf.startSound(41);
      swf.placeObject2({ depth: 4, characterId: 35, matrix: { tx: 120, ty: 32 }, name: 'wave2Pip' });
      swf.placeObject2({ depth: 7, characterId: 22, matrix: { tx: x, ty: y }, name: 'targetWave2' });
    } else {
      swf.placeObject2({ depth: 7, move: true, matrix: { tx: x, ty: y } });
    }
    if (i === 15) {
      swf.doAction(new Avm1Builder().gotoLabel('wave_2', true).build());
    }
    swf.showFrame();
  }

  // Frame 34 (index 33): Victory Screen
  swf.removeObject2(7);
  swf.frameLabel('victory');
  swf.startSound(42);
  swf.placeObject2({ depth: 8, characterId: 30, matrix: { tx: 275, ty: 155 }, name: 'victoryTrophy' });
  swf.placeObject2({ depth: 9, characterId: 23, matrix: { tx: 275, ty: 295 }, name: 'btnReplay' });
  swf.doAction(new Avm1Builder().stop().traceString('VICTORY! Click button to replay.').build());
  swf.showFrame();

  return swf.build();
}

/**
 * Specimen 4: Y2K Cyber Soundboard & Visualizer (Interactive Web Banner / UI)
 * Features: Classic 2002 Flash interactive synthesizer deck with 3 clickable sound/mode pads,
 * jumping animated equalizer bars, distinct synthesized sound effects, and scene jumps.
 */
function buildY2kCyberBanner(): Uint8Array {
  const swf = new SwfBuilder({
    width: 550,
    height: 400,
    frameRate: 24,
    version: 8,
    compress: true,
  });

  swf.setBackgroundColor(hexColor('#090d16'));
  swf.metadata(
    '<rdf:RDF><dc:title>Y2K Cyber Soundboard</dc:title><dc:description>Retro 2002 Flash interactive equalizer and soundboard console</dc:description></rdf:RDF>',
  );

  // Shape #1: Sleek Y2K brushed metal/dark synth deck frame
  swf.defineShape3({
    id: 1,
    fills: [hexColor('#111827', 1), hexColor('#060911', 1), hexColor('#1f2937', 1)],
    lines: [
      { width: 2.5, color: hexColor('#38bdf8', 0.75) },
      { width: 1.5, color: hexColor('#334155', 1) },
    ],
    contours: [
      roundedRectContour(18, 18, 514, 364, 18, 1, 1),
      roundedRectContour(38, 42, 474, 210, 12, 2, 2),
      roundedRectContour(38, 270, 474, 92, 12, 3, 2),
    ],
  });

  // Equalizer bar shapes (#2 emerald, #3 violet, #4 cyan)
  const makeBar = (id: number, hex: string) => {
    swf.defineShape3({
      id,
      fills: [hexColor(hex, 0.92)],
      lines: [{ width: 1, color: hexColor('#ffffff', 0.35) }],
      contours: [roundedRectContour(-16, -140, 32, 140, 6, 1, 1)],
    });
  };
  makeBar(2, '#38f29c');
  makeBar(3, '#a855f7');
  makeBar(4, '#38bdf8');

  // 3 Interactive Pad Buttons (#20, #21, #22)
  const makePad = (
    baseShapeId: number,
    btnId: number,
    colorHex: string,
    hoverHex: string,
    targetLabel: string,
  ) => {
    swf.defineShape3({
      id: baseShapeId,
      fills: [hexColor('#0f172a', 1), hexColor(colorHex, 1)],
      lines: [{ width: 2.5, color: hexColor(colorHex, 0.9) }],
      contours: [
        roundedRectContour(-62, -28, 124, 56, 10, 1, 1),
        circleContour(0, 0, 12, 12, 2),
      ],
    });
    swf.defineShape3({
      id: baseShapeId + 1,
      fills: [hexColor('#1e293b', 1), hexColor(hoverHex, 1)],
      lines: [{ width: 3, color: hexColor(hoverHex, 1) }],
      contours: [
        roundedRectContour(-62, -28, 124, 56, 10, 1, 1),
        circleContour(0, 0, 16, 16, 2),
      ],
    });
    swf.defineShape3({
      id: baseShapeId + 2,
      fills: [hexColor(colorHex, 0.35), hexColor('#ffffff', 1)],
      lines: [{ width: 2.5, color: hexColor('#ffffff', 1) }],
      contours: [
        roundedRectContour(-59, -25, 118, 50, 8, 1, 1),
        circleContour(0, 0, 14, 14, 2),
      ],
    });
    swf.defineButton2({
      id: btnId,
      upShapeId: baseShapeId,
      overShapeId: baseShapeId + 1,
      downShapeId: baseShapeId + 2,
      hitShapeId: baseShapeId,
      onReleaseActions: new Avm1Builder()
        .gotoLabel(targetLabel, true)
        .traceString(`Synth Mode -> ${targetLabel}`)
        .build(),
    });
  };

  makePad(10, 20, '#38f29c', '#86efac', 'mode_pulse');
  makePad(13, 21, '#a855f7', '#e9d5ff', 'mode_ghost');
  makePad(16, 22, '#38bdf8', '#bae6fd', 'mode_laser');

  // 3 Distinct Retro Synth Sounds (#30, #31, #32)
  swf.definePcmSound(30, synthesizeArpeggio([262, 330, 392, 523], 0.06, 22050), 22050);
  swf.definePcmSound(31, synthesizeTone({ durationSec: 0.28, freqStart: 580, freqEnd: 290, waveform: 'sine', volume: 0.32 }), 22050);
  swf.definePcmSound(32, synthesizeTone({ durationSec: 0.2, freqStart: 1200, freqEnd: 220, waveform: 'square', volume: 0.22 }), 22050);

  swf.exportAssets([
    [1, 'CyberDeckFrame'],
    [2, 'BarEmerald'],
    [3, 'BarViolet'],
    [4, 'BarCyan'],
    [20, 'PadPulse'],
    [21, 'PadGhost'],
    [22, 'PadLaser'],
    [30, 'SfxPulseChord'],
    [31, 'SfxGhostSweep'],
    [32, 'SfxLaserZap'],
  ]);

  const modes: Array<{ label: string; barShape: number; soundId: number; speed: number }> = [
    { label: 'mode_pulse', barShape: 2, soundId: 30, speed: 1 },
    { label: 'mode_ghost', barShape: 3, soundId: 31, speed: 1.5 },
    { label: 'mode_laser', barShape: 4, soundId: 32, speed: 2.2 },
  ];

  const barXs = [95, 155, 215, 275, 335, 395, 455];

  modes.forEach((mode, mIdx) => {
    for (let f = 0; f < 16; f++) {
      const t = (f / 16) * Math.PI * 2;
      if (f === 0) {
        swf.frameLabel(mode.label);
        swf.startSound(mode.soundId);
        if (mIdx === 0) {
          swf.placeObject2({ depth: 1, characterId: 1, name: 'deckFrame' });
          swf.placeObject2({ depth: 20, characterId: 20, matrix: { tx: 125, ty: 316 }, name: 'padPulse' });
          swf.placeObject2({ depth: 21, characterId: 21, matrix: { tx: 275, ty: 316 }, name: 'padGhost' });
          swf.placeObject2({ depth: 22, characterId: 22, matrix: { tx: 425, ty: 316 }, name: 'padLaser' });
        }
        barXs.forEach((bx, bIdx) => {
          const sy = 0.22 + 0.72 * ((Math.sin(t * mode.speed + bIdx * 0.9) + 1) / 2);
          swf.placeObject2({
            depth: 5 + bIdx,
            characterId: mode.barShape,
            move: mIdx > 0,
            matrix: { a: 1, d: sy, tx: bx, ty: 235 },
            name: mIdx === 0 ? `eqBar_${bIdx + 1}` : undefined,
          });
        });
      } else {
        barXs.forEach((bx, bIdx) => {
          const sy = 0.22 + 0.72 * ((Math.sin(t * mode.speed + bIdx * 0.9) + 1) / 2);
          swf.placeObject2({
            depth: 5 + bIdx,
            move: true,
            matrix: { a: 1, d: sy, tx: bx, ty: 235 },
          });
        });
      }

      if (f === 15) {
        swf.doAction(new Avm1Builder().gotoLabel(mode.label, true).build());
      }
      swf.showFrame();
    }
  });

  return swf.build();
}

const specimens: Array<{ file: string; bytes: Uint8Array }> = [
  { file: 'haunted-pendulum.swf', bytes: buildHauntedPendulum() },
  { file: 'spectral-orbs.swf', bytes: buildSpectralOrbs() },
  { file: 'pumpkin-clicker.swf', bytes: buildPumpkinClicker() },
  { file: 'y2k-cyber-banner.swf', bytes: buildY2kCyberBanner() },
];

for (const item of specimens) {
  const dest = path.join(outDir, item.file);
  fs.writeFileSync(dest, item.bytes);
  console.log(
    `[specimens] Generated ${item.file} (${item.bytes.byteLength.toLocaleString()} bytes, sig=${String.fromCharCode(
      item.bytes[0],
      item.bytes[1],
      item.bytes[2],
    )})`,
  );
}
