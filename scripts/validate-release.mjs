#!/usr/bin/env node

import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));
const coreRoot = resolve(repositoryRoot, process.argv[2] ?? "../cadenza");
const temporaryRoot = mkdtempSync(resolve(tmpdir(), "cadenza-reference-release-"));
const consumerRoot = resolve(temporaryRoot, "consumer");
const packageRoot = resolve(temporaryRoot, "packages");

try {
  mkdirSync(packageRoot);
  cpSync(repositoryRoot, consumerRoot, {
    recursive: true,
    filter: (source) => ![".git", "node_modules", "dist"].includes(basename(source)),
  });

  run("npm", ["pack", "--pack-destination", packageRoot], coreRoot);
  const tarball = resolve(packageRoot, "cadenza.io-core-4.0.0-rc.1.tgz");
  const packageJsonPath = resolve(consumerRoot, "package.json");
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  packageJson.dependencies["@cadenza.io/core"] = `file:${tarball}`;
  writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);

  const expectedArtifact = digest(
    resolve(repositoryRoot, "artifacts/distributed-order-pricing-v1.json"),
  );
  run("npm", ["install", "--ignore-scripts"], consumerRoot);
  run("npm", ["run", "typecheck"], consumerRoot);
  run("npm", ["test"], consumerRoot);
  run("npm", ["run", "build"], consumerRoot);
  run("npm", ["run", "build:distributed-artifact"], consumerRoot);
  const actualArtifact = digest(
    resolve(consumerRoot, "artifacts/distributed-order-pricing-v1.json"),
  );
  if (actualArtifact !== expectedArtifact) {
    throw new Error("distributed reference artifact is not reproducible");
  }
  process.stdout.write(
    `Reference release validation passed with core package ${basename(tarball)}.\n`,
  );
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with status ${result.status}`);
  }
}

function digest(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}
