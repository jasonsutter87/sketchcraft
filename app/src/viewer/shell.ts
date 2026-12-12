// The hosted viewer: the exported page's viewer with the model taken from an https link (`#src=`) or a file on this device,
// instead of from `model.js`. It only ever shows what it is given: the model is data, not code (source.ts), and nothing in it
// opens a link, an app or a page. Whose model it is stays on screen (the source line); the tab's title stays ours.
import "./shell.scss";
import { mount } from "./main";
import { loadModelFromFile, loadModelFromUrl, ModelSourceError, readHash, type LoadedModel, type ModelSource, type SourceFailure } from "./source";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const gate = $("gate");
const status = $("gate-status");
let busy = false;

const showStatus = (kind: "loading" | SourceFailure) => {
  status.textContent = status.dataset[kind] ?? "";
  status.hidden = false;
};

/** "Model from my-bucket.s3.amazonaws.com": the source, as text only, always on screen once a model is shown. Our own Warehouse says so instead. */
function sourceText(line: HTMLElement, source: ModelSource): string {
  if (source.kind === "file") return line.dataset.file ?? "";
  if (source.warehouse) return line.dataset.warehouse ?? "";
  return (line.dataset.url ?? "").replace("{host}", () => source.host);
}

function showSource(source: ModelSource) {
  const line = $("source");
  line.textContent = sourceText(line, source);
  $("source-bar").hidden = false;
}

function show({ page, source }: LoadedModel) {
  // the model's own title is never the tab's: `setTitle` stays off
  // a page that cannot be drawn is a model that could not be loaded: the gate stays, with its words, and Choose works again
  if (!mount(page, { setTitle: false, onFail: () => showStatus("load") })) return;
  gate.hidden = true;
  document.body.classList.add("loaded");
  showSource(source);
}

async function open(load: () => Promise<LoadedModel>) {
  if (busy) return;
  busy = true;
  showStatus("loading");
  try {
    show(await load());
  } catch (e) {
    showStatus(e instanceof ModelSourceError ? e.kind : "load");
  } finally {
    busy = false;
  }
}

const openFile = (file: File | undefined) => file && !document.body.classList.contains("loaded") && void open(() => loadModelFromFile(file));

const fileInput = $<HTMLInputElement>("file");
$("pick").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => openFile(fileInput.files?.[0]));
// a dropped file is never opened by the browser itself (it would leave the page): the drop is ours either way
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault();
  openFile(e.dataTransfer?.files[0]);
});
// another model: start the page again (a model is drawn once per page, and a local file is never kept)
$("another").addEventListener("click", () => {
  history.replaceState(null, "", location.pathname + location.search);
  location.reload();
});
window.addEventListener("hashchange", () => location.reload());

const { src: link, embed } = readHash(location.hash);
// embedded in a page (an iframe): the same viewer and the same guards, with less chrome around it (shell.scss `.embedded`)
if (embed) document.body.classList.add("embedded");
if (link != null) void open(() => loadModelFromUrl(link));
