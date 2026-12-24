/**
 * Trial battles for tuning monsters (docs/systems/BOSSES.md): how often an army of 1, 1.25 and 1.6
 * times the foe's power wins, and what share of its soldiers it loses.
 * npx tsx scripts/spoils/trials.ts beast,undead [boss|pack] [foot|mixed|elite]
 */
import {readFileSync} from "node:fs";
import {readCampaign} from "../../src/core/data/compose.ts";
import {ensureCities} from "../../src/core/geo/cities.ts";
import {Engine} from "../../src/core/sim/engine.ts";
import {runBattle} from "../../src/core/battle/sim.ts";
import {armyPower} from "../../src/core/battle/profiles.ts";
import {foeRoster} from "../../src/core/sim/foes.ts";
const J=(p:string)=>JSON.parse(readFileSync("public/data/"+p,"utf8"));
const c=await readCampaign("azeroth",J as any); const content=J("content/base.json");
Object.assign(content,{wilds:J("content/wilds.json"),delves:J("content/delves.json"),spoils:J("content/spoils.json"),items:[...J("content/items.json"),...J("content/relics.json")],diplomacy:J("content/diplomacy.json"),research:J("content/technologies.json"),naval:J("content/naval.json")});
const data={world:ensureCities(c.world),content,scenario:c.scenario,battlesites:{}} as any;
const e=Engine.newGame(data);
const mixes:any={foot:[["footmen",1],["footmen",1],["footmen",1],["longbow_company",1],["longbow_company",1],["militia",1]],
 mixed:[["footmen",3],["footmen",3],["ash_pikemen",3],["longbow_company",3],["field_mages",3],["mounted_patrol",3]],
 elite:[["royal_guard",4],["royal_guard",4],["iron_lancers",4],["oak_crossbowmen",4],["field_priests",4],["ember_mortars",4]]};
const kinds=process.argv[2].split(",");
const cities=e.world.settlements.filter((_:any,i:number)=>i%47===7&&i>50).map((s:any)=>s.id).slice(0,4);
for(const pack of process.argv[3]?[process.argv[3]==="pack"]:[false,true]) for(const kind of kinds) for(const mix of process.argv[4]?[process.argv[4]]:["foot","elite"]){
 const line:string[]=[];
 const co=mixes[mix].map(([id,l]:any)=>e.war.company(id,l)!); const P=armyPower(co.map((company:any)=>({company})),2);
 for(const ratio of [1,1.25,1.6]){ let win=0,loss=0,n=0;
  const m:any={id:"x",name:"x",kind,strength:Math.round(P/ratio),pack};
  (e.spoils.foeById as any).set("x",m);
  const foe=foeRoster(m).map(id=>e.war.company(id,1)!);
  for(const [i,city] of cities.entries()){ const r=runBattle({field:e.war.field(city),seed:i*77+3,sides:[{faction:"a",name:"a",edge:"W",attacker:!pack,companies:co.map((company:any)=>({company})),general:{name:"g",level:2}},{faction:"w",name:"w",edge:"E",attacker:pack,companies:foe.map(company=>({company}))}]} as any);
   n++; if(r.winner===0){win++;} loss+=r.losses[0]/co.reduce((a:number,x:any)=>a+x.soldiers,0);}
  line.push(`${ratio}: ${Math.round(win/n*100)}% str ${Math.round(loss/n*100)}%`);}
 console.log(pack?"wataha":"boss",kind,mix,P,line.join(" | "));}
