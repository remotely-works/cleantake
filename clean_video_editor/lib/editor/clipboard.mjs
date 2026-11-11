import { spawn } from "node:child_process";

const script = `ObjC.import("AppKit");
ObjC.import("Foundation");
function run(argv) {
  const file = $.NSURL.fileURLWithPath(argv[0]);
  const clipboard = $.NSPasteboard.generalPasteboard;
  clipboard.clearContents;
  if (!clipboard.writeObjects($.NSArray.arrayWithObject(file))) throw new Error("The clipboard rejected the video file.");
  const copied = clipboard.stringForType("public.file-url");
  if (!copied || ObjC.unwrap(copied) !== ObjC.unwrap(file.absoluteString)) throw new Error("The clipboard does not contain the video file URL.");
}`;

/** Put a video file on the macOS clipboard so it can be pasted into another app as a file. */
export function copyVideo(file) {
  if (process.platform !== "darwin") return Promise.reject(new Error("Copying a video to the clipboard needs macOS."));
  return new Promise((resolve, reject) => {
    const child = spawn("osascript", ["-l", "JavaScript", "-e", script, file], { stdio: ["ignore", "ignore", "pipe"] });
    let error = "";
    child.stderr.on("data", (chunk) => { error += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code ? reject(new Error(`Clipboard copy failed: ${error.trim()}`)) : resolve());
  });
}
