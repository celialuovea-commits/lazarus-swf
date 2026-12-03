import type { BuiltinSpecimenMeta } from './types';

// Respect Vite's `base` so specimens load under a sub-path (e.g. GitHub Pages /lazarus-swf/).
const BASE = import.meta.env?.BASE_URL ?? '/';

export const BUILTIN_SPECIMENS: BuiltinSpecimenMeta[] = [
  {
    id: 'haunted-pendulum',
    title: 'Haunted Pendulum Lab',
    subtitle: 'Interactive harmonic motion physics courseware with Play / Pause / Reset Flash buttons & chime SFX',
    category: 'Courseware',
    yearEra: 'Flash 8 (2006)',
    url: `${BASE}specimens/haunted-pendulum.swf`,
    highlights: ['CWS Zlib', '48-Frame Tween', '3 AVM1 Buttons', 'Embedded PCM Audio'],
  },
  {
    id: 'pumpkin-clicker',
    title: 'Pumpkin Clicker Hunt',
    subtitle: 'Multi-scene interactive Flash mini-game with moving targets, FrameLabel jumps & victory fanfare',
    category: 'Mini-Game',
    yearEra: 'Flash 8 (2007)',
    url: `${BASE}specimens/pumpkin-clicker.swf`,
    highlights: ['4 Interactive Scenes', 'Moving Hitboxes', 'AVM1 gotoLabel', '3 Arcade SFX'],
  },
  {
    id: 'spectral-orbs',
    title: 'Spectral Orbs Short',
    subtitle: 'Multi-layer quadratic Bézier Halloween animation with orbital MATRIX tweens & alpha transforms',
    category: 'Animation',
    yearEra: 'Flash MX / 8 (2005)',
    url: `${BASE}specimens/spectral-orbs.swf`,
    highlights: ['FWS Binary', '60-Frame Orbit', 'Bézier Vectors', 'CXFORM Alpha'],
  },
  {
    id: 'y2k-cyber-banner',
    title: 'Y2K Cyber Soundboard',
    subtitle: 'Retro 2002 Flash interactive equalizer console with 3 clickable synth modes & chiptune SFX',
    category: 'Interactive UI',
    yearEra: 'Flash 6–8 (2002)',
    url: `${BASE}specimens/y2k-cyber-banner.swf`,
    highlights: ['3 Mode Pads', 'Live Equalizer', '3 Synth Sounds', 'Scene Looping'],
  },
];
