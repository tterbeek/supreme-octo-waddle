import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("../../", import.meta.url));
const baseline = new URL("../verification/baseline.json", import.meta.url);
const { stdout } = await promisify(execFile)(
  "git",
  ["ls-files", "-z", "--deduplicate", "--cached", "--others", "--exclude-standard", "--", ".", ":(exclude)mobile"],
  { cwd: root },
);
const files = stdout.split("\0").filter(Boolean);
const current = {};
for (const key of files) {
  const file = path.join(root, key);
  const info = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!info) continue;
  const contents = info.isSymbolicLink()
    ? "symlink:" + fs.readlinkSync(file)
    : fs.readFileSync(file);
  current[key] = crypto.createHash("sha256").update(contents).digest("hex");
}

if (process.argv.includes("--record")) {
  fs.writeFileSync(baseline, JSON.stringify(current, null, 2) + "\n");
} else {
  if (!fs.existsSync(baseline)) {
    throw new Error("Record a local baseline with node mobile/scripts/check-boundary.mjs --record before making changes.");
  }
  const previous = JSON.parse(fs.readFileSync(baseline, "utf8"));
  const result = {
    changed: Object.keys(previous).filter((key) => current[key] !== previous[key]),
    added: Object.keys(current).filter((key) => !(key in previous)),
  };
  result.pass = !result.changed.length && !result.added.length;
  fs.writeFileSync(
    new URL("../verification/boundary-results.json", import.meta.url),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(result);
  if (!result.pass) process.exitCode = 1;
}
