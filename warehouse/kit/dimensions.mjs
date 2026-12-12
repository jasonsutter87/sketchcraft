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
export const BOARD = { thin: 0.019, thick: 0.038, wide: 0.089 }; // 1x and 2x stock, and the 4 in face of a "4" board
export const DOOR_HEIGHT = 2.03; // 80 in
export const DOOR_WIDTH = { narrow: 0.76, standard: 0.81, wide: 0.91 }; // 30, 32 and 36 in
export const WINDOW_SIZE = [0.91, 1.22]; // 36 x 48 in: the standard double-hung unit
export const STAIR = { rise: 0.18, run: 0.28, width: 0.9 }; // a comfortable flight: 18 cm riser, 28 cm tread, 90 cm wide
export const HANDRAIL_HEIGHT = 0.9; // above the tread nosings
export const GUARD_HEIGHT = 1.07; // 42 in: the guard on a deck, balcony or landing
export const BALUSTER_GAP = 0.1; // a 4 in sphere may not pass between balusters
