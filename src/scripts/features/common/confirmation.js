/** Build a confirmation from plain text. Close and Enter both decline the operation. */
export function confirmation(label, title, accept) {
  const content = document.createElement("section");
  const line = (tag, text, parent = content) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const show = () =>
    foundry.applications.api.DialogV2.confirm({
      window: { title: label(title) },
      content: content.outerHTML,
      modal: true,
      rejectClose: false,
      yes: { label: label(accept), default: false },
      no: { label: label("cancel"), default: true },
    });
  return { content, line, show };
}
