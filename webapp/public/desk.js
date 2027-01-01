// GM tools share a single, authenticated browser in Foundry. Serialize UI requests
// and discard old results when a session or the selected character changes.
export function setupDesk({$,el,t,request,portrait,fail,getCatalog,setCatalog}) {
  const gm=()=>getCatalog()?.role==="gm";
  const api=(action,selection)=>request(action,{selection,nonce:getCatalog()?.nonce});
  const denominations={pp:t("Platino","Platinum"),gp:t("Oro","Gold"),ep:t("Electrum","Electrum"),sp:t("Argento","Silver"),cp:t("Rame","Copper")};
  const kinds={weapon:t("Arma","Weapon"),equipment:t("Equipaggiamento","Equipment"),loot:t("Tesoro","Loot"),
    consumable:t("Consumabile","Consumable"),tool:t("Strumento","Tool"),container:t("Contenitore","Container"),
    spell:t("Incantesimo","Spell"),feat:t("Privilegio","Feature"),class:t("Classe","Class"),race:t("Specie","Species")};
  const button=(label,click)=>{const b=el("button",label);b.type="button";b.onclick=click;return b};
  function label(row,title,detail){
    const words=el("span",null,"itemWords");
    words.append(el("strong",title),el("small",detail));
    return [portrait(row),words];
  }
  let hero, current, generation=0, queue=Promise.resolve(), timer, listId=0, sheetId=0;
  const who=()=>({actor:hero.actor,player:hero.player});
  function run(fn) {
    const id=generation;
    queue=queue.then(async()=>{
      if (!gm() || generation!==id) return;
      $("openScene").disabled=$("leave").disabled=true;
      try { await fn(); }
      catch(e){
        if (generation!==id) return;
        if (e.message==="merchant") {
          $("hitCount").textContent=t("Mercante non disponibile. Controlla il modulo e le impostazioni QOL.","Merchant unavailable. Check QOL settings.");
        } else fail(e);
      } finally { $("openScene").disabled=$("leave").disabled=false; }
    });
    return queue;
  }
  const dialog=$("tokenSheet");
  function clearSheet(){
    sheetId++;
    $("sheetImage").removeAttribute("src");
    $("sheetNavigation").replaceChildren();
    $("sheetTitle").textContent=$("sheetNote").textContent="";
  }
  $("shutSheet").onclick=()=>dialog.close();
  dialog.onclose=clearSheet;
  async function showSheet(action,selection,title,control){
    const id=++sheetId;
    if (!dialog.open) { $("sheetTitle").textContent=title; dialog.showModal(); }
    $("sheetNote").textContent=t("Apertura scheda…","Opening sheet…");
    $("sheetNavigation").inert=true;
    try {
      const data=await api(action,{...selection,control});
      if (id!==sheetId || !gm() || !dialog.open) return;
      $("sheetImage").src="data:image/png;base64,"+data.picture;
      $("sheetNote").textContent="";
      $("sheetNavigation").replaceChildren(...data.controls.map(c=>{
        const b=button(c.label,()=>showSheet(action,selection,title,c.token));
        b.className="sheet-"+c.kind;
        b.setAttribute("aria-pressed",String(Boolean(c.active)));
        return b;
      }));
      dialog.scrollTop=0;
    } catch(e) {
      if(id!==sheetId) return;
      if(e.message==="session"){dialog.close();fail(e);return}
      $("sheetNote").textContent=t("Scheda non disponibile. Aggiorna e riaprila.","Sheet unavailable. Refresh and reopen.");
    } finally { if(id===sheetId) $("sheetNavigation").inert=false; }
  }
  $("heroSheet").onclick=()=>run(()=>showSheet("heroSheet",who(),hero.character));
  function clearOffer(){
    quoteId++;
    current=null;
    $("itemQty").disabled=false;
    $("offerDetails").hidden=true;
    $("offerHint").hidden=false;
    $("offerHint").textContent=t("Seleziona un oggetto per vederne i dettagli.","Select an item to see its details.");
    $("productGM").replaceChildren();
    for (const id of ["descriptionGM","priceGM","transferTo"]) $(id).textContent="";
    for(const row of $("stockRows").children) row.setAttribute("aria-pressed","false");
  }
  function reset(){
    generation++;
    listId++;
    clearTimeout(timer);
    if(dialog.open) dialog.close();
    clearSheet();
    hero=null;
    clearOffer();
    for(const id of ["party","recipient","walletGM","inventoryGM","stockRows","typeGM","originGM","rewardHint","hitCount","bagCount"]) $(id).replaceChildren();
    $("itemQuery").value="";
    $("coins").reset();
    $("deskBody").hidden=true;
    $("rewards").inert=false;
  }
  for(const [code,name] of Object.entries(denominations)) $("currency").add(new Option(name,code,code==="gp",code==="gp"));
  function choose(p) {
    generation++;
    clearTimeout(timer);
    hero=p;
    clearOffer();
    $("deskBody").hidden=false;
    $("party").replaceChildren(...getCatalog().players.map(row=>{
      const b=button("",()=>{if (row!==hero) choose(row)});
      b.append(...label(row,row.character,row.name+(row.active?" · online":"")));
      b.setAttribute("aria-pressed",String(row===hero));
      return b;
    }));
    $("recipient").replaceChildren(...label(p,p.character,p.name+(p.hp?" · "+p.hp.value+"/"+p.hp.max+t(" PF"," HP"):"")));
    $("walletGM").replaceChildren(...Object.entries(denominations).map(([code,name])=>{
      const n=el("span",p.coins[code]+" "+code.toUpperCase()); n.title=name; return n;
    }));
    const rows=p.inventory;
    $("bagCount").textContent=t("Inventario","Inventory")+" · "+rows.length;
    $("inventoryGM").replaceChildren(...rows.map(i=>{
      const r=el("div",null,"bagRow");
      const parent=rows.find(v=>v.id===i.container);
      r.append(...label(i,i.name,[parent?.name,kinds[i.type]||i.type,i.equipped?t("Equipaggiato","Equipped"):""].filter(Boolean).join(" · ")),el("b","×"+i.qty));
      return r;
    }));
    if(!rows.length) $("inventoryGM").append(el("p",t("Inventario vuoto","Inventory is empty")));
    $("purse").open=false;
    $("backpack").open=!matchMedia("(max-width: 695px)").matches;
    $("coins").reset();
    $("rewardHint").textContent="";
    if($("deskBody").classList.contains("compactGM"))search();
  }
  $("quickGM").onclick=()=>{
    clearTimeout(timer);
    const active=$("deskBody").classList.toggle("compactGM");
    $("quickGM").setAttribute("aria-expanded",String(active));
    if(hero && active)search();
  };
  function render(data) {
    $("quickGM").hidden=!data.players.length;
    const previous=hero?.player;
    setCatalog(data);
    $("rewards").hidden=false;
    $("world").textContent=data.world;
    $("identity").textContent="GM";
    if(!data.players.length){
      reset();
      $("rewardHint").textContent=data.sceneOnly?t("Apri Scena per gestire il tavolo.","Open Scene for the table."):
        t("Nessun giocatore con un personaggio assegnato.","No player has an assigned character.");
      return;
    }
    choose(data.players.find(p=>p.player===previous)||data.players[0]);
  }
  function fill(id,title,pairs) {
    const field=$(id), value=field.value;
    field.replaceChildren(new Option(title,""), ...pairs.map(([v,n])=>new Option(n,v)));
    field.value=value;
    if(field.selectedIndex<0) field.selectedIndex=0;
  }
  const caption=r=>[r.source,kinds[r.type]||r.type,r.variant].filter(Boolean).join(" · ");
  function search(append=false){
    clearTimeout(timer);
    const id=++listId;
    $("moreGM").hidden=true;
    if(!append){
      clearOffer();
      $("stockRows").replaceChildren();
      $("stockRows").scrollTop=0;
    }
    $("hitCount").textContent=t("Ricerca in corso…","Searching…");
    const params={...who(),query:$("itemQuery").value,source:$("originGM").value,kind:$("typeGM").value,
      offset:$("stockRows").childElementCount};
    run(async()=>{
      if(id!==listId) return;
      const data=await api("marketList",params);
      if(id!==listId || hero?.actor!==params.actor || hero?.player!==params.player) return;
      fill("originGM",t("Tutte le origini","All sources"),data.sources);
      fill("typeGM",t("Tutti i tipi","All types"),data.kinds.map(k=>[k,kinds[k]||k]));
      $("stockRows").append(...data.rows.map(r=>{
        const b=button("",()=>{
          clearOffer();
          b.setAttribute("aria-pressed","true");
          $("itemQty").value="1";
          quote(r.uuid,true);
        });
        b.append(...label(r,r.name,caption(r)));
        return b;
      }));
      $("moreGM").hidden=$("stockRows").childElementCount>=data.total;
      $("hitCount").textContent=data.total+t(" risultati"," results")+
        (data.skipped?.length?t(" · Compendi non disponibili: "," · Unavailable packs: ")+data.skipped.join(", "):"");
    });
  }
  $("moreGM").onclick=()=>search(true);
  $("itemQuery").oninput=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>search(),250);
  };
  $("originGM").onchange=$("typeGM").onchange=()=>search();
  let quoteId=0;
  function quote(uuid,focus){
    const id=++quoteId, gen=generation, version=listId;
    $("give").disabled=$("purchaseGM").disabled=true;
    const amount=$("itemQty").valueAsNumber;
    if(!$("itemQty").checkValidity()){ $("priceGM").textContent="—"; return; }
    $("priceGM").textContent="…";
    if(focus) $("offerHint").textContent=t("Caricamento…","Loading…");
    run(async()=>{
      const stale=()=>id!==quoteId || gen!==generation || version!==listId;
      if(stale()) return;
      let item;
      try { item=await api("offer",{...who(),uuid,amount}); }
      catch(e){
        if(stale()) return;
        clearOffer();
        $("offerHint").textContent=t("Anteprima non disponibile. Aggiorna il catalogo.","Preview unavailable. Refresh the catalog.");
        throw e;
      }
      if(stale() || amount!==$("itemQty").valueAsNumber) return;
      current=item;
      $("offerHint").hidden=true;
      $("offerDetails").hidden=false;
      $("productGM").replaceChildren(...label(item,item.name,caption(item)));
      $("transferTo").textContent="→ "+hero.character+" · "+hero.name;
      $("descriptionGM").textContent=item.description;
      $("itemQty").disabled=!item.stackable;
      $("priceGM").textContent=item.price || t("Solo regalo","Gift only");
      $("purchaseGM").disabled=!item.canBuy;
      $("purchaseGM").hidden=!item.price;
      $("purchaseGM").title=item.canBuy?"":t("Acquisto non disponibile per questo personaggio","Cannot buy for this character");
      $("give").disabled=false;
      if(focus && matchMedia("(max-width: 1000px)").matches) $("purchase").scrollIntoView({block:"nearest"});
    });
  }
  $("itemQty").oninput=()=>{if(current) quote(current.uuid,false)};
  function commit(mode){
    const coin=mode==="coin", currency=$("currency").value;
    const amount=coin?$("coinQty").valueAsNumber:current?.amount;
    if(!amount || !hero || (!coin && amount!==$("itemQty").valueAsNumber)) return;
    const title=mode==="buy"?t("Acquista per ","Buy for ")+current.price:t("Regala","Give");
    const name=coin?denominations[currency]:current.name;
    const dest=hero.character+" · "+hero.name;
    if(!window.confirm(title+"\n"+amount+" × "+name+"\n→ "+dest+"?"))return;
    const data={...who(),nonce:getCatalog().nonce,material:null,amount,...(coin?{currency}:{mode,offer:current.offer})};
    clearTimeout(timer);
    $("rewards").inert=true;
    run(async()=>{
      try{
        const result=await request("grant",data);
        $("status").hidden=true;
        render(result);
        $("rewardHint").textContent=t("Trasferimento completato","Transfer complete")+" · "+amount+" × "+name+" → "+dest;
      } catch(e) {
        clearOffer();
        $("rewardHint").textContent=t("Verifica la scheda e premi Aggiorna prima di riprovare.","Check the sheet and refresh before retrying.");
        throw e;
      } finally { $("rewards").inert=false; }
    });
  }
  $("give").onclick=()=>commit("give");
  $("purchaseGM").onclick=()=>commit("buy");
  $("coins").onsubmit=e=>{e.preventDefault();commit("coin")};
  $("reloadGM").onclick=()=>run(async()=>{
    const result=await request("catalog");
    $("status").hidden=true;
    render(result);
  });
  return {render,reset,showSheet};
}
