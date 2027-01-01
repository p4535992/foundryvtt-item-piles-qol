// The session, not the DOM, authorizes each operation on the Foundry side.
export function setupTable({$,el,t,request,getCatalog,fail,showSheet}) {
  const panel=$("tabletop"), frame=$("frame"), tools=$("tools"), status=$("mapStatus");
  const button=(label,fn)=>{const b=el("button",label); b.type="button"; b.onclick=fn; return b};
  let view,selected,interval,busy=false,moving=false,actors,revision=0;
  const gm=()=>getCatalog()?.role==="gm";
  const call=(action,selection={})=>request(action,{selection,nonce:getCatalog()?.nonce});
  const piece=()=>view?.pieces?.find(r=>r.id===selected);
  const describe=p=>p.name+" · "+(p.max>0?(p.hp??"–")+"/"+p.max+t(" PF"," HP"):t("PF non impostati","HP not set"))+
    (p.ac==null?"":" · "+t("CA ","AC ")+p.ac)+(p.hidden?t(" · nascosto"," · hidden"):"");
  function reset(){
    pending=null; revision++; clearInterval(interval); moving=false; frame.hidden=true;frame.removeAttribute("src");
    drag=lastTap=null; folded=false;
    marker.hidden=true;frame.classList.remove("placing","canMove");
    $("toggleTools").hidden=true;
    $("searchNPC").value="";
    for(const id of ["packNote","packRows","packNPC"])$(id).replaceChildren();
    tab("actorsPane");
    view=actors=selected=undefined;skipped=[];matching=null;
    for(const id of ["rolls","roster","abilities","initiative","cast","selectedName","mapStatus"]) $(id).replaceChildren();
    $("loadGroup").value="";
    tools.hidden=true;
  }
  let refreshing=false,pending;
  async function run(fn){
    if(!panel.open || $("tokenSheet").open)return;
    if(busy){
      // A periodic read must never swallow the next explicit user command.
      if(refreshing && fn!==refresh && !pending) pending=fn;
      return;
    }
    refreshing=fn===refresh;
    tools.inert=!refreshing;
    $("redraw").disabled=true;
    if(!refreshing)status.textContent=t("Richiesta a Foundry…","Waiting for Foundry…");
    busy=true;
    const mark=revision;
    try{
      await fn();
      if(status.textContent===t("Richiesta a Foundry…","Waiting for Foundry…"))status.textContent="";
    }
    catch(e){
      if(mark!==revision) return;
      if(["session","modules"].includes(e.message)){panel.close(); fail(e); return}
      status.textContent=e.message==="changed"?t("La scena è cambiata. Aggiorna prima di riprovare.","Scene changed. Refresh first."):
        e.message==="file"?t("Usa il JSON esportato dal generatore con 1–15 avversari.","Use a builder export with 1–15 foes."):
        t("Operazione non confermata. Verifica la scena e aggiorna prima di riprovare.","Action not confirmed. Check the scene and refresh before retrying.");
    } finally {
      busy=refreshing=false;tools.inert=false;$("redraw").disabled=false;
      const next=pending;pending=null;
      if(next && mark===revision && panel.open)void run(next);
    }
  }
  function focus(p) {
    moving=false;
    selected=p?.id;
    frame.classList.remove("placing");
    $("inspector").hidden=!p;
    $("roster").replaceChildren(...(view.pieces||[]).map(r=>{
      const b=button(describe(r),()=>focus(r));
      b.onkeydown=e=>{if(e.key==="Enter" && r.id===selected){e.preventDefault();openPiece(r)}};
      b.setAttribute("aria-pressed",String(r.id===p?.id)); return b;
    }));
    paint();
    if(!p) return;
    $("selectedName").textContent=describe(p);
    $("abilities").replaceChildren(...p.scores.map(({key,bonus})=>
      button(key.toUpperCase()+" "+(bonus<0?"":"+")+bonus,()=>dice(key))));
  }
  function combat(){
    const b=view.battle;
    const action=(key,label)=>button(label,()=>{
      if(["create","end","initiative"].includes(key)&&!confirm(t("Confermi in Foundry? ","Confirm in Foundry? ")+label))return;
      write("combat",{command:key,battle:b?.id,round:b?.round,turn:b?.turn});
    });
    const target=$("initiative");
    if(!b) return target.replaceChildren(action("create",t("Crea con i token visibili","Create with visible tokens")));
    target.replaceChildren(el("p",t("Round ","Round ")+b.round),...b.order.map(r=>el("p",(r.active?"▶ ":"")+r.name+" · "+(r.initiative??"–"))));
    if(!b.started)target.append(action("initiative",t("Tira iniziativa","Roll initiative")),action("start",t("Inizia","Start")));
    else target.append(action("next",t("Prossimo turno","Next turn")));
    target.append(action("end",t("Termina ed elimina combattimento","End and delete combat")));
  }
  async function refresh(){
    const mark=revision;
    const r=await call("scene");
    if(mark!==revision || !panel.open)return;
    const before=view;
    if(drag || $("tokenSheet").open)return;
    view=r; frame.hidden=!r.available; layout();
    if(!r.available){moving=false;marker.hidden=true;frame.removeAttribute("src");status.textContent=t("Nessuna scena attiva disponibile.","No active scene available.");return}
    if(before?.scene!==r.scene){
      actors=null; $("cast").replaceChildren(); status.textContent="";
      selected=null; moving=false; tab("actorsPane");
    }
    $("mapTitle").textContent=r.title;
    frame.src=r.image;
    $("projection").style.setProperty("--aspect",String(r.width/r.height));
    if(gm()){
      if(!moving&&JSON.stringify(before?.pieces)!==JSON.stringify(view.pieces))focus(piece()||view.pieces[0]);
      if(JSON.stringify(before?.battle)!==JSON.stringify(r.battle))combat();
    }
  }
  function write(action,selection){
    run(async()=>{
      status.textContent=t("Aggiornamento…","Updating…");
      const result=await call(action,{scene:view.scene,...selection});
      if(getCatalog()?.role==="gm")getCatalog().nonce=result.nonce;
      if(!panel.open)return;
      if(action==="deploy"){$("cast").replaceChildren();actors=null}
      status.textContent=t("Aggiornato in Foundry","Updated in Foundry");
      await new Promise(resolve=>setTimeout(resolve,450));await refresh();
    });
  }
  function dice(score){
    run(async()=>{
      const result=await call("dice",{piece:selected,scene:view.scene,score,count:$("diceCount").valueAsNumber,faces:Number($("die").value),bonus:$("bonus").valueAsNumber});
      const log=$("rolls");
      log.prepend(el("div",result.name+" · "+(score?score.toUpperCase()+" ":"")+result.formula+" = "+result.total+" ["+result.values.join(", ")+"]"));
      while(log.childElementCount>5)log.lastElementChild.remove();
    });
  }
  $("movePiece").onclick=()=>{
    moving=!moving;frame.classList.toggle("placing",moving);
    status.textContent=moving?t("Tocca la destinazione sulla mappa. Premi Sposta per annullare.","Tap the destination. Press Move to cancel."):"";
  };
  // Overlay coordinates use the exact same frame as the selected Foundry token.
  const marker=$("marker");
  let drag,lastTap,folded=false;
  function paint(cursor) {
    const p=piece();
    marker.hidden=!gm() || !p;
    if(marker.hidden) return;
    marker.width=view.width;marker.height=view.height;
    const ctx=marker.getContext("2d"), radius=Math.max(15,p.size*.58);
    function ring(x,y){
      ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
      ctx.lineWidth=6;ctx.strokeStyle="#152734";ctx.stroke();
      ctx.lineWidth=3;ctx.strokeStyle="#ffd87f";ctx.stroke();
    }
    ring(p.x,p.y);
    if(cursor){
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(cursor.x,cursor.y);
      ctx.setLineDash([6,5]);ctx.stroke();ctx.setLineDash([]);
      ring(cursor.x,cursor.y);
    }
  }
  function point(ev){
    const box=frame.getBoundingClientRect();
    return {x:(ev.clientX-box.left)*view.width/box.width,y:(ev.clientY-box.top)*view.height/box.height};
  }
  function hit({x,y}){
    const distance=p=>Math.hypot(p.x-x,p.y-y);
    return view.pieces.filter(p=>distance(p)<=Math.max(20,p.size*.7)).sort((a,b)=>distance(a)-distance(b))[0];
  }
  function openPiece(p) {
    if(!gm() || !p) return;
    const data={piece:p.id,scene:view.scene};
    run(()=>showSheet("npcSheet",data,p.name));
  }
  frame.onpointerdown=ev=>{
    if(!gm() || !view?.available || !ev.isPrimary || ev.button!==0 || busy&&!refreshing || drag)return;
    const p=hit(point(ev));
    if(!moving && !p) return;
    if(!moving) focus(p);
    drag={pointer:ev.pointerId,x:ev.clientX,y:ev.clientY,token:piece(),scene:view.scene};
    frame.setPointerCapture(ev.pointerId);
  };
  frame.onpointermove=ev=>{
    if(!drag||drag.pointer!==ev.pointerId||moving)return;
    if(Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)>6) drag.moved=true;
    if(drag.moved) paint(point(ev));
  };
  frame.onlostpointercapture=frame.onpointercancel=ev=>{
    if(drag?.pointer===ev.pointerId){drag=null;paint()}
  };
  frame.onpointerup=ev=>{
    if(!drag || drag.pointer!==ev.pointerId)return;
    const dragStart=drag;
    const {token:p,moved,scene}=drag;
    drag=null;
    paint();
    if(!gm() || !p || scene!==view.scene || p.id!==selected)return;
    if(moving || moved || Math.hypot(ev.clientX-dragStart.x,ev.clientY-dragStart.y)>6){
      moving=false; lastTap=null; frame.classList.remove("placing");
      const {x,y}=point(ev);
      if(x<0 || y<0 || x>view.width || y>view.height)return;
      return write("move",{scene,piece:p.id,x,y,px:p.px,py:p.py});
    }
    if(ev.pointerType!=="mouse"){
      const now=performance.now();
      if(lastTap?.id===p.id && now-lastTap.time<380){lastTap=null;openPiece(p)}
      else lastTap={id:p.id,time:now};
    }
  };
  frame.ondblclick=ev=>{
    if(!gm()||moving||busy&&!refreshing||$("tokenSheet").open||!view?.available)return;
    const p=hit(point(ev));
    if(p){focus(p);openPiece(p)}
  };
  $("rollDie").onclick=()=>dice();
  $("fullSheet").onclick=()=>openPiece(piece());
  function layout(){
    const show=gm() && view?.available;
    $("toggleTools").hidden=!show;
    $("toggleTools").setAttribute("aria-expanded",String(!folded));
    tools.hidden=!show || folded;
    frame.classList.toggle("canMove",Boolean(show));
  }
  $("toggleTools").onclick=()=>{folded=!folded;layout()};
  function tab(name) {
    for(const btn of $("sceneTabs").children) {
      const active=btn.dataset.panel===name;
      btn.setAttribute("aria-pressed",String(active));
      $(btn.dataset.panel).hidden=!active;
    }
    tools.scrollTop=0;
    if(name!=="packsPane")matching=null;
    if(name==="packsPane") run(async()=>{ await loadActors(); drawActors() });
  }
  for(const btn of $("sceneTabs").children) btn.onclick=()=>tab(btn.dataset.panel);
  $("closeMap").onclick=()=>panel.close();
  panel.onclose=reset;
  $("redraw").onclick=()=>run(async()=>{status.textContent="";await refresh()});
  $("openScene").onclick=()=>{
    if(!getCatalog()||busy)return;
    reset();panel.showModal();status.textContent=t("Caricamento mappa…","Loading map…");
    run(refresh);
    interval=setInterval(()=>{if(!busy&&!drag&&!document.hidden&&!moving&&!$("tokenSheet").open&&panel.open)run(refresh)},gm()?3200:5000);
  };
  let skipped=[],matching;
  async function loadActors(){
    if(actors)return;
    const mark=revision;
    const data=await call("npcs");
    if (mark!==revision || !panel.open || view?.scene!==data.scene)throw Error("changed");
    actors=data.rows;skipped=data.skipped || [];
    const packs=new Map(actors.map(a=>[a.pack||"world",a.source||a.pack||t("Mondo","World")]));
    $("packNPC").replaceChildren(new Option(t("Tutte le origini","All sources"),""),
      ...[...packs].map(([key,title])=>new Option(title,key)));
  }
  function bind(div,a){
    div.actor=a;
    div.querySelector("button").textContent=a?a.name+" · "+(a.source||a.pack||t("Mondo","World")):
      t("Associa un PNG…","Choose an NPC…");
  }
  function row(name="",count=1,actor){
    if($("cast").childElementCount>=15)return;
    const div=el("div",null,"castRow"),qty=el("input");
    const choose=button("",()=>{
      matching=div;
      $("searchNPC").value=name;
      $("packNPC").value="";
      tab("packsPane");
    });
    const del=button("×",()=>div.remove());
    del.setAttribute("aria-label",t("Rimuovi PNG","Remove NPC"));
    qty.type="number";qty.min=1;qty.max=15;qty.value=count;qty.setAttribute("aria-label",t("Quantità","Quantity"));
    if(name)div.append(el("small",name));
    div.append(choose,qty,del);
    $("cast").append(div);
    const matches=actors.filter(a=>a.name.toLowerCase()===name.toLowerCase());
    bind(div,actor || (matches.length===1 ? matches[0] : null));
  }
  function drawActors(more=false){
    if(!actors) return;
    const pack=$("packNPC").value, q=$("searchNPC").value.trim().toLowerCase();
    const rows=actors.filter(a=>(!pack || (a.pack||"world")===pack) && a.name.toLowerCase().includes(q));
    const box=$("packRows");
    if(!more)box.replaceChildren();
    const start=box.childElementCount;
    for(const a of rows.slice(start,start+40)){
      const b=button("+ "+a.name,()=>{
        if(matching?.isConnected)bind(matching,a);
        else if($("cast").childElementCount<15)row("",1,a);
        else {status.textContent=t("Massimo 15 gruppi.","Maximum 15 groups.");return}
        matching=null;
        tab("battlePane");
        status.textContent=t("Aggiunto all’incontro. Verifica prima di schierare.","Added to the encounter. Review before deploying.");
      });
      b.append(el("small",a.source||a.pack||t("Mondo","World")));
      box.append(b);
    }
    $("moreNPC").hidden=box.childElementCount>=rows.length;
    $("packNote").textContent=rows.length+t(" PNG"," NPCs")+
      (skipped.length?t(" · Compendi esclusi: "," · Skipped packs: ")+skipped.join(", "):"");
  }
  $("moreNPC").onclick=()=>drawActors(true);
  $("searchNPC").oninput=$("packNPC").onchange=()=>drawActors();
  $("addRow").onclick=()=>{matching=null;$("searchNPC").value="";tab("packsPane")};
  $("loadGroup").onchange=event=>run(async()=>{
    const file=event.target.files?.[0];event.target.value="";
    if(!file||file.size>3000000) throw Error("file");
    let v;
    try{v=JSON.parse(await file.text())}catch{throw Error("file")}
    if(v?.format!=="5elibrary.encounter"||v.version!==1||!Array.isArray(v.foes)||!v.foes.length||v.foes.length>15||
      !Array.isArray(v.bestiary)||v.bestiary.length>80)throw Error("file");
    const groups=new Map();
    for(const f of v.foes){
      const name=v.bestiary.find(m=>m?.id===f?.ref)?.name;
      if(typeof name!=="string"||!name.trim()||name.length>180)throw Error("file");
      groups.set(name,(groups.get(name)||0)+1);
    }
    await loadActors();
    $("cast").replaceChildren();
    for(const [name,count] of groups)row(name,count);
    status.textContent=t("Verifica ogni abbinamento con la scheda di Foundry.","Check the Foundry match for each entry.");
  });
  $("placeGroup").onclick=()=>{
    const group=Array.from($("cast").children,div=>{
      const a=div.actor;return a&&{id:a.id,pack:a.pack,count:div.querySelector("input").valueAsNumber};
    });
    if(!group.length||group.some(x=>!x||!Number.isInteger(x.count)||x.count<1)||group.reduce((n,x)=>n+x.count,0)>15){
      status.textContent=t("Seleziona da 1 a 15 avversari e abbina tutti i PNG.","Choose 1–15 opponents and match all NPCs."); return;
    }
    if(confirm(t("Importare gli attori mancanti e creare i token visibili sulla mappa?","Import missing actors and create visible tokens on the map?")))
      write("deploy",{group});
  };
}

