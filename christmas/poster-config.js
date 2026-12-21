export const treeStyles = {
  classic: {
    image: new URL("./assets/tree-stardust-small.webp", import.meta.url).href,
    full: new URL("./assets/tree-stardust.webp", import.meta.url).href,
    original: new URL("./assets/tree-stardust.png", import.meta.url).href
  }
};

// Read-only mapping for previously created trees.
export const legacyAvatars = [
  { id: "pine", label: "松", background: "#365a54", ink: "#f3dfb5" },
  { id: "snow", label: "雪", background: "#455a7a", ink: "#f2f0f5" },
  { id: "star", label: "星", background: "#745445", ink: "#f6dca7" },
  { id: "moon", label: "月", background: "#63526f", ink: "#f2e3ed" }
];

export const posterSize = { width: 750, height: 1000, scale: 2 };

export const posterText = {
  firstLine: "来给我的圣诞树",
  secondLine: ["挂个", "祝福", "吧！"],
  tagline: "3D 互动圣诞树·隔空拆信",
  scan: "长按识别",
  invitation: nickname => `给${nickname}挂个祝福`,
  prompt: "写几句话，或寄来一张照片",
  brand: "枝间 · BRANCHES"
};

export const plantingText = {
  ...posterText,
  destination: "/?plant=1#branch/christmas-post-office",
  firstLine: "快来种下",
  secondLine: ["自己的", "圣诞树", "吧"],
  scan: "长按识别二维码",
  invitation: () => "用邮箱注册或登录后种树",
  prompt: "收下朋友的文字、照片和语音"
};
