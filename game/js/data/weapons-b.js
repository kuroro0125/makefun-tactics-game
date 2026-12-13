// Weapons, second half: bows, brave blade, tomes, staves, silver lance.
export const WEAPONS_B = [
  { id:'iron-bow',    name:'Iron Bow',    type:'bow',   might:6,  hit:85, crit:0,  minR:2, maxR:2, uses:40, price:550,  special:'',      glyph:'➶', desc:'Strikes at range 2 only; no counter up close.' },
  { id:'longbow',     name:'Longbow',     type:'bow',   might:7,  hit:70, crit:0,  minR:2, maxR:3, uses:25, price:1500, special:'long',  glyph:'➹', desc:'Reaches range 3 over walls of ash and men.' },
  { id:'brave-sword', name:'Brave Sword', type:'sword', might:8,  hit:80, crit:0,  minR:1, maxR:1, uses:25, price:2000, special:'brave', glyph:'⚡', desc:'Strikes twice in every round.' },
  { id:'ember-tome',  name:'Ember Tome',  type:'tome',  might:6,  hit:90, crit:0,  minR:1, maxR:2, uses:35, price:650,  special:'',      glyph:'🔥', desc:'Banked coals, loosed. Strikes resistance.' },
  { id:'gale-tome',   name:'Gale Tome',   type:'tome',  might:5,  hit:95, crit:10, minR:1, maxR:2, uses:30, price:1100, special:'',      glyph:'≋', desc:'A cutting wind off the drowned coast.' },
  { id:'mend-staff',  name:'Mend Staff',  type:'staff', might:6,  hit:100,crit:0,  minR:1, maxR:1, uses:30, price:600,  special:'heal',  glyph:'✚', desc:'Restores an adjacent ally. Cannot attack.' },
  { id:'physic-staff',name:'Physic Staff',type:'staff', might:3,  hit:100,crit:0,  minR:1, maxR:3, uses:20, price:1600, special:'heal',  glyph:'✙', desc:'Heals an ally up to 3 tiles away.' },
  { id:'silver-lance',name:'Silver Lance',type:'lance', might:13, hit:80, crit:5,  minR:1, maxR:1, uses:20, price:2400, special:'',      glyph:'✦', desc:'The lance of the last coast-captain.' },
];
