#!/usr/bin/env node
/**
 * Pre-push safety check: block secrets and private docs from being committed.
 */
import { execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const errors = [];

const SECRET_PATTERNS = [
  { name: "Paystack live secret", re: /sk_live_[a-zA-Z0-9]{20,}/ },
  { name: "Paystack test secret (real-looking)", re: /sk_test_[a-zA-Z0-9]{24,}/ },
  { name: "Generic API key assignment", re: /(?:api[_-]?key|secret[_-]?key)\s*=\s*['"][^'"]{8,}['"]/i },
  { name: "Private key block", re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
  { name: "Twilio auth token", re: /TWILIO_AUTH_TOKEN\s*=\s*['"][^'"]+['"]/ },
  { name: "FCM server key", re: /FCM_SERVER_KEY\s*=\s*['"]AAAA[A-Za-z0-9_-]{20,}['"]/ },
];

const FORBIDDEN_PATHS = [
  ".env",
  ".env.local",
  ".env.production",
  "google-services.json",
  "GoogleService-Info.plist",
  "credentials.json",
];

const PRIVATE_DOC_PATHS = [
  "docs/private/platform-overview-for-analysts.md",
  "docs/private/production-setup-guide.md",
  "docs/private/release-checklist.md",
  "docs/private/security-and-compliance.md",
  "docs/private/operations-and-runbooks.md",
  "docs/private/runbooks/psp-outage.md",
];

function gitTrackedFiles() {
  try {
    const out = execSync("git ls-files", { encoding: "utf8", cwd: ROOT });
    return out.split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

function checkForbiddenPaths(files) {
  for (const file of files) {
    const base = file.split("/").pop() ?? file;
    if (FORBIDDEN_PATHS.includes(base) || FORBIDDEN_PATHS.includes(file)) {
      errors.push(`Forbidden path tracked or present: ${file}`);
    }
    if (file.startsWith("docs/private/") && !file.endsWith("README.md") && !file.endsWith("MANIFEST.example.md")) {
      errors.push(`Private doc must not be tracked: ${file}`);
    }
  }
}

function scanFileContent(file) {
  if (!existsSync(join(ROOT, file))) return;
  if (file === ".env.example") return;
  if (file.endsWith(".png") || file.endsWith(".jpg") || file.endsWith(".woff2")) return;
  if (file.includes("node_modules")) return;
  if (file.endsWith("check-repo-safe.mjs")) return;

  let content;
  try {
    content = readFileSync(join(ROOT, file), "utf8");
  } catch {
    return;
  }

  for (const { name, re } of SECRET_PATTERNS) {
    if (re.test(content)) {
      errors.push(`${name} pattern matched in ${file}`);
    }
  }
}

function checkPrivateDocsOnDisk() {
  const missing = PRIVATE_DOC_PATHS.filter((p) => !existsSync(join(ROOT, p)));
  if (missing.length > 0) {
    console.warn(
      "Note: some private docs are missing locally (OK for public clone):\n  " +
        missing.join("\n  "),
    );
  }
}

function main() {
  const files = gitTrackedFiles();
  checkForbiddenPaths(files);

  for (const file of files) {
    scanFileContent(file);
  }

  checkPrivateDocsOnDisk();

  if (errors.length > 0) {
    console.error("\nRepo safety check FAILED:\n");
    for (const e of errors) console.error(`  - ${e}`);
    console.error("\nRemove secrets/private files from git before pushing.\n");
    process.exit(1);
  }

  console.log("Repo safety check passed.");
}

main();
