// The one place the warehouse's materials are defined. Every recipe paints by these names; the kit emits a `material`
// command for each name a model uses, so a model carries exactly the materials it needs.
// color is [r, g, b] 0..1; roughness / metalness 0..1; glass makes the material see-through.
export const PALETTE = Object.freeze({
  oak: { color: [0.72, 0.55, 0.35], roughness: 0.7 },
  walnut: { color: [0.36, 0.23, 0.14], roughness: 0.65 },
  paintedWhite: { color: [0.93, 0.93, 0.9], roughness: 0.5 },
  chrome: { color: [0.8, 0.82, 0.85], roughness: 0.15, metalness: 1 },
  steel: { color: [0.55, 0.57, 0.6], roughness: 0.45, metalness: 0.8 },
  castIron: { color: [0.14, 0.15, 0.16], roughness: 0.6, metalness: 0.6 },
  porcelain: { color: [0.97, 0.97, 0.98], roughness: 0.1 },
  stone: { color: [0.86, 0.86, 0.84], roughness: 0.35 },
  tile: { color: [0.84, 0.9, 0.92], roughness: 0.25 },
  fabric: { color: [0.35, 0.45, 0.6], roughness: 0.95 },
  concrete: { color: [0.62, 0.62, 0.6], roughness: 0.95 },
  safetyOrange: { color: [1, 0.4, 0.05], roughness: 0.5 },
  signalRed: { color: [0.78, 0.07, 0.07], roughness: 0.45 },
  white: { color: [0.96, 0.96, 0.96], roughness: 0.5 },
  black: { color: [0.08, 0.08, 0.09], roughness: 0.7 },
  parkGreen: { color: [0.13, 0.33, 0.2], roughness: 0.6 },
  postalBlue: { color: [0.1, 0.2, 0.5], roughness: 0.5 },
  lampGlow: { color: [1, 0.95, 0.7], roughness: 0.3, emission: 0.6 },
  glass: { color: [0.7, 0.88, 0.95], roughness: 0.05, glass: true },
  mirror: { color: [0.82, 0.9, 0.95], roughness: 0.03, metalness: 0.9 },
});
