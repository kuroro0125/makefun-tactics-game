// Terrain definitions: movement costs, defensive bonuses, and map legend.
export const TERRAINS = {
  plain:    { id:'plain',    name:'Ash Plain', glyph:'·', moveCost:1,  def:0, avo:0,  heal:0, blocksLos:false, desc:'Open ash-grey ground. No cover.', color:'#9aa27a', edge:'#7e8763' },
  forest:   { id:'forest',   name:'Cinderwood', glyph:'♣', moveCost:2, def:1, avo:20, heal:0, blocksLos:true,  desc:'Burnt pines. +1 DEF, +20 avoid, blocks sight.', color:'#3f6b4f', edge:'#2e513b' },
  hill:     { id:'hill',     name:'Hill',      glyph:'△', moveCost:2,  def:1, avo:15, heal:0, blocksLos:false, desc:'High ground. +1 DEF, +15 avoid.', color:'#a08b62', edge:'#826f4c' },
  water:    { id:'water',    name:'Drowned Channel', glyph:'≈', moveCost:99, def:0, avo:0, heal:0, blocksLos:false, desc:'Black floodwater. Only flyers cross.', color:'#3a6ea5', edge:'#2c5682' },
  wall:     { id:'wall',     name:'Ruin Wall', glyph:'▦', moveCost:99, def:0, avo:0,  heal:0, blocksLos:true,  desc:'Broken masonry. Impassable, blocks sight.', color:'#5a5a66', edge:'#43434d' },
  fort:     { id:'fort',     name:'Fort',      glyph:'♜', moveCost:1,  def:2, avo:20, heal:4, blocksLos:false, desc:'Old watch-fort. +2 DEF, +20 avoid, heals 4/turn.', color:'#8d8577', edge:'#6f685c' },
  village:  { id:'village',  name:'Village',   glyph:'⌂', moveCost:1,  def:1, avo:10, heal:2, blocksLos:false, desc:'Roofed refuge. +1 DEF, +10 avoid, heals 2/turn.', color:'#b08968', edge:'#8f6d50' },
  bridge:   { id:'bridge',   name:'Bridge',    glyph:'═', moveCost:1,  def:0, avo:0,  heal:0, blocksLos:false, desc:'Plank bridge over the flood. No cover.', color:'#7a5c3e', edge:'#5f4730' },
  mountain: { id:'mountain', name:'Mountain',  glyph:'▲', moveCost:3,  def:2, avo:20, heal:0, blocksLos:false, desc:'Jagged crags. +2 DEF, +20 avoid, slow going.', color:'#7d7f8a', edge:'#60626c' },
};
export const TERRAIN_BY_CHAR = {
  '.':'plain', 'F':'forest', 'H':'hill', '~':'water', '#':'wall',
  'T':'fort', 'V':'village', 'B':'bridge', 'M':'mountain',
};
export function terrainById(id) { return TERRAINS[id] || TERRAINS.plain; }
