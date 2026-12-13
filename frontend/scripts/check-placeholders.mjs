// Build & dev guard: prevents unconfirmed "[CONFIRM" placeholders from shipping.
// Production builds (`npm run build`) fail on any unpermitted match; `dev` logs warnings.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WARN_ONLY = process.argv.includes("--warn");

const NEEDLE = "[CONFIRM";

// Documented source-comment exception for DPDP compliance review (renders nothing publicly).
const ALLOWED_COMMENT_PATTERNS = [
  {
    file: "src/components/AboutSection.tsx",
    pattern: /\{\/\*\s*\[CONFIRM WITH A QUALIFIED PERSON:[^\n*]+\*\/\}/g,
  },
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(tsx?|css|html|mjs)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [
  ...walk(path.join(ROOT, "src")),
  path.join(ROOT, "index.html"),
  ...(!WARN_ONLY ? walk(path.join(ROOT, "dist")) : []),
];

const violations = [];
for (const file of files) {
  if (!fs.existsSync(file)) continue;
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  let content = fs.readFileSync(file, "utf8");
  for (const rule of ALLOWED_COMMENT_PATTERNS) {
    if (rel === rule.file) content = content.replace(rule.pattern, "");
  }
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (line.includes(NEEDLE)) {
      violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
    }
  });
}

if (violations.length > 0) {
  const header = `Placeholder guard found ${violations.length} unconfirmed "${NEEDLE}" marker(s):`;
  if (WARN_ONLY) {
    console.warn(`[warn] ${header}\n${violations.join("\n")}`);
  } else {
    console.error(`[error] ${header}\n${violations.join("\n")}`);
    process.exit(1);
  }
}
