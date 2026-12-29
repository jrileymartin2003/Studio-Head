#!/usr/bin/env node
// Usage: node render.mjs path/to/reel.json [--template dir]
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flag = args.indexOf("--template");
const template = resolve(flag >= 0 ? args.splice(flag, 2)[1] : join(dirname(fileURLToPath(import.meta.url)), "../template"));
if (!args[0]) throw new Error("Usage: render.mjs path/to/reel.json [--template dir]");
const specPath = resolve(args[0]);
const folder = dirname(specPath);
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const TYPES = ["title", "list", "stat", "flow", "compare"];
if (!Array.isArray(spec.scenes) || !spec.scenes.length) throw new Error("reel.json needs a non-empty scenes array");

const work = mkdtempSync(join(tmpdir(), "reel-"));
cpSync(template, work, { recursive: true, filter: (p) => basename(p) !== "node_modules" });
mkdirSync(join(work, "public"), { recursive: true });

spec.scenes = spec.scenes.map((scene, i) => {
  if (flag < 0 && !TYPES.includes(scene.type)) throw new Error(`Scene ${i + 1}: unknown type "${scene.type}"`);
  if (!scene.say) throw new Error(`Scene ${i + 1}: missing "say"`);
  // Without audio, assume about 2.6 spoken words a second.
  let seconds = Math.max(2, scene.say.trim().split(/\s+/).length / 2.6);
  let audio;
  if (scene.audio) {
    const source = resolve(folder, scene.audio);
    if (!existsSync(source)) throw new Error(`Scene ${i + 1}: no audio file at ${source}`);
    audio = `${i}-${basename(source)}`;
    cpSync(source, join(work, "public", audio));
    seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", source]).toString());
  }
  return { ...scene, audio, seconds };
});

const props = join(work, "props.json");
writeFileSync(props, JSON.stringify(spec));
const out = join(folder, "reel.mp4");
const run = (cmd, a) => execFileSync(cmd, a, { cwd: work, stdio: "inherit" });
run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"]);
const browser = "/opt/pw-browsers/chromium_headless_shell";
const extra = existsSync(browser)
  ? [`--browser-executable=${execFileSync("find", ["-L", "/opt/pw-browsers", "-type", "f", "(", "-name", "headless_shell", "-o", "-name", "chrome-headless-shell", ")"]).toString().split("\n")[0]}`]
  : [];
run("npx", ["remotion", "render", "src/index.ts", "Reel", out, `--props=${props}`, ...extra]);
rmSync(work, { recursive: true, force: true });
console.log(`Wrote ${out} (${spec.scenes.reduce((s, x) => s + x.seconds, 0).toFixed(1)}s)`);
