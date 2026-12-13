// All ten base classes plus the ten promoted classes they advance into.
import { CLASSES_A } from './classes-a.js';
import { CLASSES_B } from './classes-b.js';

export const CLASSES = [...CLASSES_A, ...CLASSES_B];
export const CLASS_BY_ID = Object.fromEntries(CLASSES.map(c => [c.id, c]));

const promo = (id, name, glyph, hue, moveType, base, growth, weapons, skillId, desc) => ({
  id, name, glyph, hue, moveType, base, growth, weapons, skillId,
  promotesTo:'', promoBonus:{hp:0,str:0,skl:0,spd:0,def:0,res:0,luk:0}, desc,
});

export const PROMOTIONS = {
  emberlord: promo('emberlord','Emberlord','⚑',24,'foot',
    {hp:26,str:10,skl:11,spd:11,def:9,res:7,luk:10,mov:6},
    {hp:75,str:50,skl:60,spd:55,def:40,res:35,luk:60},
    ['sword','lance'],'banner-rally','The standard blazes; the company rallies around it.'),
  cinderpaladin: promo('cinderpaladin','Cinder Paladin','♜',215,'foot',
    {hp:29,str:11,skl:10,spd:8,def:12,res:4,luk:5,mov:6},
    {hp:85,str:55,skl:50,spd:40,def:50,res:25,luk:40},
    ['sword','lance','axe'],'double-strike','Oath-bound champion of the drowned coast.'),
  ashranger: promo('ashranger','Ash Ranger','➹',125,'foot',
    {hp:23,str:10,skl:14,spd:11,def:7,res:5,luk:8,mov:6},
    {hp:65,str:50,skl:70,spd:55,def:35,res:30,luk:50},
    ['bow','sword'],'forestwalker','Never seen until the arrow lands.'),
  pyrearchon: promo('pyrearchon','Pyre Archon','✺',345,'foot',
    {hp:22,str:12,skl:11,spd:10,def:5,res:11,luk:6,mov:6},
    {hp:60,str:65,skl:55,spd:50,def:25,res:55,luk:45},
    ['tome','staff'],'ember-heart','Carries a private wildfire behind the eyes.'),
  dawnkeeper: promo('dawnkeeper','Dawnkeeper','☀',45,'foot',
    {hp:22,str:9,skl:10,spd:11,def:7,res:13,luk:11,mov:6},
    {hp:60,str:45,skl:50,spd:55,def:30,res:65,luk:65},
    ['staff','tome'],'kindred-aura','Keeps the first light of the day that is coming.'),
  bannerknight: promo('bannerknight','Banner Knight','♞',185,'horse',
    {hp:27,str:11,skl:10,spd:11,def:10,res:5,luk:6,mov:8},
    {hp:80,str:50,skl:50,spd:55,def:45,res:30,luk:45},
    ['lance','sword','axe'],'ash-canto','The charge that broke the siege of Saltmere.'),
  stormrider: promo('stormrider','Stormrider','🦅',260,'fly',
    {hp:24,str:10,skl:12,spd:14,def:7,res:9,luk:9,mov:8},
    {hp:70,str:50,skl:60,spd:70,def:35,res:45,luk:55},
    ['lance','sword'],'first-flame','Dives out of the ash-clouds like thrown lightning.'),
  shadowblade: promo('shadowblade','Shadowblade','♤',155,'foot',
    {hp:23,str:9,skl:13,spd:15,def:6,res:6,luk:10,mov:7},
    {hp:65,str:45,skl:60,spd:75,def:30,res:35,luk:60},
    ['sword'],'quick-fingers','You will not see the cut, only the empty purse.'),
  ironwall: promo('ironwall','Ironwall','▦',16,'armor',
    {hp:33,str:13,skl:8,spd:4,def:17,res:3,luk:4,mov:5},
    {hp:90,str:60,skl:45,spd:25,def:65,res:20,luk:35},
    ['lance','axe'],'shieldwall','Armies break on this person like surf on a breakwater.'),
  warsinger: promo('warsinger','Warsinger','♫',305,'foot',
    {hp:23,str:8,skl:11,spd:12,def:6,res:10,luk:13,mov:6},
    {hp:65,str:40,skl:55,spd:60,def:30,res:50,luk:70},
    ['tome','staff'],'second-verse','Every verse is a second chance for someone.'),
};
