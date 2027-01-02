// Portable Item Piles QoL feature. This function also runs inside the authenticated
// Companion page of older modules. Keep it independent of bundled imports.
export async function externalScene({moduleId,world,user,role,action,selection:p={}}) {
  const {game,canvas:c}=globalThis;
  const gm=role==="gm";
  if(!game?.ready || !game.socket?.connected || game.world.id!==world || game.user.id!==user ||
      !(gm?game.user.role===4:[1,2].includes(game.user.role))) return {error:"session"};
  if(!game.modules.get(moduleId)?.api?.ready) return {error:"modules"};
  const scene=game.scenes.active;
  const changed={error:"changed"};
  if(!scene || !c?.ready || c.scene?.id!==scene.id)
    return action==="scene"?{available:false}:changed;
  const d=scene.dimensions,grid=scene.grid.size||100;
  const center={x:d.sceneX+d.sceneWidth/2,y:d.sceneY+d.sceneHeight/2};
  const renderer=c.app.renderer,view=renderer.view || renderer.canvas || c.app.view;
  const width=renderer.screen.width,height=renderer.screen.height;
  const pan=()=>c.pan({...center,scale:Math.min(width/d.sceneWidth,height/d.sceneHeight)});
  const current=()=>game.combats.find(b=>b.scene?.id===scene.id && b.active);
  const number=v=>Number.isFinite(v)?v:null;
  const stats=a=>{
    const s=a?.system || {};
    const hp=s.attributes?.hp || s.hp || s.health || s.wounds || {};
    const scores=Object.entries(s.abilities || {}).flatMap(([key,val])=>
      typeof val?.mod==="number"&&Math.abs(val.mod)<=100 ? [{key,bonus:val.mod}]:[]);
    return {hp:number(hp.value),max:number(hp.max),ac:number(s.attributes?.ac?.value),scores,
      type:a?.type,actorId:a?.id};
  };
  if(action==="scene"){
    // Capture only the native render surface of this session. No DOM, raw map URL,
    // GM thumbnail, hidden actors or unfiltered token documents go to a player.
    await pan();
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const key=c.scene?.id;
    if(key!==scene.id || !scene.active || !c.ready || !game.socket.connected) return changed;
    renderer.render(c.stage);
    const image=view.toDataURL("image/jpeg",.82);
    if(image.length<100 || image.length>2500000) return {error:"scene"};
    const result={available:true,scene:key,image,width,height,title:scene.name};
    if(!gm) return result;
    result.pieces=c.tokens.placeables.filter(t=>t.document.parent===scene).map(t=>{
      const pos=c.stage.toGlobal(t.center);
      return {id:t.id,name:t.name,hidden:t.document.hidden,x:pos.x,y:pos.y,
        px:t.document.x,py:t.document.y,size:Math.max(t.w,t.h)*c.stage.scale.x,...stats(t.actor)};
    });
    const b=current();
    result.battle=b?{id:b.id,round:b.round,turn:b.turn,started:b.started,
      order:b.turns.map(t=>({name:t.name,initiative:t.initiative,active:t.id===b.combatant?.id}))}:null;
    return result;
  }
  if(!gm || p.scene!==scene.id) return changed;
  const token=scene.tokens.get(p.piece), b=current();
  if(action==="npcSheet"){
    if(!token?.actor || !token.actor.isOwner) return changed;
    return {actor:token.actor.id,piece:token.id};
  }
  if(action==="move"){
    if(!token || token.x!==p.px || token.y!==p.py ||
        !Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>width||p.y>height) return changed;
    await pan();
    const pt=c.stage.toLocal({x:p.x,y:p.y});
    const w=token.object?.w || grid,h=token.object?.h || grid;
    const pos={x:Math.round(pt.x-w/2),y:Math.round(pt.y-h/2)};
    const snapped=scene.grid.type && token.object?.getSnappedPosition?.(pos) || pos;
    if(!d.sceneRect.contains(snapped.x,snapped.y) ||
        !d.sceneRect.contains(snapped.x+w-1,snapped.y+h-1) ||
        !scene.active || token.x!==p.px || token.y!==p.py) return changed;
    await token.update({x:snapped.x,y:snapped.y},{animate:false});
    if(token.x!==snapped.x||token.y!==snapped.y) return {error:"uncertain"};
    return {ok:true,x:token.x,y:token.y};
  }
  if(action==="dice"){
    if(!token?.actor || ![4,6,8,10,12,20,100].includes(p.faces) ||
        !Number.isInteger(p.count)||p.count<1||p.count>20||
        !Number.isInteger(p.bonus)||Math.abs(p.bonus)>100) return changed;
    const score=p.score?stats(token.actor).scores.find(s=>s.key===p.score):null;
    if(p.score&&!score) return changed;
    const mod=score?.bonus??p.bonus;
    const formula=(score?"1d20":p.count+"d"+p.faces)+(mod<0?" - ":" + ")+Math.abs(mod);
    const roll=await new globalThis.Roll(formula).evaluate();
    return {ok:true,total:roll.total,formula,name:token.name,values:roll.dice.flatMap(d=>d.results.map(r=>r.result))};
  }
  if(action==="combat"){
    if(p.command==="create"){
      if(b || game.combat || !scene.tokens.size) return changed;
      const entries=scene.tokens.filter(t=>t.actor && !t.hidden)
        .map(t=>({tokenId:t.id,sceneId:scene.id,actorId:t.actorId}));
      if(!entries.length) return changed;
      const battle=await globalThis.CONFIG.Combat.documentClass.create({scene:scene.id,active:true,combatants:entries});
      if(!battle) return {error:"uncertain"};
      return {ok:true};
    }
    if(!b||p.battle!==b.id||p.round!==b.round||p.turn!==b.turn) return changed;
    if(p.command==="initiative"&&!b.started) await b.rollAll();
    else if(p.command==="start"&&!b.started) await b.startCombat();
    else if(p.command==="next"&&b.started) await b.nextTurn();
    else if(p.command==="end") await b.delete();
    else return changed;
    return {ok:true};
  }
  return {error:"request"};
}

