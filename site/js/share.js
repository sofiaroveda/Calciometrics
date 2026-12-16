// A small "Share" button that opens a pop-up with a ready-made image to post: preview, download,
// the phone's own share menu (where the browser supports sharing files) and copy link.
// The image is only drawn when the pop-up opens, so pages stay light.
import { el } from "./common.js";

const SHARE_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';

let dialog = null;

/** One shared pop-up for the page, built the first time it's needed. */
function getDialog() {
  if (dialog) return dialog;
  dialog = el("dialog", "share-dialog");
  dialog.innerHTML = `
    <div class="share-head">
      <strong class="share-title"></strong>
      <button class="share-close" type="button" aria-label="Close">×</button>
    </div>
    <div class="share-preview"><span class="muted small">Making the image…</span></div>
    <div class="share-actions">
      <a class="share-action primary" data-action="download">Download image</a>
      <button class="share-action" type="button" data-action="native" hidden>Share…</button>
      <button class="share-action" type="button" data-action="copy">Copy link</button>
    </div>
    <p class="muted small share-hint">Post the image with the link, so people can see the full page.</p>`;
  dialog.querySelector(".share-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }); // click outside closes
  document.body.append(dialog);
  return dialog;
}

/**
 * A "Share" button. When pressed: draws the image with `draw()` (returns a canvas), and offers it.
 * { title: "Matchday 15", filename: "calciometrics-matchday-15.png", url: link to share, text: one line for the post }
 */
export function shareButton(getOptions) {
  const button = el("button", "share-button");
  button.type = "button";
  button.innerHTML = `${SHARE_ICON}<span>Share</span>`;
  button.addEventListener("click", () => open(getOptions()));
  return button;
}

let opening = 0; // so a slow drawing for an old choice can't replace the current one
let imageUrl = null;

async function open({ title, filename, url, text, draw }) {
  const d = getDialog();
  const id = ++opening;
  d.querySelector(".share-title").textContent = `Share: ${title}`;
  const preview = d.querySelector(".share-preview");
  preview.replaceChildren(el("span", "muted small", "Making the image…"));
  const download = d.querySelector('[data-action="download"]');
  const native = d.querySelector('[data-action="native"]');
  const copy = d.querySelector('[data-action="copy"]');
  download.setAttribute("aria-disabled", "true");
  native.hidden = true;
  copy.textContent = "Copy link";
  copy.onclick = async () => {
    await navigator.clipboard.writeText(url);
    copy.textContent = "Link copied";
  };
  d.showModal();

  const canvas = await draw();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (id !== opening || !blob) return;
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = URL.createObjectURL(blob);
  const img = el("img");
  img.src = imageUrl;
  img.alt = `Image to share: ${title}`;
  preview.replaceChildren(img);
  download.href = imageUrl;
  download.download = filename;
  download.removeAttribute("aria-disabled");

  // Phones (and some browsers) can hand the image straight to Instagram, WhatsApp, LinkedIn...
  const file = new File([blob], filename, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    native.hidden = false;
    native.onclick = () => navigator.share({ files: [file], title, text: `${text} ${url}` }).catch(() => {});
  }
}
