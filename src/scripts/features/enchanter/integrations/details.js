/** Keep descriptive text inert. Never send provider HTML, links, rolls or script data to a view. */
export function textOf(value) {
  if (typeof value !== "string") return;
  if (!value.includes("<")) return value.trim().slice(0, 800);
  const node = document.createElement("template");
  node.innerHTML = value;
  node.content.querySelectorAll("script,style,section.secret,.gm-only").forEach((el) => el.remove());
  node.content.querySelectorAll("br,p,li").forEach((el) => el.after(" "));
  return node.content.textContent.replace(/\s+/g, " ").trim().slice(0, 800);
}

/** Optional read-only helpers from the installed module. Never load a remote script. */
export function installed(file) {
  const url = foundry.utils.getRoute("modules/" + file);
  return import(/* @vite-ignore */ url);
}

export function description(item) {
  return textOf(item.system?.description?.value);
}
