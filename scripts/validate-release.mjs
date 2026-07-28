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
  const corePackage = JSON.parse(
    readFileSync(resolve(coreRoot, "package.json"), "utf8"),
  );
  const tarball = resolve(
    packageRoot,
    `cadenza.io-core-${corePackage.version}.tgz`,
  );
  const packageJsonPath = resolve(consumerRoot, "package.json");
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  packageJson.dependencies["@cadenza.io/core"] = `file:${tarball}`;
  writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);

  const expectedArtifact = digest(
    resolve(repositoryRoot, "artifacts/distributed-order-pricing-v1.json"),
  );
  run("npm", ["install", "--ignore-scripts"], consumerRoot);
  const coreModuleDigest = digest(
    resolve(
      consumerRoot,
      "node_modules/@cadenza.io/core/dist/index.mjs",
    ),
  );
  const corePackageDigest = digest(tarball);
  if (coreModuleDigest === corePackageDigest) {
    throw new Error("core runtime module and package provenance digests collided");
  }
  run("npm", ["run", "typecheck"], consumerRoot);
  run("npm", ["test"], consumerRoot);
  run("npm", ["run", "build"], consumerRoot);
  run("npm", ["run", "build:distributed-artifact"], consumerRoot);
  const generatedArtifactPath = resolve(
    consumerRoot,
    "artifacts/distributed-order-pricing-v1.json",
  );
  const actualArtifact = digest(generatedArtifactPath);
  if (actualArtifact !== expectedArtifact) {
    throw new Error("distributed reference artifact is not reproducible");
  }
  const generatedArtifact = JSON.parse(
    readFileSync(generatedArtifactPath, "utf8"),
  );
  if (generatedArtifact.core_artifact_digest !== `sha256:${coreModuleDigest}`) {
    throw new Error("distributed reference artifact is not bound to the runtime core module");
  }
  if (generatedArtifact.core_artifact_digest === `sha256:${corePackageDigest}`) {
    throw new Error("distributed reference artifact is incorrectly bound to the npm package");
  }
  process.stdout.write(
    `Reference release validation passed with core package ${basename(tarball)} and runtime module sha256:${coreModuleDigest}.\n`,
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
