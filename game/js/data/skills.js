// Skill definitions: the ten personal skills carried by the classes.
export const SKILLS = [
  { id:'ember-heart', name:'Ember Heart', kind:'crit',      desc:'+15 critical rate. The standard burns in their chest.' },
  { id:'ash-canto',   name:'Ash Canto',   kind:'canto',     desc:'After acting, may move again with full movement.' },
  { id:'kindred-aura',name:'Kindred Aura',kind:'heal-aura', desc:'Adjacent allies recover 4 HP at the start of their phase.' },
  { id:'double-strike',name:'Double Strike',kind:'brave',  desc:'Strikes twice in every combat round.' },
  { id:'forestwalker',name:'Forestwalker',kind:'terrain',   desc:'Forests and hills cost 1 to enter; +10 avoid in forest.' },
  { id:'second-verse',name:'Second Verse',kind:'refresh',   desc:'Sing to an ally who has acted: they may act again.' },
  { id:'quick-fingers',name:'Quick Fingers',kind:'steal',   desc:'Steals 25 gold on every damaging hit, +75 more on a kill.' },
  { id:'shieldwall',  name:'Shieldwall',  kind:'guard',     desc:'Adjacent allies take 2 less damage from every hit.' },
  { id:'first-flame', name:'First Flame', kind:'vantage',   desc:'Strikes first when attacked while below half HP.' },
  { id:'banner-rally',name:'Banner Rally',kind:'rally',     desc:'Allies within 2 tiles deal +2 damage.' },
];
export const SKILL_BY_ID = Object.fromEntries(SKILLS.map(s => [s.id, s]));
