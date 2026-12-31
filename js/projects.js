/**
 * Curated 15-project catalog & true 3D floor-plane placement using the exact
 * Blender Cycles `FISHEYE_EQUISOLID` camera transform from `fisheye-room.blend`.
 *
 * Every icon lies flat on the room's herringbone wood floor (`z = 0.38`,
 * normal = `[0, 0, 1]`) surrounding the red circular carpet, projected through
 * Blender's exact fisheye lens equation so every icon matches the room's floor
 * perspective, curvature, and framing with zero off-screen clipping and zero
 * dizzying background warping.
 */

export const BLENDER_CAMERA = {
  // Exact world-space transform extracted from `fisheye-room.blend` ("Camera")
  loc: [1.68187857, -3.61202812, 17.53022957],
  right: [0.83291847, 0.55339569, 0.00000109],
  up: [-0.508645, 0.76556319, 0.39394578],
  forward: [-0.21800707, 0.32812527, -0.91913366],
  fisheyeLens: 13.41, // mm
  sensorHalfW: 18.0, // mm (36mm sensor width, 16:9 AUTO fit)
  sensorHalfH: 10.125, // mm (20.25mm vertical sensor height at 1920x1080)
};

export const PORTRAIT_BLENDER_CAMERA = {
  // Exact world-space transform for the dedicated 960x1920 portrait Cycles render
  // showing the entire room + sunlit corner walls ("choi." left wall, "kim" right wall)
  loc: [4.0, -6.9, 21.6],
  right: [0.809017, 0.58778524, 0.0],
  up: [-0.44360718, 0.61057287, 0.65605903],
  forward: [-0.38562185, 0.53076291, -0.7547096],
  fisheyeLens: 12.4, // mm
  sensorHalfW: 9.0, // mm (18mm horizontal sensor width at 960x1920)
  sensorHalfH: 18.0, // mm (36mm VERTICAL sensor height)
};

export const ROOM_SCENE_CONFIG = {
  imageSrc: 'assets/scene/fisheye-room-bg.jpg',
  depthSrc: 'assets/scene/fisheye-depth-bg.png',
  portraitImageSrc: 'assets/scene/fisheye-portrait-bg.jpg',
  portraitDepthSrc: 'assets/scene/fisheye-portrait-depth.png',
  portraitSceneAspect: 960 / 1920,
  portraitRugUv: { cx: 0.5253, cy: 0.6225, rx: 0.215, ry: 0.095 },
  subjectPosesSrc: 'assets/scene/fisheye-subject-poses.png',
  subjectPosesDepthSrc: 'assets/scene/fisheye-subject-poses-depth.png',
  subjectCropUv: [0.33, 0.28, 0.65, 0.84],
  subjectPoseCount: 4,
  /** Encoding constant matching Cycles `pixel = clamp((1 / ViewDistance) / 0.16, 0, 1)`. */
  invDepthMax: 0.16,
  sceneAspect: 1920 / 1080,
  /** Subtle overscan covering extreme mouse-move 3D camera shift with zero edge clamping. */
  baseOverscan: 1.038,
  /** Smooth 3D camera shift in Blender world units along camera right / up axes. */
  parallaxShiftX: 0.62,
  parallaxShiftY: 0.40,
  /** Floor plane Z in Blender room units (just flush above floor z = 0.341). */
  floorZ: 0.38,
  /** Subdivisions per floor tile so straight edges bow identically to the fisheye floor. */
  subdivisionsX: 16,
  subdivisionsY: 16,
};

/**
 * Exact Blender-extracted UV crop bounds & 3D depths for real 3D-animated room props
 * (3 individually jumping floor books + 4 real Cycles 3D-animated monstera plants + desk lamp glow).
 */
export const ROOM_PROPS = {
  books: [
    {
      id: 'book1',
      src: 'assets/scene/fisheye-prop-book1.png',
      cropUv: [0.2119, 0.5961, 0.2883, 0.7345],
      cx: 0.25011,
      cy: 0.66533,
      rx: 0.036,
      ry: 0.064,
      avgDist: 22.031,
      delay: 0.18,
      hopVec: [0.011, -0.026],
      hopScale: 0.15,
      tiltAmp: 0.12,
    },
    {
      id: 'book2',
      src: 'assets/scene/fisheye-prop-book2.png',
      cropUv: [0.2124, 0.5931, 0.2852, 0.7352],
      cx: 0.24882,
      cy: 0.66416,
      rx: 0.035,
      ry: 0.064,
      avgDist: 21.574,
      delay: 0.09,
      hopVec: [0.021, -0.044],
      hopScale: 0.22,
      tiltAmp: -0.18,
    },
    {
      id: 'book3',
      src: 'assets/scene/fisheye-prop-book3.png',
      cropUv: [0.213, 0.5885, 0.2774, 0.7249],
      cx: 0.24517,
      cy: 0.65672,
      rx: 0.032,
      ry: 0.062,
      avgDist: 21.34,
      delay: 0.0,
      hopVec: [0.031, -0.064],
      hopScale: 0.28,
      tiltAmp: 0.23,
    },
  ],
  booksHitZone: { cx: 0.248, cy: 0.662, rx: 0.040, ry: 0.072, avgDist: 21.65 },
  plants: [
    {
      id: 'plant_tl1',
      src: 'assets/scene/fisheye-anim-plant_tl1.png',
      cropUv: [0.245, 0.0, 0.4788, 0.2067],
      cx: 0.36193,
      cy: 0.075,
      rx: 0.095,
      ry: 0.115,
      avgDist: 33.056,
      frames: 6,
    },
    {
      id: 'plant_tl2',
      src: 'assets/scene/fisheye-anim-plant_tl2.png',
      cropUv: [0.3905, 0.0, 0.6144, 0.1457],
      cx: 0.50242,
      cy: 0.042,
      rx: 0.090,
      ry: 0.088,
      avgDist: 32.497,
      frames: 6,
    },
    {
      id: 'plant_ll',
      src: 'assets/scene/fisheye-anim-plant_ll.png',
      cropUv: [0.0257, 0.2828, 0.1791, 0.6372],
      cx: 0.1024,
      cy: 0.46001,
      rx: 0.062,
      ry: 0.155,
      avgDist: 33.149,
      frames: 6,
    },
    {
      id: 'plant_lr',
      src: 'assets/scene/fisheye-anim-plant_lr.png',
      cropUv: [0.567, 0.7764, 0.9521, 1.0],
      cx: 0.815,
      cy: 0.905,
      rx: 0.165,
      ry: 0.130,
      avgDist: 20.526,
      frames: 6,
    },
  ],
  deskLamp: { cx: 0.131, cy: 0.201, rx: 0.034, ry: 0.064, avgDist: 35.26 },
  deskLaptop: { cx: 0.183, cy: 0.132, rx: 0.032, ry: 0.056, avgDist: 35.91 },
  dresserLamp: { cx: 0.798, cy: 0.052, rx: 0.024, ry: 0.044, avgDist: 38.5 },
  nightLamp: { cx: 0.918, cy: 0.858, rx: 0.028, ry: 0.052, avgDist: 29.5 },
  wallArtLink: {
    title: 'Wallpapers',
    url: 'https://wallpapers.williamck.com/',
    displayUrl: 'wallpapers.williamck.com',
    image: 'assets/projects/wallpapers.png',
    alt: 'Wallpapers — original 9x16 artwork gallery by William Choi-Kim',
    cardBg: '#0e0e0e',
    fit: 'cover',
  },
  wallArt: [
    { id: 'Art_Desk1', cx: 0.125, cy: 0.100, hx: 0.054, hy: 0.068, angle: -0.58, spotRx: 0.055, spotRy: 0.092, avgDist: 38.281 },
    { id: 'Art_Desk2', cx: 0.184, cy: 0.038, hx: 0.046, hy: 0.048, angle: -0.58, spotRx: 0.046, spotRy: 0.062, avgDist: 38.998 },
    { id: 'Art_Dresser', cx: 0.834, cy: 0.038, hx: 0.044, hy: 0.052, angle: 0.59, spotRx: 0.046, spotRy: 0.065, avgDist: 41.237 },
    { id: 'Art_BedSide1', cx: 0.985, cy: 0.495, hx: 0.028, hy: 0.095, angle: 0.30, spotRx: 0.032, spotRy: 0.095, avgDist: 43.435 },
    { id: 'Art_BedSide2', cx: 0.988, cy: 0.695, hx: 0.024, hy: 0.090, angle: 0.26, spotRx: 0.028, spotRy: 0.090, avgDist: 38.06 },
  ],
};

export const PORTRAIT_ROOM_PROPS = {
  books: [
    {
      id: 'book1',
      src: 'assets/scene/fisheye-portrait-book1.png',
      cropUv: [0.0426, 0.5903, 0.1873, 0.6654],
      cx: 0.11494,
      cy: 0.62787,
      rx: 0.0753,
      ry: 0.039,
      avgDist: 25.955,
      delay: 0.18,
      hopVec: [0.018, -0.014],
      hopScale: 0.15,
      tiltAmp: 0.12,
    },
    {
      id: 'book2',
      src: 'assets/scene/fisheye-portrait-book2.png',
      cropUv: [0.047, 0.5892, 0.1824, 0.6642],
      cx: 0.11475,
      cy: 0.62667,
      rx: 0.0704,
      ry: 0.039,
      avgDist: 25.499,
      delay: 0.09,
      hopVec: [0.032, -0.024],
      hopScale: 0.22,
      tiltAmp: -0.18,
    },
    {
      id: 'book3',
      src: 'assets/scene/fisheye-portrait-book3.png',
      cropUv: [0.0519, 0.5874, 0.1695, 0.6583],
      cx: 0.1107,
      cy: 0.62284,
      rx: 0.0611,
      ry: 0.0369,
      avgDist: 25.269,
      delay: 0.0,
      hopVec: [0.048, -0.036],
      hopScale: 0.28,
      tiltAmp: 0.23,
    },
  ],
  booksHitZone: { cx: 0.114, cy: 0.626, rx: 0.088, ry: 0.048, avgDist: 25.55 },
  plants: [
    {
      id: 'plant_tl1',
      src: 'assets/scene/fisheye-portrait-plant_tl1.png',
      cropUv: [0.1251, 0.2699, 0.5022, 0.4564],
      cx: 0.31366,
      cy: 0.36316,
      rx: 0.17,
      ry: 0.084,
      avgDist: 38.072,
      frames: 6,
    },
    {
      id: 'plant_tl2',
      src: 'assets/scene/fisheye-portrait-plant_tl2.png',
      cropUv: [0.3521, 0.2739, 0.7056, 0.4412],
      cx: 0.52884,
      cy: 0.35753,
      rx: 0.16,
      ry: 0.076,
      avgDist: 37.726,
      frames: 6,
    },
    {
      id: 'plant_lr',
      src: 'assets/scene/fisheye-portrait-plant_lr.png',
      cropUv: [0.5984, 0.6522, 1.0, 0.9816],
      cx: 0.79921,
      cy: 0.81687,
      rx: 0.18,
      ry: 0.148,
      avgDist: 21.512,
      frames: 6,
    },
  ],
  deskLamp: { cx: -1.0, cy: -1.0, rx: 0.001, ry: 0.001, avgDist: 40.0 },
  deskLaptop: { cx: 0.028, cy: 0.3817, rx: 0.095, ry: 0.055, avgDist: 40.301 },
  dresserLamp: { cx: 0.9927, cy: 0.3606, rx: 0.075, ry: 0.045, avgDist: 42.392 },
  nightLamp: { cx: -1.0, cy: -1.0, rx: 0.001, ry: 0.001, avgDist: 40.0 },
  wallArtLink: ROOM_PROPS.wallArtLink,
  wallArt: [
    { id: 'Art_Desk2_Frame', cx: 0.0442, cy: 0.3222, hx: 0.058, hy: 0.046, angle: -0.35, spotRx: 0.075, spotRy: 0.055, avgDist: 42.621 },
    { id: 'Art_Dresser_Frame', cx: 0.9857, cy: 0.3365, hx: 0.032, hy: 0.056, angle: 0.35, spotRx: 0.065, spotRy: 0.058, avgDist: 44.578 },
  ],
};

export const FISHEYE_CONFIG = ROOM_SCENE_CONFIG;

/**
 * Five thematic floor clusters drawn with hand-drawn white chalk/ink outlines
 * and italic Libre Caslon Condensed labels around their grouped icons.
 */
export const PROJECT_GROUPS = [
  { id: 'audio', label: 'audio', labelSide: 'top-left', seed: 1.7 },
  { id: 'ai', label: 'ai', labelSide: 'top', seed: 3.1 },
  { id: 'research', label: 'research', labelSide: 'top-right', seed: 4.9 },
  { id: 'utilities', label: 'utilities', labelSide: 'right', seed: 6.4 },
  { id: 'orgs', label: 'orgs', labelSide: 'bottom-left', seed: 8.2 },
];

/**
 * All 16 curated projects arranged in 5 spatial clusters on the open
 * herringbone wood floor (`z = 0.38`, flat normal `[0, 0, 1]`) surrounding
 * the red circular carpet (`r = 9.4`):
 *  - audio     (upper-left):  empire-vis, ep1, record, pythagora
 *  - ai        (top-center):  snickerdoodle, oswin
 *  - research  (upper-right): cycles, cbn2path, smilesdb
 *  - utilities (right):       swoosh, hewwo-html, chitter, pookbook
 *  - orgs      (lower-left):  hwalgi, empty-streets, passionfruit
 */
export const PROJECTS = [
  // ---- AUDIO (Upper-Left) ----
  {
    slug: 'ep1',
    group: 'audio',
    title: 'EP1 OS',
    subtitle: 'Open-source firmware for the Sonicware ELZ_1 Play.',
    year: '2025',
    category: 'Firmware · Audio Hardware',
    url: 'https://ep1.choi.kim/',
    displayUrl: 'ep1.choi.kim',
    repoUrl: 'https://github.com/rockwillck/ep1',
    image: 'assets/projects/ep1.png',
    fit: 'cover',
    cardBg: '#000000',
    alt: 'EP1 OS — synthesizer firmware interface showing 4-track tape looper and waveform engines',
    summary:
      'A drop-in open-source firmware replacement that turns the portable Sonicware ELZ_1 Play synthesizer into a self-contained groovebox.',
    details: [
      'Introduces a 4-track tape looper with nondestructive effects, an 8-engine Synth Lab, velocity-layered SD/SFZ multisampler, physical string modeling, and a polyphonic endless sequencer.',
      'Features a custom RGB565 hardware display system designed around four color-coded rotary encoders.',
    ],
    favicon: 'assets/favicons/ep1.png',
    favBg: '#000000',
    favPad: 0,
    floorPos: [-9.8, 8.6, 0.38],
    halfSize: 1.66,
    yawDeg: -7,
  },
  {
    slug: 'empire-vis',
    group: 'audio',
    title: 'Empire Music Visualizer',
    subtitle: 'Audio-reactive Empire State Building music visualizer in the browser.',
    year: '2026',
    category: 'Audio · Web Visualizer',
    url: 'https://empire.rockwill.dev/',
    displayUrl: 'empire.rockwill.dev',
    repoUrl: 'https://github.com/rockwillck/empire_vis',
    image: 'assets/projects/empire-vis.jpg',
    fit: 'cover',
    cardBg: '#121316',
    alt: 'Empire Music Visualizer — monochrome Empire State Building web audio visualizer',
    summary:
      'An interactive browser-based music visualizer pairing monochrome Empire State Building footage with live audio uploads or a built-in demo track.',
    details: [
      'Upload any local audio file or click Play for an instant demo directly in the browser.',
      'Hosted live at empire.rockwill.dev with source code on GitHub.',
    ],
    favicon: 'assets/favicons/empire-vis.png',
    favBg: '#121316',
    favPad: 0,
    floorPos: [-16.0, 9.6, 0.38],
    halfSize: 1.68,
    yawDeg: 7,
  },
  {
    slug: 'record',
    group: 'audio',
    title: 'Record.',
    subtitle: 'Minimal voice recording and transcription.',
    year: '2025',
    category: 'Audio · Web App',
    url: 'https://record.choi.kim/',
    displayUrl: 'record.choi.kim',
    image: 'assets/projects/record.png',
    fit: 'cover',
    cardBg: '#ffffff',
    alt: 'Record. — stark black-and-white voice recorder interface',
    summary:
      'A stripped-back progressive web app for capturing voice memos and turning them straight into readable transcripts.',
    details: [
      'Installable to the home screen with an uncluttered, high-contrast split interface focused on capturing a thought in a single tap.',
      'Handles recording, playback, renaming, and automatic transcription with zero extraneous chrome.',
    ],
    favicon: 'assets/favicons/record.svg',
    favBg: '#ffffff',
    favPad: 0,
    floorPos: [-15.2, 2.6, 0.38],
    halfSize: 1.68,
    yawDeg: -10,
  },
  {
    slug: 'pythagora',
    group: 'audio',
    title: 'Pythagora',
    subtitle: 'Write music with math.',
    year: '2025',
    category: 'Music · Creative Tool',
    url: 'https://pythagora.choi.kim/',
    displayUrl: 'pythagora.choi.kim',
    image: 'assets/projects/pythagora.png',
    fit: 'cover',
    cardBg: '#0c0c10',
    alt: 'Pythagora — parametric mathematical equation tracks beside a colorful piano roll',
    summary:
      'Transforms parametric mathematical equations into classical piano music with set-notation domain intervals, tied harmonics, and an interactive piano roll.',
    details: [
      'Layer multiple mathematical tracks—trigonometric waves, polynomials, and modular functions—and audition them live on the web or desktop.',
      'Bridges mathematical notation and musical composition in a tactile, immediate workspace.',
    ],
    favicon: 'assets/favicons/pythagora.svg',
    favBg: '#000000',
    favPad: 0.04,
    floorPos: [-11.4, -1.6, 0.38],
    halfSize: 1.66,
    yawDeg: 8,
  },

  // ---- AI (Top-Center) ----
  {
    slug: 'snickerdoodle',
    group: 'ai',
    title: 'snickerdoodle',
    subtitle: 'A from-scratch Text-to-Speech model under 26M parameters built natively for NPU & CPU.',
    year: '2026',
    category: 'Voice AI · NPU / CPU',
    url: 'https://snickerdoodle.choi.kim/',
    displayUrl: 'snickerdoodle.choi.kim',
    repoUrl: 'https://github.com/rockwillck/snickerdoodle',
    image: 'assets/projects/snickerdoodle.png',
    fit: 'contain',
    cardBg: '#ffffff',
    alt: 'Snickerdoodle — open-source NPU-native Text-to-Speech model demo page',
    summary:
      'A from-scratch Text-to-Speech model under 26M parameters (25.59M total, 28.81 MiB QDQ INT8) built natively for the AMD XDNA 2 NPU and running fast on plain CPUs too.',
    details: [
      'Runs 6.8× to 10× real-time on CPU and up to 8.1× real-time on NPU with expressive output straight from plain English text.',
      'No markup tags, no cloud API, no GPU required, and no third-party pretrained TTS weights.',
    ],
    favicon: 'assets/favicons/snickerdoodle.png',
    favBg: '#ffffff',
    favPad: 0.08,
    floorPos: [-4.4, 14.8, 0.38],
    halfSize: 1.70,
    yawDeg: -6,
  },
  {
    slug: 'oswin',
    group: 'ai',
    title: 'Oswin',
    subtitle: 'Your editor, not your ghostwriter.',
    year: '2025',
    category: 'Writing Tool',
    url: 'https://oswinai.com/',
    displayUrl: 'oswinai.com',
    image: 'assets/projects/oswin.png',
    fit: 'contain',
    cardBg: '#eeede7',
    alt: 'Oswin — AI literary editor interface with Vermeer’s A Lady Writing',
    summary:
      'An editorial assistant built for writers and researchers who want substantive feedback without surrendering their voice.',
    details: [
      'Accepts manuscripts from PDF, Word, Google Docs, or Substack and reads for literary devices, structural clarity, continuity, and overwriting.',
      'Designed around restraint—acting as a careful developmental editor rather than a text generator.',
    ],
    favicon: 'assets/favicons/oswin.png',
    favBg: '#eeede7',
    favPad: 0.04,
    floorPos: [1.4, 17.6, 0.38],
    halfSize: 1.72,
    yawDeg: 6,
  },

  // ---- RESEARCH (Upper-Right) ----
  {
    slug: 'cycles',
    group: 'research',
    title: 'Cycles',
    subtitle: 'Body awareness, elevated — a private body pattern tracking app.',
    year: '2025',
    category: 'Health · Web App',
    url: 'https://trackyourcycles.com/',
    displayUrl: 'trackyourcycles.com',
    image: 'assets/projects/cycles.png',
    fit: 'cover',
    cardBg: '#09090b',
    alt: 'Cycles — body awareness and pattern tracking web application',
    summary:
      'A privacy-first body pattern tracking web app built to uncover relationships across symptoms, rhythms, and daily health logs.',
    details: [
      'Highlights meaningful patterns clearly so you can share accurate longitudinal context with a medical professional.',
      'Designed around calm typography, fast logging, and full ownership of personal health information.',
    ],
    favicon: 'assets/favicons/cycles.webp',
    favBg: '#09090b',
    favPad: 0,
    floorPos: [11.6, 18.2, 0.38],
    halfSize: 1.66,
    yawDeg: 5,
  },
  {
    slug: 'cbn2path',
    group: 'research',
    title: 'CBN2Path',
    subtitle: 'Conjunctive Bayesian Networks for cancer progression pathways.',
    year: '2025',
    category: 'Bioconductor · F1000Research',
    url: 'https://f1000research.com/articles/14-834',
    displayUrl: 'f1000research.com/articles/14-834',
    repoUrl: 'https://github.com/rockwillck/CBN2Path/',
    image: 'assets/projects/cbn2path.png',
    fit: 'contain',
    cardBg: '#ffffff',
    favicon: 'assets/favicons/cbn2path.svg',
    favBg: '#ffffff',
    favPad: 0.06,
    alt: 'CBN2Path — R and Bioconductor package published in F1000Research',
    summary:
      'An R/Bioconductor package co-authored with Sayed-Rzgar Hosseini and published in F1000Research (14:834), providing a unifying interface for quantifying, analyzing, and visualizing cancer progression pathways.',
    details: [
      'Integrates multiple Conjunctive Bayesian Network formulations (CT-CBN, H-CBN, B-CBN, R-CBN) under standardized input and output formats.',
      'Supports pathway probability estimation, evolutionary predictability metrics, and fitness landscape visualization across cross-sectional genomic datasets.',
    ],
    floorPos: [6.8, 14.4, 0.38],
    halfSize: 1.74,
    yawDeg: -8,
  },
  {
    slug: 'smilesdb',
    group: 'research',
    title: 'SmilesDB',
    subtitle: 'A SMILES-first molecular database API.',
    year: '2024',
    category: 'Chemistry · API',
    url: 'https://smilesdb.org/',
    displayUrl: 'smilesdb.org',
    repoUrl: 'https://github.com/rockwillck/SmilesDB',
    image: 'assets/projects/smilesdb.png',
    fit: 'cover',
    cardBg: '#123321',
    alt: 'SmilesDB — emerald molecular database landing page',
    summary:
      'A fast, queryable molecular database and API indexed directly around SMILES notation for chemical structures.',
    details: [
      'Built to make looking up chemical structures, properties, and identifiers effortless from scripts, notebooks, and web applications.',
      'Developed as a lightweight, developer-friendly companion for computational chemistry and cheminformatics workflows.',
    ],
    favicon: 'assets/favicons/smilesdb.svg',
    favBg: '#123b24',
    favPad: 0.16,
    floorPos: [12.0, 11.4, 0.38],
    halfSize: 1.72,
    yawDeg: 7,
  },

  // ---- UTILITIES (Right / Lower-Right) ----
  {
    slug: 'swoosh',
    group: 'utilities',
    title: 'SWOOSH',
    subtitle: 'SWOOSH is a lightweight, minimalist, mouse-tracking screen recorder.',
    year: '2024',
    category: 'Python · Web',
    url: 'https://www.rockwill.dev/swoosh/',
    displayUrl: 'rockwill.dev/swoosh',
    repoUrl: 'https://github.com/rockwillck/swoosh',
    image: 'assets/projects/swoosh.jpg',
    fit: 'cover',
    cardBg: '#111111',
    alt: 'SWOOSH — project preview',
    summary: 'SWOOSH is a lightweight, minimalist, mouse-tracking screen recorder.',
    details: [
      'Live deployment hosted at rockwill.dev/swoosh, with full source code available on GitHub.',
    ],
    favicon: 'assets/favicons/swoosh.svg',
    favBg: '#faf7f0',
    favPad: 0.18,
    floorPos: [15.0, 6.4, 0.38],
    halfSize: 1.62,
    yawDeg: -6,
  },
  {
    slug: 'hewwo-html',
    group: 'utilities',
    title: 'hewwo-html',
    subtitle: 'VS Code extension for instant HTML, CSS, and JavaScript boilerplate.',
    year: '2023',
    category: 'VS Code Extension · TypeScript',
    url: 'https://marketplace.visualstudio.com/items?itemName=WilliamChoi-Kim.hewwo-html',
    displayUrl: 'marketplace.visualstudio.com',
    repoUrl: 'https://github.com/rockwillck/hewwo-html',
    image: 'assets/projects/hewwo-html.jpg',
    fit: 'cover',
    cardBg: '#ffffff',
    alt: 'Hewwo HTML — Visual Studio Code boilerplate generator extension',
    summary:
      'A lightweight Visual Studio Code extension on the Microsoft Marketplace for scaffolding clean HTML, CSS, and JavaScript starter files straight from the Command Palette.',
    details: [
      'Includes commands to generate a complete index.html + main.js + style.css starter trio, create standalone HTML documents, or fill the active editor with boilerplate.',
      'Published under WilliamChoi-Kim.hewwo-html on the Visual Studio Marketplace.',
    ],
    favicon: 'assets/favicons/hewwo-html.png',
    favBg: '#c92d7b',
    favPad: 0,
    floorPos: [10.6, 5.4, 0.38],
    halfSize: 1.66,
    yawDeg: 9,
  },
  {
    slug: 'chitter',
    group: 'utilities',
    title: 'Chitter',
    subtitle: 'Air-gapped optical file transfer with a desktop pet.',
    year: '2025',
    category: 'Utility · Experimental',
    url: 'https://chitter.choi.kim/',
    displayUrl: 'chitter.choi.kim',
    image: 'assets/projects/chitter.png',
    fit: 'cover',
    cardBg: '#0c0904',
    alt: 'Chitter — amber retro terminal interface with ASCII desktop pet and QR transmitter',
    summary:
      'Moves files across air-gapped devices by compressing payloads into animated optical QR code streams—shepherded by a small ASCII companion.',
    details: [
      'Encodes dropped files into CRC32-verified chunks broadcast visually from one screen and decoded through another device’s camera.',
      'Styled after monochrome phosphor terminals with switchable amber, green, cyan, and mono palettes.',
    ],
    favicon: 'assets/favicons/chitter.svg',
    favBg: '#0c0904',
    favPad: 0.1,
    floorPos: [13.4, 1.0, 0.38],
    halfSize: 1.62,
    yawDeg: -5,
  },
  {
    slug: 'pookbook',
    group: 'utilities',
    title: 'pookbook',
    subtitle: 'The simple, capable notes app for on-the-go.',
    year: '2025',
    category: 'Desktop App · Productivity',
    url: 'https://pookbook.choi.kim/',
    displayUrl: 'pookbook.choi.kim',
    image: 'assets/projects/pookbook.png',
    fit: 'cover',
    cardBg: '#090a0f',
    alt: 'pookbook — dark editorial landing page with bold wordmark and sleeping mascot',
    summary:
      'A local-first notes workspace and productivity browser built for Markdown, EPUBs, PDFs, code, and rich media—all organized inside your existing folders.',
    details: [
      'Keeps every note, reference document, canvas, and web tab anchored directly to your local file system without proprietary lock-in.',
      '100% free and distributed on the Microsoft Store for Windows.',
    ],
    favicon: 'assets/favicons/pookbook.png',
    favBg: '#ffffff',
    favPad: 0.14,
    floorPos: [9.4, -2.8, 0.38],
    halfSize: 1.64,
    yawDeg: 7,
  },

  // ---- ORGS (Lower-Left) ----
  {
    slug: 'hwalgi',
    group: 'orgs',
    title: 'Hwalgi',
    subtitle: 'Empowering student voices.',
    year: '2024',
    category: 'Publishing · Nonprofit',
    url: 'https://www.hwalgi.org/',
    displayUrl: 'hwalgi.org',
    image: 'assets/projects/hwalgi.jpg',
    fit: 'cover',
    cardBg: '#0e0e0e',
    alt: 'Hwalgi — bold orange typographic wordmark on deep black background',
    summary:
      'A nonprofit student publishing platform and custom content management system dedicated to thoughtful, uncompromised student essays.',
    details: [
      'Built from scratch to give young writers a crisp editorial home with custom imprints, topic tags, and direct submissions.',
      'Free to read and publish, focused on independent student journalism and modern discourse.',
    ],
    favicon: 'assets/favicons/hwalgi.png',
    favBg: '#111111',
    favPad: 0.18,
    floorPos: [-15.8, -6.4, 0.38],
    halfSize: 1.66,
    yawDeg: -10,
  },
  {
    slug: 'empty-streets',
    group: 'orgs',
    title: 'The Empty Streets',
    subtitle: 'Help support survivors of human trafficking.',
    year: '2024',
    category: 'Nonprofit · Advocacy',
    url: 'https://theemptystreets.org/',
    displayUrl: 'theemptystreets.org',
    image: 'assets/projects/empty-streets.png',
    fit: 'cover',
    cardBg: '#ffffff',
    alt: 'The Empty Streets — photography collage supporting survivors of human trafficking',
    summary:
      'A youth-led organization raising awareness and mobilizing support for survivors of human trafficking.',
    details: [
      'Hosted live at theemptystreets.org.',
    ],
    favicon: 'assets/favicons/empty-streets.png',
    favBg: '#000000',
    favPad: 0.08,
    floorPos: [-9.2, -14.8, 0.38],
    halfSize: 1.66,
    yawDeg: 6,
  },
  {
    slug: 'passionfruit',
    group: 'orgs',
    title: 'Passionfruit Magazine',
    subtitle: 'A magazine for queer writers and artists.',
    year: '2025',
    category: 'Publishing · Literary Magazine',
    url: 'https://www.passionfruitmag.com/',
    displayUrl: 'passionfruitmag.com',
    image: 'assets/projects/passionfruit.png',
    fit: 'cover',
    cardBg: '#ffffff',
    alt: 'Passionfruit Magazine — literary and visual arts magazine for queer writers and artists',
    summary:
      'An independent literary and visual arts magazine showcasing queer writers and artists.',
    details: [
      'Explore published issues, submission prompts, and the editorial board at passionfruitmag.com.',
    ],
    favicon: 'assets/favicons/passionfruit.png',
    favBg: '#ffffff',
    favPad: 0.08,
    floorPos: [-3.4, -11.4, 0.38],
    halfSize: 1.66,
    yawDeg: -7,
  },
];

export function getProjectBySlug(slug) {
  return PROJECTS.find((p) => p.slug === slug) ?? null;
}

/**
 * Merges optional Markdown frontmatter overrides (`favicon`, `favBg`, `favPad`,
 * `image`, `fit`, `cardBg`, `alt`, `title`, `subtitle`, `year`, `category`,
 * `url`, `displayUrl`, `repoUrl`, `hideHero`, etc.) cleanly onto a base project.
 */
export function mergeProjectMeta(project, meta) {
  if (!meta || typeof meta !== 'object') return project;
  const merged = { ...project };
  const strKeys = [
    'title',
    'subtitle',
    'year',
    'category',
    'url',
    'displayUrl',
    'repoUrl',
    'image',
    'fit',
    'cardBg',
    'alt',
    'favBg',
    'favInk',
    'monogram',
    'glyph',
  ];
  for (const k of strKeys) {
    if (meta[k] !== undefined && meta[k] !== '') {
      merged[k] = String(meta[k]);
    }
  }
  if (meta.favicon !== undefined) {
    const fv = String(meta.favicon).trim();
    if (!fv || fv === 'none' || meta.favicon === false) {
      delete merged.favicon;
    } else {
      merged.favicon = fv;
    }
  }
  if (meta.favPad !== undefined && meta.favPad !== '') {
    const pad = Number(meta.favPad);
    if (Number.isFinite(pad)) merged.favPad = pad;
  }
  if (meta.hideHero !== undefined) {
    merged.hideHero = Boolean(meta.hideHero);
  }
  return merged;
}

// ---------- 3D Vector & Exact Blender FISHEYE_EQUISOLID Projection Helpers ----------

function vSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function vAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function vScale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}
function vDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vNorm(a) {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function computeRoomCoverScale(aspect, config = ROOM_SCENE_CONFIG) {
  const { sceneAspect, baseOverscan } = config;
  if (aspect >= sceneAspect) {
    return {
      scaleX: 1 / baseOverscan,
      scaleY: (sceneAspect / aspect) / baseOverscan,
    };
  }
  return {
    scaleX: (aspect / sceneAspect) / baseOverscan,
    scaleY: 1 / baseOverscan,
  };
}

export function projectRoomPointToNdc(worldPos, camPos, scaleX, scaleY, cam = BLENDER_CAMERA) {
  const rel = vSub(worldPos, camPos);
  const xc = vDot(rel, cam.right);
  const yc = vDot(rel, cam.up);
  const zc = vDot(rel, cam.forward);
  const rxy = Math.hypot(xc, yc);
  const theta = Math.atan2(rxy, zc);
  const rMm = 2.0 * cam.fisheyeLens * Math.sin(theta * 0.5);
  const dirX = rxy > 1e-6 ? xc / rxy : 0;
  const dirY = rxy > 1e-6 ? yc / rxy : 0;
  const imgNdcX = (rMm * dirX) / cam.sensorHalfW;
  const imgNdcY = (rMm * dirY) / cam.sensorHalfH;
  return [imgNdcX / scaleX, imgNdcY / scaleY, Math.hypot(xc, yc, zc)];
}

export function unprojectNdcToRoomRay(ndcX, ndcY, scaleX, scaleY, cam = BLENDER_CAMERA) {
  const xMm = ndcX * scaleX * cam.sensorHalfW;
  const yMm = ndcY * scaleY * cam.sensorHalfH;
  const rMm = Math.hypot(xMm, yMm);
  const sinHalf = rMm / (2.0 * cam.fisheyeLens);
  if (sinHalf >= 0.999) return null;
  const theta = 2.0 * Math.asin(sinHalf);
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const dirX = rMm > 1e-6 ? xMm / rMm : 0;
  const dirY = rMm > 1e-6 ? yMm / rMm : 0;

  const ray = vAdd(
    vAdd(vScale(cam.right, sinT * dirX), vScale(cam.up, sinT * dirY)),
    vScale(cam.forward, cosT)
  );
  return vNorm(ray);
}

/**
 * Builds responsive flat-on-the-floor 3D tile geometry for all 15 projects.
 *
 * - On standard 16:10..16:9 widescreen (`aspect ∈ [1.54, 1.86]`), uses the
 *   hand-tuned open-floorboat positions around the red carpet (verified clear
 *   of every piece of furniture and all 4 mouse-parallax corners).
 * - On ANY other aspect ratio (ultrawide `21:9`, `4:3`, `1:1` square, split-
 *   screen, tablet, or portrait mobile), runs a fast deterministic 2D screen-
 *   space relaxation solver (clamping strictly inside safe margins including
 *   mouse parallax, excluding William's center silhouette, and enforcing zero
 *   pairwise overlap) and raycasts every tile straight onto the real Blender
 *   floor plane (`z = 0.38` / `0.58`) so ZERO icons ever clip off-screen!
 */
export function buildFloorObjectsLayout(projects, aspect, config = ROOM_SCENE_CONFIG, cam = BLENDER_CAMERA) {
  const { scaleX, scaleY } = computeRoomCoverScale(aspect, config);
  const normal = [0, 0, 1];

  // Floor-plane right axis aligned cleanly with screen horizontal
  let baseRight = vSub(cam.right, vScale(normal, vDot(cam.right, normal)));
  baseRight = vNorm(baseRight);
  const baseUp = vNorm(vCross(normal, baseRight));

  const isPortrait = aspect < 0.88;
  const isStandardDesktop = aspect >= 1.54 && aspect <= 1.86;

  // Portrait/mobile layout using the dedicated 960x1920 Cycles room (full room + "choi. kim" corner walls):
  // All 16 projects form TWO concentric rings of curved arc-trapezoids (annular sectors) hugging the
  // circular red rug (r = 9.4) flat on the herringbone floor:
  //   - Inner Ring (8 sectors): r ∈ [9.80, 12.60]
  //   - Outer Ring (8 sectors): r ∈ [13.10, 15.85]
  // Ordered by importance from closest to camera (bottom foreground arcs) to farthest (upper arcs),
  // with crisp floor gaps at 3 o'clock & 9 o'clock so zero tiles clip even on narrow 9:19.5 phones
  // and the floor books, plants, desk, bookshelf, and "choi. kim" corner walls stay clear!
  if (isPortrait) {
    const pCam = PORTRAIT_BLENDER_CAMERA;
    const pAspect = config.portraitSceneAspect || 0.5;
    const { scaleX: pScaleX, scaleY: pScaleY } = computeRoomCoverScale(aspect, {
      ...config,
      sceneAspect: pAspect,
    });
    let pBaseRight = vSub(pCam.right, vScale(normal, vDot(pCam.right, normal)));
    pBaseRight = vNorm(pBaseRight);
    const pBaseUp = vNorm(vCross(normal, pBaseRight));

    const DEG = Math.PI / 180;
    // Screen-RIGHT world angle = 36 deg, Screen-UP = 126 deg, Screen-DOWN = -54 deg
    // 8 sector centers symmetrically straddling the horizontal & vertical axes (gaps at 3 & 9 o'clock!):
    //   Lower semicircle (closest to camera, left -> right): s0=-121.5, s1=-76.5, s2=-31.5, s3=+13.5
    //   Upper semicircle (farther from camera, left -> right): s4=+193.5, s5=+148.5, s6=+103.5, s7=+58.5
    // [ring (0=inner, 1=outer), centerDeg, spanDeg, isUpper]
    const arcSlots = {
      // Tier 1 (most important — bottom foreground arcs closest to camera!)
      'ep1':           [0,  -76.5, 38.0, false],
      'snickerdoodle': [0,  -31.5, 38.0, false],
      'oswin':         [1,  -76.5, 38.5, false],
      'cbn2path':      [1,  -31.5, 38.5, false],
      'smilesdb':      [0,   13.5, 37.5, false],
      // Tier 2 (middle — flanks & mid-upper inner ring)
      'pythagora':     [0, -121.5, 37.5, false],
      'cycles':        [1,   13.5, 37.5, false],
      'pookbook':      [1, -115.5, 34.0, false], // Slightly trimmed right of the 3 jumping books at -138°!
      'hewwo-html':    [0,   58.5, 37.5, true],
      'hwalgi':        [0,  193.5, 37.5, true],
      'passionfruit':  [0,  103.5, 38.0, true],
      // Tier 3 (farthest — upper/back outer ring below plants & bookshelf)
      'record':        [0,  148.5, 38.0, true],
      'swoosh':        [1,   58.5, 37.5, true],
      'chitter':       [1,  103.5, 38.5, true],
      'empire-vis':    [1,  148.5, 38.5, true],
      'empty-streets': [1,  193.5, 36.5, true],
    };

    const floorPlaneZ = config.floorZ;
    const rings = [
      { rInner: 9.75, rOuter: 12.35 },
      { rInner: 12.80, rOuter: 15.30 },
    ];

    const tiles = projects.map((project, index) => {
      const slot = arcSlots[project.slug] || [0, -76.5, 38.0, false];
      const { rInner, rOuter } = rings[slot[0]];
      const rMid = 0.5 * (rInner + rOuter);
      const rDepth = rOuter - rInner;
      const thMid = slot[1] * DEG;
      const halfSpan = (slot[2] * 0.5) * DEG;
      const isUpper = Boolean(slot[3]);

      // Orient left-to-right visually in BOTH semicircles so favicons are never upside-down or mirrored!
      // Upper semicircle: left is larger angle (thMid + halfSpan), right is smaller angle (thMid - halfSpan).
      // Lower semicircle: left is smaller angle (thMid - halfSpan), right is larger angle (thMid + halfSpan).
      const thetaLeft = isUpper ? thMid + halfSpan : thMid - halfSpan;
      const thetaRight = isUpper ? thMid - halfSpan : thMid + halfSpan;
      const flipV = isUpper ? 1.0 : -1.0;

      // Isotropic arc aspect = arc length at mid-radius divided by radial depth
      const arcChord = rMid * (halfSpan * 2.0);
      const arcAspect = Math.max(1.15, arcChord / Math.max(0.5, rDepth));

      const pos = [Math.cos(thMid) * rMid, Math.sin(thMid) * rMid, floorPlaneZ];
      const halfSize = rDepth * 0.52;

      // Local tangent right/up axes for smooth click-to-zoom morphing
      const tanSign = isUpper ? -1.0 : 1.0;
      const rightAxis = vNorm([-Math.sin(thMid) * tanSign, Math.cos(thMid) * tanSign, 0]);
      const upAxis = vNorm(vCross(normal, rightAxis));
      const [restNdcX, restNdcY, restDist] = projectRoomPointToNdc(pos, pCam.loc, pScaleX, pScaleY, pCam);

      return {
        index,
        project,
        pos,
        rightAxis,
        upAxis,
        normal,
        halfSize,
        restNdcX,
        restNdcY,
        restDist,
        arc: {
          rInner,
          rOuter,
          rMid,
          thMid,
          halfSpan,
          thetaLeft,
          thetaRight,
          flipV,
          aspect: arcAspect,
        },
      };
    });

    return { tiles, scaleX: pScaleX, scaleY: pScaleY, isPortrait: true, camera: pCam, sceneAspect: pAspect };
  }

  // Estimate tile visual half-size in NDC so relaxation guarantees zero corner clipping
  const tileNdcHalfY = Math.min(0.098, 0.076 / Math.max(0.65, scaleY));
  const tileNdcHalfX = tileNdcHalfY / Math.max(0.35, aspect);

  // Compute safe screen center bounds leaving margin for tile corner + full mouse parallax shift
  const parallaxMarginX = 0.050 / Math.max(0.4, scaleX);
  const parallaxMarginY = 0.042 / Math.max(0.4, scaleY);
  const maxCx = Math.max(0.58, 0.94 - tileNdcHalfX * 1.25 - parallaxMarginX);
  const maxCy = Math.max(0.58, 0.94 - tileNdcHalfY * 1.25 - parallaxMarginY);

  // William's center silhouette + "click me" arc exclusion ellipse in screen NDC
  const willRx = Math.min(0.42, Math.max(0.14, 0.165 / Math.max(0.32, scaleX) + tileNdcHalfX * 0.95));
  const willRy = Math.min(0.46, Math.max(0.24, 0.245 / Math.max(0.55, scaleY) + tileNdcHalfY * 0.95));

  // Build seed screen positions for responsive relaxation when outside standard 16:10..16:9
  let solvedPositions = null;
  if (!isStandardDesktop) {
    const pts = projects.map((project) => {
      const [nx, ny] = projectRoomPointToNdc(project.floorPos, cam.loc, scaleX, scaleY, cam);
      const overX = Math.max(1.0, Math.abs(nx) / maxCx);
      const overY = Math.max(1.0, Math.abs(ny) / maxCy);
      return [nx / overX, ny / overY];
    });

    // Pairwise minimum separation in aspect-corrected isotropic screen space
    const sameSepY = tileNdcHalfY * 2.80;
    const sameSepX = tileNdcHalfX * 2.80;
    const diffSepY = tileNdcHalfY * 3.15;
    const diffSepX = tileNdcHalfX * 3.15;

    for (let iter = 0; iter < 90; iter++) {
      // 1) Pairwise non-overlap repulsion (stronger between different groups)
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const sameGroup = projects[i].group && projects[i].group === projects[j].group;
          const sepX = sameGroup ? sameSepX : diffSepX;
          const sepY = sameGroup ? sameSepY : diffSepY;
          const dx = (pts[j][0] - pts[i][0]) / sepX;
          const dy = (pts[j][1] - pts[i][1]) / sepY;
          const d = Math.hypot(dx, dy);
          if (d < 1.0) {
            const nx = d > 1e-4 ? dx / d : Math.cos(i * 2.1 + j);
            const ny = d > 1e-4 ? dy / d : Math.sin(i * 2.1 + j);
            const push = (1.0 - d) * 0.55;
            pts[i][0] -= nx * push * sepX;
            pts[i][1] -= ny * push * sepY;
            pts[j][0] += nx * push * sepX;
            pts[j][1] += ny * push * sepY;
          }
        }
      }

      // 2) Keep strictly clear of William in the center
      for (let i = 0; i < pts.length; i++) {
        const ex = pts[i][0] / willRx;
        const ey = (pts[i][1] + 0.02) / willRy;
        const ed = Math.hypot(ex, ey);
        if (ed < 1.0) {
          const ux = ed > 1e-4 ? ex / ed : (i % 2 === 0 ? 1 : -1);
          const uy = ed > 1e-4 ? ey / ed : 0.2;
          pts[i][0] = ux * willRx * 1.02;
          pts[i][1] = uy * willRy * 1.02 - 0.02;
        }
      }

      // 3) Clamp strictly inside safe visible screen margins
      for (let i = 0; i < pts.length; i++) {
        pts[i][0] = Math.max(-maxCx, Math.min(maxCx, pts[i][0]));
        pts[i][1] = Math.max(-maxCy, Math.min(maxCy, pts[i][1]));
      }
    }
    solvedPositions = pts;
  }

  // Uniform comfortable physical size scaling for non-standard aspect ratios
  const floorPlaneZ = config.floorZ;
  const distSizeK = aspect < 1.54
    ? Math.max(0.050, 0.060 * Math.min(1, aspect / 1.35))
    : Math.max(0.054, 0.062 * Math.min(1, 1.85 / aspect));

  const tiles = projects.map((project, index) => {
    let pos = project.floorPos.slice();
    let halfSize = project.halfSize;

    if (solvedPositions) {
      const [tx, ty] = solvedPositions[index];
      const ray = unprojectNdcToRoomRay(tx, ty, scaleX, scaleY, cam);
      if (ray && ray[2] < -0.05) {
        const t = (floorPlaneZ - cam.loc[2]) / ray[2];
        pos = [cam.loc[0] + ray[0] * t, cam.loc[1] + ray[1] * t, floorPlaneZ];
        const dist = Math.hypot(pos[0] - cam.loc[0], pos[1] - cam.loc[1], pos[2] - cam.loc[2]);
        halfSize = Math.max(0.95, Math.min(1.88, dist * distSizeK));
      }
    }

    const yaw = ((project.yawDeg || 0) * Math.PI) / 180;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rightAxis = vNorm(vAdd(vScale(baseRight, cy), vScale(baseUp, sy)));
    const upAxis = vNorm(vCross(normal, rightAxis));

    const [restNdcX, restNdcY, restDist] = projectRoomPointToNdc(pos, cam.loc, scaleX, scaleY, cam);

    return {
      index,
      project,
      pos,
      rightAxis,
      upAxis,
      normal,
      halfSize,
      restNdcX,
      restNdcY,
      restDist,
    };
  });

  return {
    tiles,
    scaleX,
    scaleY,
    isPortrait: false,
    camera: cam,
    sceneAspect: config.sceneAspect,
  };
}
