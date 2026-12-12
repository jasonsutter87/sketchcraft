// Real-world sizes shared by several packs, in metres (US residential standards; the metric trades round them the same way).
export const COUNTER_HEIGHT = 0.91; // top of a kitchen base cabinet and its countertop
export const UPPER_CABINET_BOTTOM = 1.37; // bottom of a wall cabinet: counter + 46 cm backsplash
export const SEAT_HEIGHT = 0.43; // top of a sofa or armchair seat cushion
export const BAR_STOOL_HEIGHT = { counter: 0.66, bar: 0.76 };
/** mattress [width, length] by name (US sizes) */
export const MATTRESS = Object.freeze({ twin: [0.97, 1.9], full: [1.37, 1.9], queen: [1.52, 2.03], king: [1.93, 2.03] });
export const COUNTER_THICKNESS = 0.04;
export const COUNTER_OVERHANG = 0.03; // a countertop stands this far in front of its cabinet's doors
export const BASE_CABINET_DEPTH = 0.6;
export const DESK_HEIGHT = 0.75;
export const PLYWOOD_PANEL = 0.019; // 3/4 in: the standard cabinet panel
export const BASE_BOX_HEIGHT = 0.876; // 34.5 in: a base cabinet box, which a 1.5 in (3.8 cm) top brings to the counter height
export const WALL_BOX_HEIGHT = 0.76; // 30 in
export const WALL_BOX_DEPTH = 0.305; // 12 in
export const TALL_BOX_HEIGHT = 2.13; // 84 in
export const VANITY_BOX_HEIGHT = 0.8; // 31.5 in under a 1.5 in top
export const VANITY_BOX_DEPTH = 0.53; // 21 in
export const TOE_KICK = 0.1; // 4 in
export const WORKBENCH_HEIGHT = 0.91; // 36 in: knuckle height for hand tools
