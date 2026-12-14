// Only one transferred camera frame is in flight. No camera frame leaves the device.
let detector;
async function start() {
  try {
    importScripts("vision.js", "unzip.js", "engine-v2.js");
    let previous = -1;
    detector = await openWishDetector(self.location.href, value => {
      if (value !== previous) postMessage({ progress:value });
      previous = value;
    });
    postMessage({ready:true});
  } catch (error) { postMessage({error:"startup"}); }
}
onmessage = ({data}) => {
  try {
    const results = detector.detectForVideo(data.image, data.time);
    postMessage({hand:results.landmarks[0] || null});
  } catch (error) { postMessage({error:"frame"}); }
  finally { data.image.close(); }
};
start();
