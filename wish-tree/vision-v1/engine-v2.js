// Shared by the worker and browsers that require running on the page.
// parts/ holds consecutive 384 KiB slices of each immutable v1 .bin (gzip) file.
self.openWishDetector = async (root, progress, signal) => {
  const url = name => new URL(name, root).href;
  const simd = await self.WishVision.FilesetResolver.isSimdSupported();
  const build = simd ? "simd" : "basic";
  const size = 384 * 1024;
  const wasm = new Uint8Array(simd ? 2899604 : 2896260);
  const hand = new Uint8Array(5813795);
  const pieces = [];
  for (const [name, bytes] of [[build, wasm], ["hand", hand]]) {
    for (let i = 0; i * size < bytes.length; i++) {
      pieces.push({src:url("parts/" + name + "-" + i + ".bin"),
        dest:bytes.subarray(i*size,(i+1)*size), seen:0});
    }
  }
  let previous = -1;
  function report(piece, n) {
    piece.seen = Math.max(piece.seen, n);
    const value = Math.floor(100 * pieces.reduce((sum, p) => sum+p.seen, 0) / (wasm.length+hand.length));
    if (value !== previous) progress(value);
    previous = value;
  }
  async function download(piece, retry) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort);
    let timer;
    function watch() {
      clearTimeout(timer);
      timer = setTimeout(abort, 18000);
    }
    try {
      watch();
      const response = await fetch(piece.src, {
        signal:controller.signal, cache:retry ? "reload" : "force-cache"
      });
      if (!response.ok) throw Error("download");
      let offset = 0;
      const append = bytes => {
        piece.dest.set(bytes, offset);
        offset += bytes.length;
        report(piece, offset);
      };
      if (response.body?.getReader) {
        const reader = response.body.getReader();
        while (true) {
          const {value, done} = await reader.read();
          if (done) break;
          append(value);
          watch();
        }
      } else append(new Uint8Array(await response.arrayBuffer()));
      if (offset !== piece.dest.length) throw Error("incomplete");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  let next = 0;
  async function load() {
    while (next < pieces.length) {
      const piece = pieces[next++];
      for (let attempt=0; ; attempt++) {
        if (signal?.aborted) throw Error("cancelled");
        try { await download(piece, attempt); break; }
        catch (error) {
          if (attempt >= 2 || signal?.aborted) throw error;
          await new Promise(resolve => setTimeout(resolve, 450*(attempt+1)));
        }
      }
    }
  }
  await Promise.all([load(),load(),load(),load()]);
  if (signal?.aborted) throw Error("cancelled");
  const modelAssetBuffer = self.gunzipWish(hand);
  self.Module = { wasmBinary:self.gunzipWish(wasm) };
  try {
    return await self.WishVision.HandLandmarker.createFromOptions({
      wasmLoaderPath:url(build + ".js"), wasmBinaryPath:url(build + ".wasm")
    }, {
      baseOptions:{modelAssetBuffer}, runningMode:"VIDEO", numHands:1,
      minHandDetectionConfidence:.50, minTrackingConfidence:.5
    });
  } finally { self.Module = undefined; }
};
