/**
 * Exact architectural floor plan geometry transcribed directly from the AutoCAD vector PDFs:
 *   - Ground-floor.pdf
 *   - First-floor.pdf
 *
 * Units: 1 Three.js unit = 1 foot.
 *   Exterior wall thickness = 9"  (0.75 ft)
 *   Interior wall thickness = 4.5" (0.375 ft)
 *   Clear wall height       = 10'-0" (10.0 ft)
 *   Slab thickness          = 6"  (0.5 ft) -> floor-to-floor = 10.5 ft
 *   Parapet height (FF)     = 3'-6" (3.5 ft)
 *
 * Plan 2D coordinate convention (matches the PDF visually from top-down):
 *   x : 0.00 (outer West/left wall face) -> 39.25 (39'-3", outer East/right portico face)
 *       NOTE: per PDF compass rose, North points RIGHT (+x)!
 *   d : 0.00 (outer South/front road-facing wall face) -> 33.75 (33'-9", outer North/rear wall face)
 *   Mapped to Three.js world (x, y, z) as: worldX = x, worldY = y, worldZ = -d.
 *   Therefore looking down from +Y with -Z upward reproduces the PDF orientation identically!
 */

export const ARCH = {
  EXT: 0.75,            // 9"
  INT: 0.375,           // 4.5"
  WALL_H: 10.0,         // 10'-0"
  SLAB_H: 0.5,          // 6"
  FLOOR_TO_FLOOR: 10.5, // 10'-6"
  PARAPET_H: 3.5,       // 3'-6"
  BUILDING_W: 39.25,    // 471" = 39'-3"
  BUILDING_D: 33.75,    // 405" = 33'-9"
  MAIN_HOUSE_W: 29.25,  // 351" = 29'-3"
  DOOR_H: 7.0,
  MAIN_DOOR_H: 7.25,
  ARCH_H: 7.5,
  WIN_SILL: 3.0,
  WIN_H: 4.0,
  KITCHEN_WIN_SILL: 3.5,
  KITCHEN_WIN_H: 3.5,
  VENT_SILL: 7.0,
  VENT_H: 1.5,
  STAIR_W_CLEAR: 6.375, // 22.125 .. 28.5
  STAIR_MID_X: 25.3125, // central flight divider
  STAIR_D_START: 21.25, // 255"
  STAIR_TREADS_END: 29.5833, // 355" (10 treads x 10")
  STAIR_D_END: 33.0,    // 396"
};

/**
 * Exact irregular plot polygon from PDF vector coordinates (in [x, d] feet):
 *   Front (road side): 47'-0"
 *   East (North on compass): 40'-0"
 *   Rear diagonal (East on compass): 48'-9" (kinked at x=20.21, d=42.75)
 *   West (South on compass): 59'-6"
 */
export const PLOT_DATA = {
  polygon: [
    [-4.75, -6.25],   // SW front-left corner
    [42.25, -6.25],   // SE front-right corner (47'-0" frontage)
    [42.25, 33.75],   // NE back-right corner (40'-0" side)
    [20.21, 42.75],   // N kink vertex (exact PDF polyline vertex)
    [-2.50, 53.21],   // NW back-left corner (total rear = 48'-9", West = 59'-6")
  ],
  setbackRect: { x1: -3.25, x2: 42.25, d1: -6.25, d2: 33.75 },
  roadD1: -12.8,
  roadD2: -6.25,
  roadExtend: 10,
};

/**
 * Wall definition format:
 *   orientation: 'h' (runs along X, fixed d range [d1, d2])
 *                'v' (runs along d, fixed x range [x1, x2])
 *   start / end: coordinate along the wall's run axis (x for 'h', d for 'v')
 *   t1 / t2:     coordinate bounds across thickness (d for 'h', x for 'v')
 *   ext:         boolean (true = exterior wall 9", false = interior 4.5" or partition)
 *   height:      optional wall height override (e.g., parapet walls = 3.5)
 *   openings:    array of {
 *     type: 'door' | 'mainDoor' | 'window' | 'sidelight' | 'vent' | 'opening',
 *     start, end, sill, height,
 *     hinge?: 'start' | 'end',
 *     swingDir?: +1 | -1, // +1 pushes toward +d (for 'h') or +x (for 'v'); -1 toward -d / -x
 *     openDeg?: number,
 *     extSide?: +1 | -1, // which side receives the exterior windowsill ledge
 *   }
 */

export const GROUND_FLOOR_PLAN = {
  id: 'ground',
  title: 'Ground Floor',
  areaLabel: '1,375 sq.ft',
  slabPolygons: [
    // Main enclosed house slab (0..29.25 x 0..33.75)
    { x1: 0, x2: 29.25, d1: 0, d2: 33.75 },
    // Portico + rear W.C.Bath slab (29.25..39.25 x 0..33.75)
    { x1: 29.25, x2: 39.25, d1: 0, d2: 33.75 },
  ],
  rooms: [
    {
      id: 'gf-kitchen',
      name: 'KITCHEN',
      dim: `11'0" × 10'0"`,
      x1: 0.75, x2: 11.75, d1: 0.75, d2: 10.75,
      floor: 'kitchen',
      tileSpan: 4.5,
      labelPos: [7.0, 5.8],
    },
    {
      id: 'gf-dining',
      name: 'DINING',
      dim: `11'0" × 10'2"`,
      x1: 0.75, x2: 11.75, d1: 11.125, d2: 21.25,
      floor: 'living',
      tileSpan: 4.0,
      labelPos: [6.25, 16.5],
    },
    {
      id: 'gf-living',
      name: 'LIVING',
      dim: `16'0" × 20'6"`,
      x1: 12.5, x2: 28.5, d1: 0.75, d2: 21.25,
      floor: 'living',
      tileSpan: 4.0,
      labelPos: [20.5, 12.2],
    },
    {
      id: 'gf-mbed',
      name: 'M.BED ROOM',
      dim: `15'9" × 11'0"`,
      x1: 0.75, x2: 16.5, d1: 22.0, d2: 33.0,
      floor: 'oak',
      tileSpan: 6.0,
      labelPos: [8.4, 27.6],
    },
    {
      id: 'gf-bath1',
      name: 'W.C.BATH',
      dim: `4'6" × 11'0"`,
      x1: 16.875, x2: 21.375, d1: 22.0, d2: 33.0,
      floor: 'bath',
      tileSpan: 4.0,
      labelPos: [19.125, 27.5],
    },
    {
      id: 'gf-stair-floor',
      name: 'STAIRCASE',
      dim: 'UP',
      x1: 22.125, x2: 28.5, d1: 21.25, d2: 33.0,
      floor: 'stair',
      tileSpan: 4.0,
      labelPos: [25.31, 25.0],
      showLabel: true,
    },
    {
      id: 'gf-portico',
      name: 'PORTICO',
      dim: `10'0" × 27'3"`,
      x1: 29.25, x2: 39.25, d1: 0.0, d2: 27.75,
      floor: 'portico',
      tileSpan: 5.0,
      labelPos: [34.25, 18.8],
    },
    {
      id: 'gf-bath2',
      name: 'W.C.BATH',
      dim: `7'0" × 4'6"`,
      x1: 31.875, x2: 38.875, d1: 28.5, d2: 33.0,
      floor: 'bathWarm',
      tileSpan: 4.0,
      labelPos: [35.375, 30.75],
    },
  ],
  walls: [
    // --- EXTERIOR 9" WALLS (non-overlapping corner decomposition) ---
    // Front (South / road-side) wall: full width of main house x=0..29.25, d=0..0.75
    {
      orientation: 'h', start: 0, end: 29.25, t1: 0, t2: 0.75, ext: true,
      openings: [
        // W1: Kitchen front window (3'-0")
        { type: 'window', start: 8.375, end: 11.375, sill: ARCH.KITCHEN_WIN_SILL, height: ARCH.KITCHEN_WIN_H, extSide: -1 },
        // W2: Living front window (6'-0")
        { type: 'window', start: 20.083, end: 26.083, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: -1 },
      ],
    },
    // Rear (North) wall of main house: x=0..29.25, d=33..33.75
    {
      orientation: 'h', start: 0, end: 29.25, t1: 33.0, t2: 33.75, ext: true,
      openings: [
        // W6: M.Bed rear window (4'-0")
        { type: 'window', start: 11.75, end: 15.75, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: 1 },
        // V1: Rear W.C.Bath ventilator (2'-6")
        { type: 'vent', start: 17.875, end: 20.375, sill: ARCH.VENT_SILL, height: ARCH.VENT_H, extSide: 1 },
        // W7: Stairwell rear window (3'-0")
        { type: 'window', start: 23.833, end: 26.833, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: 1 },
      ],
    },
    // West exterior wall (between front & rear corners): d=0.75..33.0, x=0..0.75
    // Compass South side of house. Dining has BOTH a 3'-0" door and a smaller 3'-0" window (same 7'-0" head height)
    // separated by structural 9" masonry piers (13.5" south pier, 18" center pier, 18" north pier).
    {
      orientation: 'v', start: 0.75, end: 33.0, t1: 0, t2: 0.75, ext: true,
      openings: [
        // W3: Kitchen west/south window (3'-0")
        { type: 'window', start: 5.833, end: 8.833, sill: ARCH.KITCHEN_WIN_SILL, height: ARCH.KITCHEN_WIN_H, extSide: -1 },
        // D: Dining door to outside washing sink area (3'-0" x 7'-0", swings inward toward kitchen partition)
        { type: 'door', start: 12.25, end: 15.25, sill: 0, height: ARCH.DOOR_H, hinge: 'start', swingDir: 1, openDeg: 38 },
        // W4: Dining smaller window (3'-0" x 4'-0", head at 7'-0" matching door & other windows)
        { type: 'window', start: 16.75, end: 19.75, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: -1 },
        // W5: M.Bed west/south window (4'-0")
        { type: 'window', start: 22.775, end: 26.775, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: -1 },
      ],
    },
    // East wall of main house (Living & Staircase facing Portico): d=0.75..33.0, x=28.5..29.25
    {
      orientation: 'v', start: 0.75, end: 33.0, t1: 28.5, t2: 29.25, ext: true,
      openings: [
        // Sidelight next to Main Door (1'-6")
        { type: 'sidelight', start: 1.5, end: 3.0, sill: 0.75, height: ARCH.MAIN_DOOR_H - 0.75, extSide: 1 },
        // MD: Main Door (3'-6")
        { type: 'mainDoor', start: 3.0, end: 6.5, sill: 0, height: ARCH.MAIN_DOOR_H, hinge: 'start', swingDir: -1, openDeg: 38 },
        // W8: Living east window to Portico (6'-0")
        { type: 'window', start: 12.937, end: 18.937, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: 1 },
      ],
    },

    // --- PORTICO REAR W.C.BATH (7'-0" x 4'-6") ---
    // South wall (9"): x=31.5..39.25, d=27.75..28.5
    {
      orientation: 'h', start: 31.5, end: 39.25, t1: 27.75, t2: 28.5, ext: true,
      openings: [
        // D: Door into portico W.C.Bath (2'-6")
        { type: 'door', start: 36.0, end: 38.5, sill: 0, height: ARCH.DOOR_H, hinge: 'end', swingDir: 1, openDeg: 35 },
      ],
    },
    // North wall (9"): x=31.5..39.25, d=33.0..33.75
    {
      orientation: 'h', start: 31.5, end: 39.25, t1: 33.0, t2: 33.75, ext: true,
      openings: [
        // V2: Portico W.C.Bath ventilator (2'-6")
        { type: 'vent', start: 36.0, end: 38.5, sill: ARCH.VENT_SILL, height: ARCH.VENT_H, extSide: 1 },
      ],
    },
    // West wall (4.5"): x=31.5..31.875, d=28.5..33.0
    { orientation: 'v', start: 28.5, end: 33.0, t1: 31.5, t2: 31.875, ext: false, openings: [] },
    // East wall (4.5"): x=38.875..39.25, d=28.5..33.0
    { orientation: 'v', start: 28.5, end: 33.0, t1: 38.875, t2: 39.25, ext: false, openings: [] },

    // --- INTERIOR STRUCTURAL WALLS ---
    // Mid vertical 9" wall separating Kitchen+Dining | Living: x=11.75..12.5, d=0.75..21.25
    {
      orientation: 'v', start: 0.75, end: 21.25, t1: 11.75, t2: 12.5, ext: false, thickWall: true,
      openings: [
        // O: Open passage Dining <-> Living (5'-0")
        { type: 'opening', start: 13.938, end: 18.938, sill: 0, height: ARCH.ARCH_H },
      ],
    },
    // Kitchen/Dining partition (4.5"): d=10.75..11.125, x=0.75..8.125 (open passage 8.125..11.75 = 3'-7.5")
    { orientation: 'h', start: 0.75, end: 8.125, t1: 10.75, t2: 11.125, ext: false, openings: [] },

    // Cross horizontal 9" wall separating Dining+Living | M.Bed+W.C.Bath: d=21.25..22.0, x=0.75..22.125
    // (Stairwell opening 22.125..28.5 stays open!)
    {
      orientation: 'h', start: 0.75, end: 22.125, t1: 21.25, t2: 22.0, ext: false, thickWall: true,
      openings: [
        // D: Door Living -> M.Bed (3'-3")
        { type: 'door', start: 12.875, end: 16.125, sill: 0, height: ARCH.DOOR_H, hinge: 'end', swingDir: 1, openDeg: 45 },
      ],
    },
    // Rear W.C.Bath west wall (4.5"): x=16.5..16.875, d=22.0..33.0
    {
      orientation: 'v', start: 22.0, end: 33.0, t1: 16.5, t2: 16.875, ext: false,
      openings: [
        // D: Door M.Bed -> W.C.Bath (2'-6")
        { type: 'door', start: 24.25, end: 26.75, sill: 0, height: ARCH.DOOR_H, hinge: 'start', swingDir: 1, openDeg: 35 },
      ],
    },
    // Rear W.C.Bath east wall (9", borders staircase): x=21.375..22.125, d=22.0..33.0
    { orientation: 'v', start: 22.0, end: 33.0, t1: 21.375, t2: 22.125, ext: false, thickWall: true, openings: [] },
  ],
  // Slender structural columns shown at Portico perimeter when in 2-Story Stacked mode
  porticoColumns: [
    { x1: 38.5, x2: 39.25, d1: 0, d2: 0.75 },
    { x1: 38.5, x2: 39.25, d1: 13.75, d2: 14.5 },
    { x1: 38.5, x2: 39.25, d1: 27.0, d2: 27.75 },
    // Small compound/beam tie at north side between main house rear and W.C.Bath
    { x1: 29.25, x2: 31.5, d1: 33.0, d2: 33.75, beamOnly: true },
  ],
};

export const FIRST_FLOOR_PLAN = {
  id: 'first',
  title: 'First Floor',
  areaLabel: '730 sq.ft',
  slabPolygons: [
    // Front M.Bed + Front W.C.Bath (0..12.5 x 0..21.25)
    { x1: 0, x2: 12.5, d1: 0, d2: 21.25 },
    // Landing corridor south of stairwell (12.5..29.25 x 16.5..21.25)
    { x1: 12.5, x2: 29.25, d1: 16.5, d2: 21.25 },
    // Rear M.Bed + W.C.Bath (0..22.125 x 21.25..33.75)
    { x1: 0, x2: 22.125, d1: 21.25, d2: 33.75 },
    // Stairwell perimeter rear + east rim (cutout inside x=22.125..28.5, d=21.25..33.0)
    { x1: 22.125, x2: 29.25, d1: 33.0, d2: 33.75 },
    { x1: 28.5, x2: 29.25, d1: 21.25, d2: 33.0 },
    // L-shaped Open Terrace (south wing + east wing)
    { x1: 12.5, x2: 39.25, d1: 0, d2: 16.5 },
    { x1: 29.25, x2: 39.25, d1: 16.5, d2: 33.75 },
  ],
  rooms: [
    {
      id: 'ff-bath-front',
      name: 'W.C.BATH',
      dim: `11'0" × 4'6"`,
      x1: 0.75, x2: 11.75, d1: 0.75, d2: 5.25,
      floor: 'bathWarm',
      tileSpan: 4.0,
      labelPos: [5.5, 3.0],
    },
    {
      id: 'ff-mbed-front',
      name: 'M.BED ROOM',
      dim: `11'0" × 15'8"`,
      x1: 0.75, x2: 11.75, d1: 5.625, d2: 21.25,
      floor: 'walnut',
      tileSpan: 6.0,
      labelPos: [6.5, 13.0],
    },
    {
      id: 'ff-mbed-rear',
      name: 'M.BED ROOM',
      dim: `15'9" × 11'0"`,
      x1: 0.75, x2: 16.5, d1: 22.0, d2: 33.0,
      floor: 'oak',
      tileSpan: 6.0,
      labelPos: [8.4, 27.6],
    },
    {
      id: 'ff-bath-rear',
      name: 'W.C.BATH',
      dim: `4'6" × 11'0"`,
      x1: 16.875, x2: 21.375, d1: 22.0, d2: 33.0,
      floor: 'bath',
      tileSpan: 4.0,
      labelPos: [19.125, 27.5],
    },
    {
      id: 'ff-landing',
      name: 'LOBBY',
      dim: `16'0" × 4'0"`,
      x1: 12.5, x2: 28.5, d1: 17.25, d2: 21.25,
      floor: 'living',
      tileSpan: 4.0,
      labelPos: [19.4, 19.25],
    },
    {
      id: 'ff-terrace-south',
      name: 'OPEN TERRACE',
      dim: `26'0" × 15'9"`,
      x1: 12.5, x2: 38.5, d1: 0.75, d2: 16.5,
      floor: 'terrace',
      tileSpan: 5.0,
      labelPos: [25.5, 7.6],
    },
    {
      id: 'ff-terrace-east',
      name: 'OPEN TERRACE',
      dim: `9'3" × 16'6"`,
      x1: 29.25, x2: 38.5, d1: 16.5, d2: 33.0,
      floor: 'terrace',
      tileSpan: 5.0,
      labelPos: [33.9, 22.0],
    },
  ],
  walls: [
    // --- FULL-HEIGHT (10') EXTERIOR WALLS ---
    // Front wall of W.C.Bath (9"): x=0..12.5, d=0..0.75
    { orientation: 'h', start: 0, end: 12.5, t1: 0, t2: 0.75, ext: true, openings: [] },
    // West exterior wall (9"): d=0.75..33.0, x=0..0.75
    {
      orientation: 'v', start: 0.75, end: 33.0, t1: 0, t2: 0.75, ext: true,
      openings: [
        // V2: Front W.C.Bath ventilator (2'-6")
        { type: 'vent', start: 1.75, end: 4.25, sill: ARCH.VENT_SILL, height: ARCH.VENT_H, extSide: -1 },
        // W3: Front M.Bed west window (4'-0")
        { type: 'window', start: 6.875, end: 10.875, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: -1 },
        // W4: Rear M.Bed west window (4'-0")
        { type: 'window', start: 22.775, end: 26.775, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: -1 },
      ],
    },
    // Rear (North) full-height wall of main block: x=0..29.25, d=33..33.75
    {
      orientation: 'h', start: 0, end: 29.25, t1: 33.0, t2: 33.75, ext: true,
      openings: [
        // W1: Rear M.Bed north window (4'-0")
        { type: 'window', start: 11.75, end: 15.75, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: 1 },
        // V1: Rear W.C.Bath ventilator (2'-6")
        { type: 'vent', start: 17.875, end: 20.375, sill: ARCH.VENT_SILL, height: ARCH.VENT_H, extSide: 1 },
        // W2: Stairwell north window (3'-0")
        { type: 'window', start: 23.833, end: 26.833, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: 1 },
      ],
    },
    // Front M.Bed east wall (facing terrace + landing): x=11.75..12.5, d=0.75..21.25
    {
      orientation: 'v', start: 0.75, end: 21.25, t1: 11.75, t2: 12.5, ext: true,
      openings: [
        // W5: Front M.Bed east window to Open Terrace (4'-0")
        { type: 'window', start: 6.875, end: 10.875, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: 1 },
        // D: Door Front M.Bed <-> Landing (3'-3")
        { type: 'door', start: 17.625, end: 20.875, sill: 0, height: ARCH.DOOR_H, hinge: 'end', swingDir: -1, openDeg: 45 },
      ],
    },
    // Landing south wall (facing Open Terrace): d=16.5..17.25, x=12.5..29.25
    {
      orientation: 'h', start: 12.5, end: 29.25, t1: 16.5, t2: 17.25, ext: true,
      openings: [
        // D: Door Landing -> Open Terrace (3'-3") swings OUT onto terrace against Front M.Bed wall
        { type: 'door', start: 12.875, end: 16.125, sill: 0, height: ARCH.DOOR_H, hinge: 'start', swingDir: -1, openDeg: 42 },
        // W6: Landing window to Open Terrace (3'-0")
        { type: 'window', start: 23.833, end: 26.833, sill: ARCH.WIN_SILL, height: ARCH.WIN_H, extSide: -1 },
      ],
    },
    // Stairwell east wall (facing Open Terrace east wing): x=28.5..29.25, d=17.25..33.0
    { orientation: 'v', start: 17.25, end: 33.0, t1: 28.5, t2: 29.25, ext: true, openings: [] },

    // --- INTERIOR WALLS ---
    // Front W.C.Bath north wall (4.5"): d=5.25..5.625, x=0.75..11.75
    {
      orientation: 'h', start: 0.75, end: 11.75, t1: 5.25, t2: 5.625, ext: false,
      openings: [
        // D: Door Front M.Bed -> Front W.C.Bath (2'-6")
        { type: 'door', start: 8.875, end: 11.375, sill: 0, height: ARCH.DOOR_H, hinge: 'end', swingDir: -1, openDeg: 35 },
      ],
    },
    // Mid cross wall separating Landing | Rear M.Bed+Rear W.C.Bath (9"): d=21.25..22.0, x=0.75..22.125
    {
      orientation: 'h', start: 0.75, end: 22.125, t1: 21.25, t2: 22.0, ext: false, thickWall: true,
      openings: [
        // D: Door Landing -> Rear M.Bed (3'-3")
        { type: 'door', start: 12.875, end: 16.125, sill: 0, height: ARCH.DOOR_H, hinge: 'end', swingDir: 1, openDeg: 45 },
      ],
    },
    // Rear W.C.Bath west wall (4.5"): x=16.5..16.875, d=22.0..33.0
    {
      orientation: 'v', start: 22.0, end: 33.0, t1: 16.5, t2: 16.875, ext: false,
      openings: [
        // D: Door Rear M.Bed -> Rear W.C.Bath (2'-6")
        { type: 'door', start: 24.25, end: 26.75, sill: 0, height: ARCH.DOOR_H, hinge: 'start', swingDir: 1, openDeg: 35 },
      ],
    },
    // Rear W.C.Bath east wall (9"): x=21.375..22.125, d=22.0..33.0
    { orientation: 'v', start: 22.0, end: 33.0, t1: 21.375, t2: 22.125, ext: false, thickWall: true, openings: [] },

    // --- TERRACE PARAPET WALLS (9" thick, 3'-6" high) ---
    // South front parapet: x=12.5..39.25, d=0..0.75
    { orientation: 'h', start: 12.5, end: 39.25, t1: 0, t2: 0.75, ext: true, height: ARCH.PARAPET_H, isParapet: true, openings: [] },
    // East outer parapet: x=38.5..39.25, d=0.75..33.75
    { orientation: 'v', start: 0.75, end: 33.75, t1: 38.5, t2: 39.25, ext: true, height: ARCH.PARAPET_H, isParapet: true, openings: [] },
    // North rear parapet: x=29.25..38.5, d=33.0..33.75
    { orientation: 'h', start: 29.25, end: 38.5, t1: 33.0, t2: 33.75, ext: true, height: ARCH.PARAPET_H, isParapet: true, openings: [] },
  ],
};
