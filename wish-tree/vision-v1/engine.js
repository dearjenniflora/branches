// Used in both a classic worker and the compatibility path on the page.
self.openWishDetector = async (root, progress, signal) => {
  const url = name => new URL(name, root).href;
  const simd = await self.WishVision.FilesetResolver.isSimdSupported();
  const build = simd ? "simd" : "basic";
  const loaded = [0, 0];
  const totals = [0, 0];
  async function binary(name, index) {
    const response = await fetch(url(name + ".bin"), { signal, cache: "force-cache" });
    if (!response.ok) throw Error("download");
    totals[index] = Number(response.headers.get("content-length"));
    const meter = new TransformStream({
      transform(chunk, controller) {
        loaded[index] += chunk.byteLength;
        if (totals.every(Boolean)) progress(Math.min(100, Math.floor(100 * (loaded[0]+loaded[1])/(totals[0]+totals[1]))));
        controller.enqueue(chunk);
      }
    });
    const bytes = response.body.pipeThrough(meter).pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(bytes).arrayBuffer());
  }
  const [wasmBinary, modelAssetBuffer] = await Promise.all([binary(build,0), binary("hand",1)]);
  if (signal?.aborted) throw Error("cancelled");
  progress(100);
  // Supply WASM bytes directly to the Emscripten loader instead of decoding base64 on the page.
  self.Module = { wasmBinary };
  try {
    return await self.WishVision.HandLandmarker.createFromOptions({
      wasmLoaderPath:url(build + ".js"), wasmBinaryPath:url(build + ".wasm")
    }, {
      baseOptions:{modelAssetBuffer}, runningMode:"VIDEO", numHands:1,
      minHandDetectionConfidence:.56, minTrackingConfidence:.5
    });
  } finally { self.Module = undefined; }
};
