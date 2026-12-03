export type SwfCompression = 'FWS' | 'CWS' | 'ZWS';

export interface SwfRect {
  xMin: number; // px
  xMax: number; // px
  yMin: number; // px
  yMax: number; // px
  width: number; // px
  height: number; // px
}

export interface SwfColor {
  r: number;
  g: number;
  b: number;
  a: number; // 0..1
}

export interface SwfMatrix {
  a: number; // scaleX
  b: number; // rotateSkew0
  c: number; // rotateSkew1
  d: number; // scaleY
  tx: number; // translateX in px
  ty: number; // translateY in px
}

export interface SwfColorTransform {
  rMult: number;
  gMult: number;
  bMult: number;
  aMult: number;
  rAdd: number;
  gAdd: number;
  bAdd: number;
  aAdd: number;
}

export interface SwfHeader {
  signature: SwfCompression;
  version: number;
  compressedLength: number;
  uncompressedLength: number;
  bounds: SwfRect;
  width: number;
  height: number;
  frameRate: number;
  frameCount: number;
  backgroundColor: SwfColor;
}

export interface SwfGradientStop {
  ratio: number; // 0..1
  color: SwfColor;
}

export type SwfFillStyle =
  | { type: 'solid'; color: SwfColor }
  | {
      type: 'linearGradient' | 'radialGradient';
      matrix: SwfMatrix;
      stops: SwfGradientStop[];
      focalPoint?: number;
    }
  | {
      type: 'bitmap';
      bitmapId: number;
      matrix: SwfMatrix;
      repeat: boolean;
      smoothed: boolean;
    };

export interface SwfLineStyle {
  width: number; // px
  color: SwfColor;
}

export type SwfPathCommand =
  | { op: 'M'; x: number; y: number }
  | { op: 'L'; x: number; y: number }
  | { op: 'Q'; cx: number; cy: number; x: number; y: number };

export interface SwfShapeFillPath {
  fillStyle: SwfFillStyle;
  d: string;
  commands: SwfPathCommand[];
}

export interface SwfShapeStrokePath {
  lineStyle: SwfLineStyle;
  d: string;
  commands: SwfPathCommand[];
}

export interface SwfShape {
  id: number;
  tagCode: number;
  bounds: SwfRect;
  fills: SwfShapeFillPath[];
  strokes: SwfShapeStrokePath[];
  svgMarkup: string;
}

export interface SwfBitmap {
  id: number;
  tagCode: number;
  width: number;
  height: number;
  mimeType: string;
  dataUrl: string;
}

export interface SwfSound {
  id: number;
  formatCode: number;
  formatName: string;
  sampleRate: number;
  sampleSizeBits: number;
  stereo: boolean;
  sampleCount: number;
  durationSec: number;
  mimeType: string;
  dataUrl: string | null;
  rawBytesLength: number;
}

export interface SwfSoundEvent {
  soundId: number;
  stop: boolean;
  noMultiple: boolean;
  loopCount: number;
}

export interface SwfText {
  id: number;
  tagCode: number;
  bounds: SwfRect;
  text: string;
  variableName?: string;
  fontSize: number;
  color: SwfColor;
  align: 'left' | 'right' | 'center' | 'justify';
  multiline: boolean;
}

export interface Avm1Instruction {
  offset: number;
  code: number;
  name: string;
  args?: unknown;
  display: string;
}

export interface Avm1Program {
  instructions: Avm1Instruction[];
  pseudoAs: string;
  jsBody: string;
  rawByteLength: number;
  referencedVars: string[];
  referencedLabels: string[];
}

export interface SwfButtonRecord {
  states: {
    up: boolean;
    over: boolean;
    down: boolean;
    hitTest: boolean;
  };
  characterId: number;
  depth: number;
  matrix: SwfMatrix;
  colorTransform?: SwfColorTransform;
}

export interface SwfButtonCondition {
  flags: number;
  events: string[];
  program: Avm1Program;
}

export interface SwfButton {
  id: number;
  tagCode: number;
  records: SwfButtonRecord[];
  conditions: SwfButtonCondition[];
}

export interface SwfPlacement {
  depth: number;
  characterId: number;
  matrix: SwfMatrix;
  colorTransform?: SwfColorTransform;
  name?: string;
  ratio?: number;
  clipDepth?: number;
}

export interface SwfFrameAction {
  source: 'DoAction' | 'DoInitAction';
  spriteId?: number;
  program: Avm1Program;
}

export interface SwfFrame {
  index: number; // 0-based
  label?: string;
  placements: SwfPlacement[];
  soundEvents: SwfSoundEvent[];
  actions: SwfFrameAction[];
  keyframeDepths: number[];
  removedDepths: number[];
}

export interface SwfSprite {
  id: number;
  frameCount: number;
  frames: SwfFrame[];
}

export interface SwfTimelineCell {
  frameIndex: number;
  type: 'empty' | 'keyframe' | 'tween' | 'hold';
  characterId?: number;
  matrix?: SwfMatrix;
}

export interface SwfTimelineLayer {
  depth: number;
  name: string;
  kind: 'shape' | 'button' | 'text' | 'sprite' | 'mixed';
  characterIds: number[];
  cells: SwfTimelineCell[];
}

export interface SwfTagRecord {
  index: number;
  code: number;
  name: string;
  offset: number;
  length: number;
  summary: string;
  supported: 'full' | 'partial' | 'unsupported';
}

export interface SwfAbcInfo {
  name: string;
  byteLength: number;
  discoveredIdentifiers: string[];
}

export interface SwfCompatibilityAudit {
  score: number; // 0..100
  grade: 'S' | 'A' | 'B' | 'C';
  isAs3: boolean;
  compression: SwfCompression;
  supportedTags: number;
  partialTags: number;
  unsupportedTags: number;
  notes: string[];
  recommendations: string[];
}

export interface SwfDocument {
  fileName: string;
  header: SwfHeader;
  shapes: Record<number, SwfShape>;
  bitmaps: Record<number, SwfBitmap>;
  sounds: Record<number, SwfSound>;
  texts: Record<number, SwfText>;
  buttons: Record<number, SwfButton>;
  sprites: Record<number, SwfSprite>;
  exports: Record<number, string>;
  frames: SwfFrame[];
  layers: SwfTimelineLayer[];
  tags: SwfTagRecord[];
  abcBlocks: SwfAbcInfo[];
  metadataXml?: string;
  audit: SwfCompatibilityAudit;
}

export interface ResurrectionBundle {
  specMarkdown: string;
  actionScriptSource: string;
  standaloneHtml: string;
  runtimeJs: string;
  reactComponentTsx: string;
  originEngine: 'deterministic' | 'ai-enhanced';
  aiSummary?: string;
}

export interface BuiltinSpecimenMeta {
  id: string;
  title: string;
  subtitle: string;
  category: 'Courseware' | 'Animation' | 'Mini-Game' | 'Interactive UI';
  yearEra: string;
  url: string;
  highlights: string[];
}
