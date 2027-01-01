// Browser-only model for service controls. No Foundry server or accounts required.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {createTradeWindow} from "./qol-window.mjs";

const browser=await chromium.launch({chromiumSandbox:true});
try {
  const page=await browser.newPage();
  await page.route("http://127.0.0.1:19852/**",route=>route.fulfill({
    contentType:"text/html",body:`<!DOCTYPE html>
    <style>section{width:620px;height:370px;background:white}button,.tab,.item-row,.item-piles-grid-item-hover{display:block;width:120px;height:40px}
    #dir{overflow:auto}#dir .grid{margin-top:500px}</style>
    <button class="item-piles-qol-request-trade">open</button>
    <section id="dir" hidden><div class="directory">
     <div data-panel="Actions"></div>
     <div data-panel="OwnedActors"><button data-kind="source" data-id="hero" aria-pressed="true" class="tile">Adventurer</button></div>
     <div class="grid">
      <div data-panel="Vaults"><button class="tile" data-kind="pile">Vault</button></div>
      <div data-panel="Auctions"><button class="tile" data-kind="pile">Auction</button></div>
      <div data-panel="Merchants"><button class="tile" data-kind="pile" disabled>Closed</button></div>
      <div data-panel="Unknown"><button class="tile" data-kind="pile">Not a service</button></div>
     </div>
    </div></section>`}));
  await page.goto("http://127.0.0.1:19852/");
  await page.evaluate(()=>{
    const root=document.querySelector("#dir"),apps=new Map();
    const dir={element:root,id:"item-piles-qol-trade-directory",get rendered(){return !root.hidden},
      close(){root.hidden=true}};
    const actor={id:"hero",name:"Adventurer",documentName:"Actor",type:"character",isOwner:true,getFlag:()=>true};
    const obj={parent:actor,id:"torch",type:"loot",name:"Torch",isOwner:true,
      toDragData:()=>({type:"Item",uuid:"Actor.hero.Item.torch"})};
    actor.items=[obj,{...obj,name:"Other",isOwner:false}];
    actor.items.get=id=>id===obj.id?obj:undefined;
    globalThis.ui={windows:{}};
    globalThis.foundry={applications:{instances:apps},utils:{fromUuidSync:id=>id==="hero"?actor:null}};
    globalThis.game={world:{id:"local"},user:{id:"test",role:1},socket:{connected:true},ready:true,
      system:{id:"dnd5e"},users:{activeGM:{}},actors:new Map([["hero",actor]]),
      itempiles:{API:{isValidItemPile:()=>false}},i18n:{localize:k=>k},
      modules:new Map([["item-piles-qol",{api:{ready:true},active:true}],["item-piles",{active:true}]]),
      settings:{get:()=>true,settings:{has:()=>true}}};
    apps.set("dir",dir);
    globalThis.transfers=[];
    globalThis.allowed=true;
    document.querySelector(".item-piles-qol-request-trade").onclick=()=>root.hidden=false;
    for(const n of root.querySelectorAll("button[data-kind=pile]")){
      n.ondblclick=()=>{
        const vault=n.innerText==="Vault";
        const el=document.createElement("section");
        el.style.cssText="position:absolute;inset:0;z-index:300";
        el.innerHTML='<div class="pile-body"><div class="tabs" style="position:absolute;bottom:-30px"><div class="tab">Bids</div></div><div class="main">'+
          '<div class="item-list-entry"><div class="item-row">Lantern</div></div></div>'+
          '<div class="item-piles-grid-background"><div class="item-piles-grid-item-hover">Goods</div></div>'+
          '<button data-action="open-sheet">Edit</button><div class="editor"><input value="private"></div></div>';
        document.body.append(el);
        el.querySelector(".tab").onclick=e=>e.currentTarget.classList.add("active");
        el.querySelector(".main").ondrop=e=>transfers.push(["list",JSON.parse(e.dataTransfer.getData("text")).uuid]);
        el.querySelector(".item-piles-grid-item-hover").ondblclick=()=>transfers.push(["withdraw"]);
        el.querySelector(".item-row").onclick=()=>{
          const d=document.createElement("dialog");
          d.innerHTML='<div class="dialog-content">Confirm</div><button data-action="no">Decline</button>';
          document.body.append(d);d.showModal();
          const close=()=>{d.close();d.remove();apps.delete("dialog")};
          d.querySelector("button").onclick=close;
          apps.set("dialog",{id:"choose",constructor:{name:"DialogV2"},element:d,close});
        };
        apps.set("service",{element:el,recipient:actor,id:vault?"item-pile-vault-x":"auctioneer-qol-x",
          store:{gridData:{subscribe(fn){fn({canDepositItems:allowed,canWithdrawItems:allowed});return ()=>{}}}},
          onDropData:d=>transfers.push(["deposit",d.uuid]),close(){el.remove();apps.delete("service")}});
      };
    }
  });
  const a=createTradeWindow(page,{world:"local",user:"test",role:"player"});
  let frame=await a.run({op:"open"});
  const act=async(op,options={})=>{
    const result=await a.run({op,key:frame.key,...options});
    if(result.key)frame=result;
    return result;
  };
  const id=group=>frame.directory.find(x=>x.group===group).id;
  assert.equal(frame.directory.length,4);
  assert.ok(frame.status.online && frame.status.money && frame.status.items);
  assert.equal((await act("visit",{id:id("Merchants")})).error,"changed");
  await act("visit",{id:id("Vaults")});
  assert.equal(frame.service,"Vaults");
  assert.deepEqual(frame.inventory.map(o=>o.name),["Torch"]);
  assert.ok(!frame.controls.some(c=>c.action==="open-sheet"||c.value==="private"));
  await page.evaluate(()=>game.users.activeGM=null);
  assert.equal((await act("offer",{id:frame.inventory[0].id})).error,"changed");
  await act("poll");
  assert.equal(frame.status.online,false);
  assert.equal(frame.inventory.length,0);
  await page.evaluate(()=>game.users.activeGM={});
  await act("poll");
  await page.evaluate(()=>globalThis.allowed=false);
  assert.equal((await act("offer",{id:frame.inventory[0].id})).error,"changed");
  await page.evaluate(()=>globalThis.allowed=true);
  const old=frame;
  await act("offer",{id:old.inventory[0].id});
  assert.equal((await a.run({op:"offer",key:old.key,id:old.inventory[0].id})).error,"changed");
  await act("click",{id:frame.controls.find(c=>c.withdraw).id,intent:"withdraw"});
  await act("back");await act("visit",{id:id("Auctions")});
  assert.equal(frame.service,"Auctions");
  assert.ok(frame.tabs.some(c=>c.label==="Bids"));
  await act("visit",{id:frame.tabs[0].id});
  assert.equal(frame.tabs[0].selected,true);
  await act("offer",{id:frame.inventory[0].id});
  await act("click",{id:frame.controls.find(c=>c.label==="Lantern").id});
  assert.equal(frame.kind,"serviceDialog");
  const decline=frame.controls.find(c=>c.action==="no").id;
  await page.evaluate(()=>document.querySelector(".dialog-content").textContent="Revised price");
  assert.equal((await act("click",{id:decline})).error,"changed");
  await act("poll");
  assert.equal(frame.kind,"serviceDialog");
  await act("click",{id:frame.controls.find(c=>c.action==="no").id});
  assert.equal(frame.kind,"service");
  await page.evaluate(()=>game.actors.get("hero").isOwner=false);
  assert.equal((await act("offer",{id:frame.inventory[0].id})).error,"changed");
  assert.deepEqual(await page.evaluate(()=>transfers),[
    ["deposit","Actor.hero.Item.torch"],["withdraw"],["list","Actor.hero.Item.torch"]
  ]);
  assert.equal((await act("close")).closed,true);
  console.log("PASS service discovery, locked actor, Vault, auctions, modal, disabled, stale and revoked controls");
}finally{await browser.close()}
