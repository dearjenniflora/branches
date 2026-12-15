// Run from the repository root with Node and sharp installed.
// At a 3:5 aspect ratio or narrower the viewport sees at most 56.61%
// of the 106cqh art plane. Keep a small margin on both sides of its 58% anchor.
const sharp = require("sharp");
const fs = require("node:fs/promises");

async function build() {
  const rules = [];
  for (const name of ["spring", "summer", "autumn", "winter"]) {
    const stem = "assets/tree/" + name;
    const source = sharp(stem + ".jpg");
    const { width, height } = await source.metadata();
    const cropped = Math.round(width * .6);
    const left = Math.round((width - cropped) * .58);
    const options = { quality: 91, effort: 5, smartSubsample: true };
    await source.clone().extract({ left, top: 0, width: cropped, height })
      .webp(options).toFile(stem + "-phone.webp");
    await source.clone().webp(options).toFile(stem + ".webp");
    if (name !== "summer") {
      await source.clone().resize(960).webp({quality: 89, effort: 5}).toFile(stem + "-card.webp");
    }
    const tiny = await source.clone().resize(48).webp({quality: 55}).toBuffer();
    rules.push(`.grove[data-season=${name}] {--sketch:url("data:image/webp;base64,${tiny.toString("base64")}")}`);
  }
  const css = await fs.readFile("tree.css","utf8");
  await fs.writeFile("tree.css", css.split("/* Seasonal previews */")[0].trimEnd() + "\n\n/* Seasonal previews */\n" + rules.join("\n") + "\n");
}
build().catch(error => { console.error(error); process.exitCode = 1; });
