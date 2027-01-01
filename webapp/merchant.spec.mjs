// Isolated GM browser regression. Only a loopback fixture is used.
import assert from "node:assert/strict";
import {createApp} from "./server.mjs";
import {chromium} from "playwright";
const testImage="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBgW9ZP2QAAAAASUVORK5CYII=";
const stock=Array.from({length:44},(_,i)=>({name:"Torch "+i,uuid:"Item."+i,type:"equipment",pack:"kit",source:"Kit"}));
const players=["A","B"].map(id=>({actor:id,player:"p"+id,character:"Hero "+id,name:"Player "+id,hp:{value:5,max:7},coins:{gp:13},inventory:[{name:"Shield",qty:1,type:"equipment"}]}));
const calls=[];
const pieces=[{x:400,y:220,px:4,py:2,size:65,name:"Guard",id:"a",scores:[{key:"str",bonus:2}],hp:3,max:5}];
const scene=()=>({available:true,width:800,height:440,title:"Map",scene:"test",image:"data:image/png;base64,"+testImage,pieces,battle:null});
const app=createApp({origin:"http://127.0.0.1:18872",instances:[{label:"Foundry 02",url:"http://127.0.0.1:18872/foundry02/"}]},{
  probe:async ()=>({id:0,label:"Foundry 02",world:"test",version:"14",system:"dnd5e",users:0}),
  connect:async()=>({async close(){},async run({action,selection:s}){
    calls.push({action,s});
    if(action==="catalog"||action==="grant")return {role:"gm",world:"test",players};
    if(action==="qol"){
      if(s.op==="close")return {closed:true};
      if(s.op==="poll"){
        if(stage==="close during refresh")await new Promise(r=>setTimeout(r,700));
        return {same:true};
      }
      if(s.op==="visit")return {key:"shop",title:"Guild",kind:"service",service:"Banks",gm:true,
        status:{online:true},picture:testImage,width:450,height:325,canBack:true,
        controls:[{id:"vault",mode:"click",label:"Open first vault",bounds:[0,50,150,45]}]};
      const merchant=s.merchant || s.op==="field";
      return {key:"sample",title:merchant?"Universal merchant":"Directory",kind:merchant?"merchant":"directory",
        picture:testImage,width:820,height:590,canBack:merchant,gm:true,
        status:{online:true,items:true,money:true,source:"Hero A"},
        directory:merchant?undefined:[{group:"actors",label:"Hero A",id:"a",selected:true},
           {group:"Banks",label:"Guild",id:"b"},{group:"Merchants",label:"Distant",id:"c",disabled:true}],
        controls:merchant?[{id:"s",mode:"field",field:"search",value:s.value||"",bounds:[15,45,200,40],label:"Search"}]:
          [{id:"p",mode:"click",action:"perform",bounds:[80,30,120,40],label:"Request trade"}]};
    }
    if(action==="marketList")return {sources:[["kit","Kit"]],kinds:["equipment"],total:stock.length,rows:stock.slice(s.offset,s.offset+40)};
    if(action==="offer")return {...stock.find(r=>r.uuid===s.uuid),amount:s.amount,price:s.amount*5+" gp",canBuy:true,offer:"offer",stackable:true};
    if(action==="npcSheet"||action==="heroSheet")return {picture:testImage,controls:[{label:"Inventory",kind:"tab",token:"test-nav"}]};
    if(action==="scene"){await new Promise(r=>setTimeout(r,150));return scene()}
    if(action==="npcs")return {scene:"test",rows:[{name:"Archer",pack:"kit",source:"Test book",id:"a"}]};
    if(action==="move"||action==="deploy") return {ok:true};
    throw Error("unexpected");
  }})
});
await new Promise(r=>app.server.listen(18872,"127.0.0.1",r));
const browser=await chromium.launch({chromiumSandbox:true});
let stage="login";
try{
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  p.setDefaultTimeout(4800);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message.slice(0,100)));
  p.on("dialog",d=>d.accept());
  p.on("response",r=>{if(r.status()>=400)console.log("http",r.status(),new URL(r.url()).pathname)});
  const click=sel=>p.locator(sel).first().click();
  const wait=sel=>p.locator(sel).first().waitFor();
  try{
    await p.goto("http://127.0.0.1:18872/?server=02&world=test");
    await click("#asGM");
    await p.fill("#login [name=username]","Game Master");
    await p.fill("#login [name=password]","fixture");
    await p.locator("#login").evaluate(f=>f.requestSubmit());
    stage="market";
    await wait("#openUniversal");
    assert.equal(await p.locator(".stock").isVisible(),false);
    stage="QOL";
    await click("#openUniversal");
    await wait("#qolControls input");
    assert.equal(calls.find(c=>c.action==="qol").s.actor,"A");
    await p.fill("#qolControls input","torch");
    await p.waitForFunction(()=>document.querySelector("#qol[aria-busy=false] #qolBack:not([hidden])"));
    await p.waitForTimeout(600);
    assert.ok(calls.some(c=>c.action==="qol" && c.s.op==="field" && c.s.value==="torch"));
    await click("#qolBack");await wait("#qolControls [data-control=perform]");
    for(const width of [1440,390,340]){
      await p.setViewportSize({width,height:844});
      await wait("#qolExit");
      assert.ok(await p.locator("#qol").evaluate(n=>n.getBoundingClientRect().right<=innerWidth+1));
      await click("#qolZoom");await click("#qolZoom");
    }
    await p.setViewportSize({width:1440,height:940});
    await click("#qolExit");await p.locator("#qol").waitFor({state:"hidden"});
    stage="close during refresh";
    await click("#tradeGM");await wait("#qolControls button");
    await wait('#qol[aria-busy="false"] #qolControls button');
    await wait('#qol[aria-busy="true"]');
    assert.ok(await p.locator("#qolExit").isEnabled());
    await click("#qolExit");await p.locator("#qol").waitFor({state:"hidden"});
    assert.equal(calls.filter(c=>c.action==="qol" && c.s.op==="close").length,2);
    stage="services";
    await click("#openServices");await wait("#svcCards .svcChoice");
    assert.equal(await p.locator("#svcCards section").count(),10);
    assert.ok(await p.locator("#svcState .locked").isVisible());
    assert.equal(await p.locator("#svcCards .svcChoice:disabled").count(),1);
    for(const width of [1440,390,340]){
      await p.setViewportSize({width,height:844});
      await wait("#svcShow");
      assert.ok(await p.locator("#qol").evaluate(n=>n.getBoundingClientRect().right<=innerWidth+1 && n.scrollWidth<=n.clientWidth+1));
    }
    await p.fill("#svcSearch","Guild");
    assert.equal(await p.locator("#svcCards section").count(),1);
    await click("#svcCards .svcChoice");
    await wait("#qolControls button");
    await click("#qolBack");await wait("#svcCards .svcChoice");
    await click("#svcNative");await wait("#qolControls button");await click("#svcShow");await wait("#svcSearch");
    await click("#qolExit");await p.locator("#qol").waitFor({state:"hidden"});
    await p.setViewportSize({width:1440,height:940});
    stage="compact";
    await click("#quickGM");
    await wait("#stockRows button");
    await click("#party button:nth-child(2)");
    assert.equal(await p.locator("#inventoryGM .bagRow").count(),1);
    await click("#moreGM");
    await wait("#stockRows button:nth-child(44)");
    await click("#stockRows button");
    await wait("#give:enabled");
    await p.fill("#itemQty","2");
    await wait("#purchaseGM:enabled");
    await click("#purchaseGM");
    await wait("#rewardHint:not(:empty)");
    assert.deepEqual(calls.find(r=>r.action==="grant").s,{actor:"B",player:"pB",material:null,offer:"offer",mode:"buy",amount:2});
    stage="sheet";
    await click("#stockRows button");await wait("#give:enabled");await click("#give");
    await p.waitForFunction(()=>!document.querySelector("#rewards").inert);
    await wait("#stockRows button");
    assert.equal(calls.filter(r=>r.action==="grant").at(-1).s.mode,"give");
    await click("#heroSheet");await click("#sheetNavigation button");
    await wait("#sheetNavigation:not([inert]) button");
    assert.ok(calls.some(r=>r.action==="heroSheet"&&r.s.control==="test-nav"));
    await click("#shutSheet");
    stage="responsive";
    for(const width of [1440,1024,820,390,340]){
      await p.setViewportSize({width,height:820});
      await click("#stockRows button");await wait("#give:enabled");
      const excess=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      console.log("width",width,"excess",excess);
      assert.ok(excess<=1);
    }
    await p.setViewportSize({width:1280,height:840});
    stage="scene";
    await click("#openScene");
    await wait("#roster button");
    assert.equal(await p.locator("#sceneTabs button").count(),3);
    await p.locator("#frame").dblclick();
    await wait("#sheetImage[src]");await click("#shutSheet");
    const box=await p.locator("#frame").boundingBox();
    const cx=box.x+box.width/2,cy=box.y+box.height/2;
    await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx+box.width*.15,cy,{steps:5});await p.mouse.up();
    await p.waitForTimeout(650);
    const moves=calls.filter(r=>r.action==="move");
    assert.equal(moves.length,1);assert.ok(Math.abs(moves[0].s.x-520)<3);
    stage="packs";
    await click('[data-panel="packsPane"]');await click("#packRows button");await wait("#cast .castRow");
    assert.ok(!calls.find(r=>r.action==="deploy"));
    await p.setViewportSize({width:375,height:760});
    assert.ok(await p.locator("#tabletop").evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await click("#toggleTools");await click("#redraw");await click("#closeMap");await click("#leave");await wait("#asGM");assert.equal(await p.locator("#party button").count(),0);
    assert.deepEqual(errors,[]);
    console.log("PASS mock market, quote, party, sheet, scene, drag, staging, responsive, cleanup");
  }catch(e){console.log("FAIL",stage,e.message.slice(0,180),errors);process.exitCode=1}
}finally{await browser.close();await app.close()}
