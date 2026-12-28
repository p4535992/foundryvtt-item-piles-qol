// Use inert markup only to extract text. Do not enrich links, rolls or embedded documents.
export function publicText(html) {
  if (typeof html !== "string" || !html.trim()) return;
  const template = document.createElement("template");
  template.innerHTML = html;
  const body = template.content;
  for (const node of body.querySelectorAll(
    'script,style,template,iframe,object,embed,[hidden],[aria-hidden="true"],.secret,.gm-only,[data-visibility]:not([data-visibility="all"])',
  ))
    node.remove();
  for (const node of body.querySelectorAll("br,p,li,div,h1,h2,h3,h4,tr")) node.after("\n");
  return (
    body.textContent
      .replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, "$1")
      .replace(/\[\[[\s\S]*?\]\](?:\{([^}]*)\})?/g, "$1")
      .replace(/[ \t]+/g, " ")
      .replace(/\s*\n\s*/g, "\n")
      .trim() || undefined
  );
}
