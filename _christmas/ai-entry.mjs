// Preserve the site's default HTTP handler. Only bound Workers can call this named entrypoint.
import { WorkerEntrypoint } from "cloudflare:workers";
import { generate } from "./deepseek.mjs";
export { default } from "../worker.js";

export class ChristmasWriter extends WorkerEntrypoint {
  compose(material) {
    return generate(this.env.API_KEY, material);
  }
}
