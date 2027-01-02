// Bind encounter names to authorized Foundry actors or actor packs. The uploaded
// JSON stays in the browser. Only explicit, bounded references cross the bridge.
export async function encounterBuilder({moduleId,world,user,role,action,selection:p={}}) {
  const {game}=globalThis;
  if(role!=="gm"||!game?.ready||!game.socket?.connected||game.world.id!==world||
     game.user.id!==user||game.user.role!==4) return {error:"session"};
  if(!game.modules.get(moduleId)?.api?.ready) return {error:"modules"};
  const allowed=a=>a && a.type!=="character" && !a.hasPlayerOwner && !game.itempiles?.API?.isValidItemPile?.(a);
  const packs=game.packs.filter(b=>b.documentName==="Actor" && b.visible && b.metadata.packageName===game.system.id);
  const scene=game.scenes.active;
  const changed={error:"changed"};
  if(action==="npcs"){
    const skipped=[];
    const rows=game.actors.filter(allowed).map(a=>({id:a.id,name:a.name,pack:""}));
    for(const b of packs){
      if(rows.length>=4000){skipped.push(b.metadata.label);continue}
      let index;
      try{index=await b.getIndex({fields:["name","type"]})}
      catch{skipped.push(b.metadata.label);continue}
      for(const row of index) if(row.type!=="character" && rows.length<4000)
        rows.push({id:row._id,name:row.name,pack:b.collection,source:b.metadata.label});
    }
    return {scene:scene?.id,skipped,rows:rows.sort((a,b)=>a.name.localeCompare(b.name))};
  }
  if(action!=="deploy"||!scene||scene.id!==p.scene||game.combat||!Array.isArray(p.group)||
      p.group.length<1||p.group.length>15||!p.group.every(r=>r&&typeof r.id==="string"&&
      /^[A-Za-z0-9_-]{1,64}$/.test(r.id)&&typeof r.pack==="string"&&Number.isInteger(r.count)&&
      r.count>=1&&r.count<=15)||p.group.reduce((n,r)=>n+r.count,0)>15) return changed;
  const roster=[];
  for(const entry of p.group){
    const b=packs.find(v=>v.collection===entry.pack);
    const actor=entry.pack?await b?.getDocument(entry.id):game.actors.get(entry.id);
    if(!allowed(actor)) return changed;
    roster.push({actor,count:entry.count});
  }
  const d=scene.dimensions, g=scene.grid.size||100, docs=[];
  const occupied=scene.tokens.map(t=>({x:t.x,y:t.y,w:t.width*g,h:t.height*g}));
  const locate=(w,h)=>{
    for(let i=0;i<144;i++){
      const x=Math.round(d.sceneX+d.sceneWidth/2)+(i%12-5)*g;
      const y=Math.round(d.sceneY+d.sceneHeight/2)+(Math.floor(i/12)-5)*g;
      if(d.sceneRect.contains(x,y)&&d.sceneRect.contains(x+w-1,y+h-1)&&
          !occupied.some(t=>t.x<x+w&&t.y<y+h&&x<t.x+t.w&&y<t.y+t.h)){
        occupied.push({x,y,w,h}); return {x,y};
      }
    }
  };
  for(const {actor,count} of roster){
    for(let n=0;n<count;n++){
      const pos=locate((actor.prototypeToken?.width||1)*g,(actor.prototypeToken?.height||1)*g);
      if(!pos) return changed;
      docs.push({actor,pos});
    }
  }
  if(!scene.active||game.combat) return changed;
  const imports=new Map(), ready=[];
  for(const {actor,pos} of docs){
    if(actor.pack&&!imports.has(actor.uuid)){
      const existing=game.actors.find(a=>a.flags?.core?.sourceId===actor.uuid&&allowed(a));
      const data=game.actors.fromCompendium(actor);
      delete data._id;
      imports.set(actor.uuid,existing || await globalThis.CONFIG.Actor.documentClass.create(data,{renderSheet:false}));
    }
    const local=actor.pack?imports.get(actor.uuid):actor;
    if(!local||!scene.active) return {error:"uncertain"};
    const doc=await local.getTokenDocument({...pos,actorLink:false,hidden:false,disposition:-1});
    ready.push(doc.toObject());
  }
  const result=await scene.createEmbeddedDocuments("Token",ready);
  return {ok:true,added:result.length};
}

