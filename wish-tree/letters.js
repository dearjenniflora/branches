import { activityLink, api as request } from "../christmas/client.js?v=12";
export { savedTrees } from "../christmas/client.js?v=12";

export function api(path, options) {
  const host = window.frameElement?.postal;
  if (host?.id && path === "trees/" + host.id + "/owner") return Promise.resolve(host.current());
  return request(path, options);
}

// Called only for an owner tree found on this device. No private key goes into a link.
export function mailbox(id) {
  const home = activityLink("owner", id);
  document.querySelector(".branch-links a:last-child").href = home;
  const book = new URL(home);
  book.searchParams.set("book", "1");
  let link = document.getElementById("postal-book");
  if (!link) {
    link = document.createElement("a");
    link.id = "postal-book";
    link.target = "_top";
    link.textContent = "全部祝福";
    link.style.cssText = "color:var(--gold);font-size:13px;display:inline-flex;align-items:center;min-height:38px;text-decoration:underline;text-underline-offset:4px";
    document.querySelector(".top .row").prepend(link);
    const info = document.querySelector("#unlock p + p");
    if (info) {
      const free = link.cloneNode(true);
      free.id = "postal-free";
      free.textContent = "去祝福册免费读完所有来信 ↗";
      info.replaceChildren(free);
    }
  }
  link.href = book;
  const free = document.getElementById("postal-free");
  if (free) free.href = book;
  const key = "branches.christmas.mail." + id;
  return message => {
    if (!Number.isSafeInteger(message.id)) return;
    try {
      const store = JSON.parse(localStorage.getItem(key)) || {};
      const flags = new Map(store.entries);
      flags.set(message.id, true);
      localStorage.setItem(key, JSON.stringify({ entries: [...flags], complete: !!store.complete }));
    } catch {}
  };
}
