// Shop goods: healing draughts, stat tonics, weapons, and the promotion seal.
export const ITEMS = [
  { id:'vulnerary',    name:'Vulnerary',     price:300,  glyph:'🧪', kind:'heal',    amount:12, desc:'A bitter draught. Restores 12 HP to its user.' },
  { id:'elixir',       name:'Elixir',        price:900,  glyph:'🍶', kind:'heal',    amount:30, desc:'Distilled dawnlight. Restores 30 HP.' },
  { id:'might-tonic',  name:'Might Tonic',   price:1200, glyph:'💪', kind:'stat',    amount:2,  desc:'Permanently +2 Strength to the drinker.' },
  { id:'swift-tonic',  name:'Swift Tonic',   price:1200, glyph:'🌀', kind:'stat',    amount:2,  desc:'Permanently +2 Speed. Doubling wins wars.' },
  { id:'ward-tonic',   name:'Ward Tonic',    price:1200, glyph:'🛡', kind:'stat',    amount:2,  desc:'Permanently +2 Defense.' },
  { id:'promotion-seal',name:'Promotion Seal',price:1500,glyph:'🔱', kind:'promote', amount:1,  desc:'Promotes a level 8+ unit into its advanced class.' },
  { id:'shop-steel-sword',name:'Steel Sword',price:900,  glyph:'⚔', kind:'weapon',  amount:1, weaponId:'steel-sword', desc:'Heavier edge for sword hands.' },
  { id:'shop-silver-sword',name:'Silver Sword',price:2200,glyph:'✧', kind:'weapon',  amount:1, weaponId:'silver-sword',desc:'Bright as the standard itself.' },
  { id:'shop-steel-lance',name:'Steel Lance',price:1000, glyph:'⇑', kind:'weapon',  amount:1, weaponId:'steel-lance', desc:'A charging knight in a single thrust.' },
  { id:'shop-silver-lance',name:'Silver Lance',price:2400,glyph:'✦', kind:'weapon',  amount:1, weaponId:'silver-lance',desc:'The lance of the last coast-captain.' },
  { id:'shop-steel-axe', name:'Steel Axe',   price:950,  glyph:'⚒', kind:'weapon',  amount:1, weaponId:'steel-axe',   desc:'Splits shields and arguments alike.' },
  { id:'shop-longbow', name:'Longbow',       price:1500, glyph:'➹', kind:'weapon',  amount:1, weaponId:'longbow',     desc:'Range 3. Archers dream of this bow.' },
  { id:'shop-gale-tome',name:'Gale Tome',    price:1100, glyph:'≋', kind:'weapon',  amount:1, weaponId:'gale-tome',   desc:'A cutting wind: surer aim and keener crits than ember.' },
  { id:'shop-physic-staff',name:'Physic Staff',price:1600,glyph:'✙',kind:'weapon',  amount:1, weaponId:'physic-staff',desc:'Heals an ally up to 3 tiles away.' },
];
