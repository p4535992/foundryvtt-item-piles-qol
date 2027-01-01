// End-to-end test of the window boundary, using only two loopback pages in Chromium.
import assert from "node:assert/strict";
import {createTradeWindow} from "./qol-window.mjs";
import {chromium} from "playwright";

const browser=await chromium.launch({chromiumSandbox:true});
try {
  const page=await browser.newPage();
  await page.route("http://127.0.0.1:19852/**",route=>route.fulfill({
    contentType:"text/html",body:`<!DOCTYPE html>
      <style>#directory {width:690px;height:370px;position:relative;background:#173643;color:#eee}
      #secret{position:absolute;top:80px;left:45px;z-index:200;background:#ff0000;width:50px;height:50px}</style>
      <button class="item-piles-qol-request-trade">open</button>
      <div id="secret"><button>Private</button></div>
      <div id="directory" hidden>
        <div class="directory">
           <div data-panel="Actions"><button data-action="perform">Request</button></div>
           <input placeholder="Search" type="search">
           <button disabled>Unavailable</button>
           <button data-kind="user" class="tile" data-id="recipient">Player</button>
           <button data-action="universal-merchant">Merchant</button>
        </div>
      </div>`}));
  await page.goto("http://127.0.0.1:19852/");
  const identity={world:"local",user:"test",role:"player"};
  await page.evaluate(()=>{
    let root=document.querySelector("#directory");
    const dir={element:root,id:"item-piles-qol-trade-directory",get rendered(){return !root.hidden},
      close(){root.hidden=true}};
    globalThis.ui={windows:{}};
    globalThis.foundry={applications:{instances:new Map([["dir",dir]])}};
    globalThis.game={world:{id:"local"},user:{id:"test",role:1},socket:{connected:true},ready:true,
      modules:new Map([["item-piles-qol",{api:{ready:true},active:true}],["item-piles",{active:true}]]),
      settings:{get:()=>true}};
    document.querySelector(".item-piles-qol-request-trade").onclick=()=>root.hidden=false;
    globalThis.presses=0;
    root.querySelector("[data-action=perform]").onclick=()=>globalThis.presses++;
  });
  const a=createTradeWindow(page,identity);
  let frame=await a.run({op:"open"});
  assert.equal(frame.kind,"directory");
  assert.ok(frame.controls.every(c=>!["Private","Unavailable"].includes(c.label)));
  assert.equal(await page.evaluate(async data=>{
    const img=new Image();
    img.src="data:image/png;base64,"+data;
    await img.decode();
    const ctx=document.createElement("canvas").getContext("2d");
    ctx.drawImage(img,0,0);
    return ctx.getImageData(57,86,1,1).data[0];
  },frame.picture),23);
  const control=action=>frame.controls.find(c=>c.action===action);
  const merchant=control("universal-merchant");
  if(merchant)assert.equal((await a.run({op:"click",key:frame.key,id:merchant.id})).error,"request");
  assert.equal((await a.run({op:"open",merchant:true})).error,"request");
  frame=await a.run({op:"open"});
  assert.equal((await a.run({op:"click",key:frame.key,id:"elsewhere"})).error,"changed");
  assert.equal((await a.run({op:"poll",key:frame.key})).same,true);
  const perform={op:"click",key:frame.key,id:control("perform").id};
  frame=await a.run(perform);
  assert.equal(frame.kind,"directory");
  assert.equal((await a.run(perform)).error,"changed");
  assert.equal(await page.evaluate(()=>globalThis.presses),1);
  const search=frame.controls.find(c=>c.field==="search");
  frame=await a.run({op:"field",id:search.id,key:frame.key,value:"sword"});
  assert.equal(await page.locator("input").inputValue(),"sword");
  await page.locator(".tile").evaluate(n=>n.dataset.id="different");
  assert.equal((await a.run({op:"click",id:control("user").id,key:frame.key})).error,"changed");
  await page.evaluate(()=>{
    game.i18n={localize:k=>k};
    const element=document.createElement("section");
    element.className="item-piles-trading-sheet";
    element.style.cssText="position:absolute;top:0;left:0;z-index:500;width:450px;height:345px;background:white";
    element.innerHTML='<div class="item-piles-character-header trader">Owner</div><button>Accept</button>';
    document.body.append(element);
    const actor={isOwner:true};
    const obj={parent:actor,id:"torch",type:"loot",name:"Torch",isOwner:true,
      toDragData:()=>({type:"Item",uuid:"Actor.owned.Item.torch"})};
    actor.items=[obj,{...obj,name:"Other",isOwner:false}];
    actor.items.get=id=>id===obj.id?obj:undefined;
    ui.windows.trade={element,publicTradeId:"fixture",store:{isUserParticipant:true,leftTraderActor:actor,leftTraderUser:game.user},
      close(){element.remove();delete ui.windows.trade}};
    element.addEventListener("drop",e=>{globalThis.drop=JSON.parse(e.dataTransfer.getData("text/plain"))});
  });
  frame=await a.run({op:"poll",key:frame.key});
  assert.equal(frame.kind,"trade");
  assert.deepEqual(frame.inventory.map(i=>i.name),["Torch"]);
  assert.equal((await a.run({op:"offer",key:frame.key,id:"client-supplied"})).error,"changed");
  frame=await a.run({op:"offer",key:frame.key,id:frame.inventory[0].id});
  assert.deepEqual(await page.evaluate(()=>globalThis.drop),{type:"Item",uuid:"Actor.owned.Item.torch"});
  frame=await a.run({op:"back",key:frame.key});
  assert.equal(frame.kind,"directory");
  await page.evaluate(()=>game.user.role=4);
  assert.equal((await a.run({op:"poll",key:frame.key})).error,"session");
  await page.evaluate(()=>game.user.role=1);
  assert.equal((await a.run({op:"close"})).closed,true);
  assert.equal(await page.locator("#directory").isVisible(),false);
  console.log("PASS QOL role, isolation, stale actions, fields, logout and no duplicate trade");
} finally {
  await browser.close();
}
