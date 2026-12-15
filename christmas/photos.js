import { api } from "./client.js?v=11";

// Re-encode locally to keep the original file, name and EXIF off the server.
async function compress(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error("请选择 20 MB 以内的照片。");
  if (file.type === "image/svg+xml") throw new Error("请选择手机照片、JPG 或 PNG 图片。");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const { naturalWidth: w, naturalHeight: h } = image;
    if (!w || !h) throw new Error();
    const canvas = document.createElement("canvas");
    for (const edge of [1600, 1080, 720, 480]) {
      const scale = Math.min(1, edge / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [.86, .68]) {
        const photo = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
        if (photo?.type === "image/jpeg" && photo.size <= 300000) return photo;
      }
    }
    throw new Error();
  } catch {
    throw new Error("照片处理失败，请换一张 JPG 或 PNG 图片。");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function photoPicker(form, update) {
  const input = form.querySelector("#photo-file");
  const choose = form.querySelector("#choose-photo");
  const remove = form.querySelector("#clear-photo");
  const preview = form.querySelector("#photo-preview");
  const status = form.querySelector(".form-status");
  const submit = form.querySelector("[type=submit]");
  let photo;
  function replace(next) {
    if (photo) URL.revokeObjectURL(preview.src);
    photo = next;
    if (photo) preview.src = URL.createObjectURL(photo);
    else preview.removeAttribute("src");
    preview.hidden = remove.hidden = !photo;
    choose.textContent = photo ? "换一张" : "＋ 添加照片";
    status.textContent = "";
    update();
  }
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    choose.disabled = remove.disabled = submit.disabled = true;
    status.textContent = "正在压缩照片…";
    try { replace(await compress(file)); }
    catch (error) { status.textContent = error.message; }
    finally { choose.disabled = remove.disabled = submit.disabled = false; }
  });
  choose.addEventListener("click", () => input.click());
  remove.addEventListener("click", () => replace());
  form.addEventListener("reset", () => replace());
  return () => photo;
}

export function privatePhotoViewer(treeId, key) {
  const dialog = document.querySelector("#private-photo");
  const picture = dialog.querySelector("img");
  const status = dialog.querySelector("[role=status]");
  const close = dialog.querySelector("#close-photo");
  let active;
  function reset() {
    active = null;
    if (picture.src) URL.revokeObjectURL(picture.src);
    picture.removeAttribute("src");
    picture.hidden = true;
  }
  function dismiss() {
    reset();
    if (dialog.open && dialog.close) dialog.close();
    else dialog.removeAttribute("open");
  }
  close.addEventListener("click", dismiss);
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    dismiss();
  });
  window.addEventListener("popstate", dismiss);
  return (item, message) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "plain view-photo";
    button.textContent = "查看照片";
    item.append(button);
    button.addEventListener("click", async () => {
      const entry = active = { id: message.id };
      status.textContent = "正在打开照片…";
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute("open", "");
      try {
        const blob = await api("trees/" + treeId + "/photo?message=" + entry.id, { key, photo: true });
        if (active !== entry) return;
        picture.src = URL.createObjectURL(blob);
        picture.hidden = false;
        status.textContent = "";
      } catch (error) {
        if (active === entry) status.textContent = error.message;
      }
    });
  };
}
