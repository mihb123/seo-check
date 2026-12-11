import { spawn } from "node:child_process";
import { startServer } from "../server/index.mjs";

let running = null;

export function openBrowser(url) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
  } catch {
    return false;
  }
  return true;
}

export async function openWeb(path = "/", { port = Number(process.env.SEO_CHECK_PORT ?? 4321), open = true } = {}) {
  if (!running) running = await startServer({ port });
  const url = `${running.url}${path}`;
  if (open) openBrowser(url);
  return url;
}
