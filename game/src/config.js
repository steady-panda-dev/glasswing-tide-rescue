// Glasswing Tide Rescue — mission table, palettes and flight constants.
// One clear job: the numbers and words the rest of the game is built from.

export const WORLD = {
  radius: 5200,          // soft edge of the archipelago, metres from origin
  ceiling: 980,          // service ceiling, metres
  ringRadius: 62,        // signal ring hoop radius
  dropRadius: 95,        // a supply pod inside this of the mark counts
  rescueRadius: 150,     // winch hover box, horizontal metres
  rescueCeiling: 130,    // winch hover box, metres above the boat
  rescueSeconds: 3.2,    // steady hover time to lift a survivor
};

export const PLANE = {
  stallSpeed: 34,        // m/s — below this the wing lets go
  cruiseSpeed: 78,
  maxSpeed: 128,
  minSpeed: 18,
  turnRate: 0.62,        // rad/s at full bank, scaled by speed
  climbRate: 26,         // m/s of vertical speed at full pitch input
  throttleRate: 0.55,    // throttle units per second
  fuelBurn: 0.62,        // fuel units per second at full throttle
};

// Sky, sea and light for each time of day. `sun` is [azimuthDeg, elevation01].
export const PALETTES = {
  dawn: {
    skyTop: '#274b7a', skyMid: '#7fa8c9', skyLow: '#f6c177', horizon: '#ffd9a0',
    seaFar: '#2e6b8a', seaNear: '#17455e', sun: [72, 0.16], sunColor: '#fff3c4',
    land: '#4d7c4f', landDark: '#33543a', rock: '#6b5a4e', sand: '#e8d29a',
    cloud: 'rgba(255,244,224,0.85)', cloudShade: 'rgba(214,164,140,0.55)',
    fog: 'rgba(246,193,119,', stars: 0, aurora: 0, rain: 0,
  },
  noon: {
    skyTop: '#1d6fb8', skyMid: '#5fb2e5', skyLow: '#cfeef7', horizon: '#eafcff',
    seaFar: '#1b7fa6', seaNear: '#0d4f73', sun: [168, 0.78], sunColor: '#ffffff',
    land: '#4f9e57', landDark: '#2f6e3e', rock: '#7a6a58', sand: '#f2e2ac',
    cloud: 'rgba(255,255,255,0.92)', cloudShade: 'rgba(170,205,230,0.6)',
    fog: 'rgba(207,238,247,', stars: 0, aurora: 0, rain: 0,
  },
  storm: {
    skyTop: '#232c3d', skyMid: '#44536b', skyLow: '#7d8aa0', horizon: '#a8b4c2',
    seaFar: '#274b5e', seaNear: '#122e3f', sun: [250, 0.34], sunColor: '#cfd8e2',
    land: '#3d5c46', landDark: '#273d2f', rock: '#55483f', sand: '#c9b98d',
    cloud: 'rgba(120,134,156,0.9)', cloudShade: 'rgba(52,64,84,0.75)',
    fog: 'rgba(125,138,160,', stars: 0, aurora: 0, rain: 1,
  },
  dusk: {
    skyTop: '#2c2a5e', skyMid: '#7a4a7e', skyLow: '#e2703a', horizon: '#ffb36b',
    seaFar: '#3a4a7a', seaNear: '#1c2a4e', sun: [286, 0.07], sunColor: '#ffd9a8',
    land: '#3f5c48', landDark: '#293f33', rock: '#5e4a44', sand: '#dcbd8a',
    cloud: 'rgba(255,190,150,0.8)', cloudShade: 'rgba(120,70,110,0.6)',
    fog: 'rgba(226,112,58,', stars: 0.35, aurora: 0, rain: 0,
  },
  night: {
    skyTop: '#050b1e', skyMid: '#10224a', skyLow: '#274b7a', horizon: '#3d6b96',
    seaFar: '#123a5c', seaNear: '#081f38', sun: [40, -0.2], sunColor: '#e8f2ff',
    land: '#24403a', landDark: '#16291f', rock: '#3a3438', sand: '#8a7c5e',
    cloud: 'rgba(70,95,140,0.55)', cloudShade: 'rgba(20,34,64,0.7)',
    fog: 'rgba(39,75,122,', stars: 1, aurora: 0.55, rain: 0,
  },
  aurora: {
    skyTop: '#03101f', skyMid: '#0a2e3e', skyLow: '#14524e', horizon: '#2a8a7a',
    seaFar: '#0e3d52', seaNear: '#062636', sun: [120, -0.25], sunColor: '#d8ffe8',
    land: '#1f4038', landDark: '#12291f', rock: '#33383e', sand: '#7c7460',
    cloud: 'rgba(60,110,120,0.45)', cloudShade: 'rgba(10,40,50,0.7)',
    fog: 'rgba(20,82,78,', stars: 1, aurora: 1, rain: 0,
  },
};

// Objective kinds: ring (thread the hoop), drop (supply pod on the mark),
// rescue (winch hover), land (touch down on the strip or the water lane).
export const MISSIONS = [
  {
    id: 'first-light', name: 'First Light Rounds', palette: 'dawn',
    brief: 'Dawn patrol over the home islands. Thread three signal rings, then put her down on the home strip.',
    time: 240, fuel: 100, pods: 0, wind: 2, gust: 0.4,
    start: { x: -1500, y: -2100, alt: 260, heading: 38 },
    objectives: [
      { kind: 'ring', at: [-820, -1250, 240], label: 'Ring over Gull Rock' },
      { kind: 'ring', at: [120, -420, 310], label: 'Ring over the lagoon' },
      { kind: 'ring', at: [980, 420, 230], label: 'Ring by the lighthouse' },
      { kind: 'land', at: [-120, -160, 0], label: 'Land on the home strip' },
    ],
  },
  {
    id: 'supply-run', name: 'Supply Run to Kettle Bay', palette: 'noon',
    brief: 'Two villages are cut off by the swell. Drop a supply pod on each marked beach — Space releases, lead your target.',
    time: 300, fuel: 100, pods: 5, wind: 4, gust: 0.8,
    start: { x: -1900, y: -1600, alt: 320, heading: 55 },
    objectives: [
      { kind: 'drop', at: [-400, -480, 0], label: 'Pod for Kettle Bay village' },
      { kind: 'ring', at: [300, 250, 300], label: 'Ring over the channel' },
      { kind: 'drop', at: [1350, 950, 0], label: 'Pod for the far lighthouse crew' },
      { kind: 'land', at: [-120, -160, 0], label: 'Return and land at home' },
    ],
  },
  {
    id: 'winch-work', name: 'Winch Work', palette: 'dusk',
    brief: 'A fishing boat is breaking up on the reef. Hover low and slow inside the rescue box to winch the crew up, then land with them aboard.',
    time: 300, fuel: 95, pods: 2, wind: 6, gust: 1.4,
    start: { x: 1700, y: -1900, alt: 300, heading: 318 },
    objectives: [
      { kind: 'ring', at: [900, -900, 260], label: 'Ring on the way out' },
      { kind: 'rescue', at: [-1150, 430, 0], label: 'Winch the crew off the reef boat' },
      { kind: 'land', at: [-120, -160, 0], label: 'Land gently — survivors aboard' },
    ],
  },
  {
    id: 'storm-line', name: 'The Storm Line', palette: 'storm',
    brief: 'A squall line is crossing the archipelago. Gusts will shove the wing around; keep speed on and your turns shallow.',
    time: 300, fuel: 90, pods: 3, wind: 13, gust: 4.2,
    start: { x: -2100, y: 1500, alt: 380, heading: 118 },
    objectives: [
      { kind: 'ring', at: [-1100, 800, 340], label: 'Ring in the rain' },
      { kind: 'drop', at: [-10, 0, 0], label: 'Pod for the storm station' },
      { kind: 'ring', at: [850, -650, 300], label: 'Ring over the whitecaps' },
      { kind: 'rescue', at: [1610, -1420, 0], label: 'Winch the yacht crew' },
      { kind: 'land', at: [-120, -160, 0], label: 'Land before the cell hits' },
    ],
  },
  {
    id: 'night-mail', name: 'Night Mail', palette: 'night',
    brief: 'No moon, lit rings only. Follow the beacon chain and land by the strip lights. Watch the altimeter, not the dark.',
    time: 300, fuel: 90, pods: 2, wind: 5, gust: 1.0,
    start: { x: 0, y: -2400, alt: 420, heading: 0 },
    objectives: [
      { kind: 'ring', at: [-450, -1300, 360], label: 'First beacon ring' },
      { kind: 'ring', at: [520, -350, 300], label: 'Second beacon ring' },
      { kind: 'drop', at: [1300, 840, 0], label: 'Pod on the lit jetty' },
      { kind: 'ring', at: [350, 1250, 280], label: 'Last beacon ring' },
      { kind: 'land', at: [-120, -160, 0], label: 'Land by strip lights' },
    ],
  },
  {
    id: 'aurora-grand', name: 'Aurora Grand Tour', palette: 'aurora',
    brief: 'The whole archipelago under the aurora: rings, a pod, a winch lift and a water landing to finish. Fuel is tight — fly the line.',
    time: 360, fuel: 82, pods: 3, wind: 8, gust: 2.0,
    start: { x: -2300, y: -2300, alt: 400, heading: 45 },
    objectives: [
      { kind: 'ring', at: [-1400, -1200, 330], label: 'Aurora ring one' },
      { kind: 'drop', at: [-280, -310, 0], label: 'Pod for the ice station' },
      { kind: 'ring', at: [650, 450, 360], label: 'Aurora ring two' },
      { kind: 'rescue', at: [1310, 1370, 0], label: 'Winch the survey team' },
      { kind: 'ring', at: [700, 1900, 300], label: 'Final ring' },
      { kind: 'land', at: [620, -980, 0], label: 'Water landing in the home lagoon' },
    ],
  },
];

export const GRADE_BANDS = [
  { grade: 'S', min: 0.92, word: 'Glasswing legend' },
  { grade: 'A', min: 0.78, word: 'Harbour master proud' },
  { grade: 'B', min: 0.6, word: 'Solid rescue flying' },
  { grade: 'C', min: 0.42, word: 'Home in one piece' },
  { grade: 'D', min: 0, word: 'The tide forgives you' },
];

export function gradeFor(ratio) {
  for (const band of GRADE_BANDS) if (ratio >= band.min) return band;
  return GRADE_BANDS[GRADE_BANDS.length - 1];
}

export const HELP_LINES = [
  ['Steer', 'W A S D / arrow keys, or hold the mouse and move it'],
  ['Throttle', 'Shift / Control, R / F, or the mouse wheel'],
  ['Drop pod', 'Space, left click, or the DROP button'],
  ['Winch', 'Hover low + slow in the green box — it lifts by itself'],
  ['Brake', 'B — spoilers out, speed bleeds off for landing'],
  ['Pause / mute', 'P or Esc pauses · M mutes · Enter confirms'],
  ['Touch', 'Left thumb steers, right slider is throttle, tap DROP'],
];
