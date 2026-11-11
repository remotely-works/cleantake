import { serial } from "../lib/runtime.mjs";
import { produceVideo } from "../lib/video.mjs";

try {
  if (process.argv.length !== 4) throw new Error("Usage: npm run render-pr -- owner/repository pr-number");
  const receipt = await serial(() => produceVideo(process.argv[2], Number(process.argv[3]), undefined, message => console.log(message)));
  console.log(JSON.stringify({ editor: receipt.editorUrl, video: receipt.video, thumbnail: receipt.thumbnail, duration: receipt.duration, headSha: receipt.headSha }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
