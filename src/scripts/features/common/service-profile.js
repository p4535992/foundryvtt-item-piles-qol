import { MODULE_ID, translationKey } from "../../constants.ts";
import { publicText } from "./public-text.js";

/** Match the merchant portrait and public pile description. Actor biographies can contain private notes. */
export function serviceProfile(actor) {
  const data = actor.getFlag("item-piles", "data");
  return {
    name: actor.name,
    img: data?.merchantImage || actor.img,
    description: publicText(data?.description),
  };
}

export const biographyLabel = () => game.i18n.localize(translationKey("Biography"));

/** Display a read-only story, keeping the existing rich description in the GM's bank management view. */
export async function showBiography(profile, managementDescription) {
  const content = document.createElement("article");
  content.className = MODULE_ID + "-biography";
  if (profile.img) {
    const portrait = document.createElement("img");
    portrait.src = profile.img;
    portrait.alt = "";
    content.append(portrait);
  }
  const name = document.createElement("strong");
  name.textContent = profile.name;
  const story = document.createElement("div");
  if (managementDescription && game.user.isGM) {
    story.innerHTML = await foundry.applications.ux.TextEditor.implementation.enrichHTML(managementDescription, {
      secrets: true,
    });
  } else {
    story.textContent = profile.description;
    story.className = "plain";
  }
  content.append(name, story);
  return foundry.applications.api.DialogV2.prompt({
    window: { title: biographyLabel(), icon: "fa-solid fa-book-open" },
    position: { width: Math.min(530, window.innerWidth - 24), height: "auto" },
    content: content.outerHTML,
    modal: true,
    rejectClose: false,
    ok: { label: "Close", icon: "fa-solid fa-xmark" },
  });
}
