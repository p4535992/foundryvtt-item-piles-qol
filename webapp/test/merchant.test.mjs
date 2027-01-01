import assert from "node:assert/strict";
import test from "node:test";
import { rewards } from "../rewards.mjs";
import { externalScene } from "../external-scene.mjs";

function setup(t) {
  const transfers=[];
  const id="gm";
  const item={uuid:"Compendium.kit.Item.A",name:"Torch",source:"Starter Kit",pack:"kit",type:"equipment"};
  const hero={id:"hero",name:"Hero",type:"character",isOwner:true,items:[{...item,id:"a",system:{quantity:2}}],
    system:{currency:{gp:31}},testUserPermission:()=>true};
  const player={id:"player",role:1,character:hero,name:"Player"};
  const store={
    browse:()=>[item],skipped:[],
    inspect:async uuid=>{
      assert.equal(uuid,item.uuid);
      return {...item,stackable:true,quote:n=>({label:n+" gp",
        give:async()=>transfers.push(["give",n]),buy:n<4?async()=>transfers.push(["buy",n]):undefined})};
    }
  };
  const mod={active:true,api:{ready:true,getUniversalMerchant:async a=>{assert.equal(a,hero);return store}}};
  const users=[player];users.get=k=>users.find(u=>u.id===k);
  const game=globalThis.game={ready:true,socket:{connected:true},user:{role:4,id},world:{id:"world"},
    system:{id:"dnd5e"},modules:new Map([["item-piles-qol",mod]]),settings:{get:()=>true},
    itempiles:{API:{addCurrencies:async()=>{},addItems:async()=>{}}},packs:new Map([["kit",{visible:true}]]),
    actors:new Map([[hero.id,hero]]),users,items:[]};
  const key=Symbol.for("item-piles-qol.companion.catalog");
  t.after(()=>{delete globalThis[key];delete globalThis.game;delete globalThis.canvas});
  const run=(action,data={})=>rewards({action,world:"world",user:id,
    selection:{player:"player",actor:"hero",amount:2,uuid:item.uuid,...data}});
  return {run,game,hero,transfers};
}
test("GM catalog, ownership, item source visibility and offer boundaries",async t=>{
  const {run,game,hero,transfers}=setup(t);
  assert.equal((await run("catalog")).players[0].inventory[0].qty,2);
  assert.equal((await run("marketList")).total,1);
  assert.equal((await run("marketList",{source:"world"})).rows.length,0);
  assert.equal((await run("offer",{uuid:"Actor.unknown"})).error,"changed");
  assert.equal((await run("offer",{amount:-1})).error,"changed");
  game.packs.get("kit").visible=false;
  assert.equal((await run("marketList")).total,0);
  assert.equal((await run("offer")).error,"changed");
  assert.deepEqual(await run("heroSheet"),{actor:"hero"});
  hero.testUserPermission=()=>false;
  assert.equal((await run("heroSheet")).error,"changed");
  assert.equal((await run("marketList")).error,"changed");
  game.user.role=1;
  for(const action of ["offer","heroSheet","grant","marketList"])assert.equal((await run(action)).error,"session");
  assert.deepEqual(transfers,[]);
});
test("only the chosen character can consume one exact QOL quote and only once",async t=>{
  const {run,transfers}=setup(t);
  let {offer}=await run("offer");
  const order={mode:"buy",offer,material:null};
  assert.equal((await run("grant",{...order,actor:"foreign"})).error,"changed");
  assert.equal((await run("grant",{...order,amount:9})).error,"changed");
  assert.equal((await run("grant",order)).error,"changed");
  assert.equal((await run("grant",{...order,amount:4,offer:(await run("offer",{amount:4})).offer})).error,"changed");
  for(const mode of ["give","buy"]){
    const req={mode,material:null,offer:(await run("offer")).offer};
    assert.equal((await run("grant",req)).receipt.mode,mode);
    assert.equal((await run("grant",req)).error,"changed");
  }
  assert.deepEqual(transfers,[["give",2],["buy",2]]);
});
test("a stale move is refused and only the GM can move or inspect a token",async t=>{
  const {game,hero}=setup(t);
  const token={id:"piece",actor:hero,x:1,y:2,update:async pos=>Object.assign(token,pos)};
  const scene={active:true,id:"s",tokens:new Map([["piece",token]]),grid:{type:0,size:10},
    dimensions:{sceneRect:{contains:(x,y)=>x>=0&&y>=0&&x<400&&y<400}}};
  game.scenes={active:scene};
  game.combats=[];
  globalThis.canvas={scene,ready:true,pan:async()=>{},stage:{toLocal:p=>p},app:{renderer:{screen:{width:400,height:400}}}};
  const run=(action,role="gm")=>externalScene({world:"world",user:"gm",role,action,
    selection:{scene:"s",piece:"piece",px:1,py:2,x:100,y:80}});
  assert.equal((await run("npcSheet")).actor,hero.id);
  assert.ok((await run("move")).ok);
  assert.equal(token.x,95);assert.equal(token.y,75);
  assert.equal((await run("move")).error,"changed");
  game.user.role=1;
  assert.ok((await run("move","player")).error);
  assert.ok((await run("npcSheet","player")).error);
});
