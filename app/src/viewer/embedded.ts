// The entry of the folder File > Export > Web page writes: the model is `model.js` next to the page, read from its global.
import { mount, notice } from "./main";
import { PAGE_GLOBAL, readPage } from "./page";

try {
  mount(readPage((window as unknown as Record<string, unknown>)[PAGE_GLOBAL]), { setTitle: true });
} catch {
  notice("broken");
}
