import { progress } from "./client.js?v=16";
// Keep the renderer mounted while the owner moves between the tree and letters.
// Only a same-origin renderer can reach these callbacks. No credentials in URLs.
export function particleView({ id, mailbox, onBack, onBook }) {
  const home = document.querySelector("#app");
  const sky = document.querySelector("postal-sky");
  const bar = document.querySelector(".postal-page .bar");
  const layer = document.createElement("section");
  layer.className = "postal-particles";
  layer.inert = true;
  layer.setAttribute("aria-label", "心愿圣诞树");
  const url = new URL("../wish-tree/?v=postal10", import.meta.url);
  if (id) url.hash = "mail=" + id;
  else url.searchParams.set("demo", "1");
  layer.innerHTML = `<div class="particle-wait">
    <button type="button" aria-label="返回圣诞邮局">← 圣诞邮局</button>
    <p role="status">正在点亮圣诞树…</p>
    <a hidden>重新打开</a>
  </div>`;
  const back = layer.querySelector("button");
  back.onclick = onBack;
  const fallback = layer.querySelector("a");
  fallback.href = url;
  let frame, transition, active = false, timer, lastPage;

  function warm() {
    if (frame || !home.isConnected) return;
    frame = document.createElement("iframe");
    frame.className = "particle-stage";
    frame.title = "心愿圣诞树";
    frame.allow = "camera 'self'; fullscreen 'self'";
    frame.referrerPolicy = "no-referrer";
    frame.src = url;
    const source = frame;
    frame.postal = {
      id, onBack, onBook,
      refresh: () => mailbox.refresh(true),
      current() {
        lastPage = mailbox.current();
        return lastPage;
      },
      ready(setActive) {
        if (source !== frame) return;
        transition = visible => {
          setActive(visible);
          if (visible) source.contentWindow.dispatchEvent(new Event("postal-active"));
        };
        setActive(active);
        if (active && id) progress("read",3);
        clearTimeout(timer);
        layer.classList.add("is-ready");
        fallback.hidden = true;
        if (active) frame.focus({ preventScroll: true });
      }
    };
    if (!layer.isConnected) document.body.append(layer);
    layer.append(frame);
  }

  function reset() {
    transition?.(false);
    transition = null;
    frame?.remove();
    frame = null;
    lastPage = null;
    layer.classList.remove("is-ready");
  }

  function show(open) {
    if (active === open) return;
    active = open;
    if (open && id) progress("read",2);
    clearTimeout(timer);
    if (open) {
      // Refresh only if the inbox actually changed since the last visit.
      if (lastPage && (lastPage.messages[0]?.id !== mailbox.current().messages[0]?.id ||
          lastPage.messages.length !== mailbox.current().messages.length)) reset();
      warm();
      if (!transition) timer = setTimeout(() => { fallback.hidden = false; }, 8000);
    }
    layer.inert = !open;
    layer.classList.toggle("is-active", open);
    document.body.classList.toggle("viewing-particles", open);
    home.inert = open;
    if (bar) bar.inert = open;
    if (sky) {
      sky.toggleAttribute("paused", open);
      sky.dispatchEvent(new Event("postal-motion"));
    }
    if (!open) frame?.contentDocument?.querySelectorAll("audio").forEach(audio => audio.pause());
    transition?.(open);
    if (open && id && transition) progress("read",3);
    if (open) (transition ? frame : back).focus({ preventScroll: true });
    if (!open && document.fullscreenElement === frame) document.exitFullscreen().catch(() => {});
  }
  function destroy() {
    show(false);
    reset();
    layer.remove();
  }
  return { warm, show, destroy };
}

// Visitors can try the same scene before planting a tree without losing a draft.
export function bindDemo(button) {
  const scene = particleView({ onBack: () => history.back() });
  function restore() {
    if (!button.isConnected) return cleanup();
    scene.show(!!history.state?.postalDemo);
  }
  function cleanup() {
    scene.destroy();
    window.removeEventListener("popstate", restore);
    window.removeEventListener("hashchange", cleanup);
  }
  button.onclick = () => {
    history.pushState({ postalDemo: true }, "");
    restore();
  };
  window.addEventListener("popstate", restore);
  window.addEventListener("hashchange", cleanup, { once: true });
  restore();
}
