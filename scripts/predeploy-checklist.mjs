import { execSync } from "node:child_process";

const requiredEnv = [
  "DATABASE_URL",
  "DIRECT_URL",
  "JWT_SECRET",
  "OTP_SECRET",
  "INVITE_TOKEN_SECRET",
  "INTERNAL_API_TOKEN",
  "PAYSTACK_WEBHOOK_SECRET",
  "HUBTEL_WEBHOOK_SECRET",
];

function run(command) {
  console.log(`\n> ${command}`);
  execSync(command, { stdio: "inherit" });
}

function checkRequiredEnv() {
  const missing = requiredEnv.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
  console.log("All required environment variables are set.");
}

function main() {
  checkRequiredEnv();
  run("npm run -w @sususync/db prisma:validate");
  run("npm run -w @sususync/db prisma:generate");
  run("npm run -w @sususync/db prisma:migrate:status");
  run("npm run typecheck");
  run("npm run -w @sususync/api test");
  console.log("\nPredeploy checklist completed successfully.");
}

main();
