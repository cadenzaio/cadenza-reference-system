import { createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const artifactPath = resolve(
  repository,
  "artifacts/distributed-order-pricing-v1.json",
);
const installedCoreModulePath = resolve(
  repository,
  "node_modules/@cadenza.io/core/dist/index.mjs",
);

describe("distributed reference artifact", () => {
  it("regenerates byte-identically with bound component digests", () => {
    const expected = readFileSync(artifactPath);
    const artifact = JSON.parse(expected.toString("utf8")) as {
      core_artifact_digest: string;
      dependency_lock_digest: string;
      slice_key: string;
      tasks: Array<{
        key: string;
        handler: { source: string; source_digest: string };
      }>;
    };
    const temporary = mkdtempSync(resolve(tmpdir(), "cadenza-reference-artifact-"));
    const generated = resolve(temporary, "artifact.json");

    try {
      execFileSync(
        process.execPath,
        [
          resolve(repository, "scripts/build-distributed-artifact.mjs"),
          generated,
          artifact.dependency_lock_digest,
          artifact.core_artifact_digest,
        ],
        { stdio: "pipe" },
      );
      expect(readFileSync(generated)).toEqual(expected);
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }

    expect(artifact.slice_key).toBe("slice.business.order-pricing.v1");
    expect(artifact.core_artifact_digest).toBe(
      `sha256:${createHash("sha256")
        .update(readFileSync(installedCoreModulePath))
        .digest("hex")}`,
    );
    expect(artifact.tasks.map((task) => task.key)).toContain(
      "task.orders.distributed-validate",
    );
    for (const task of artifact.tasks) {
      expect(task.handler.source_digest).toBe(
        `sha256:${createHash("sha256").update(task.handler.source).digest("hex")}`,
      );
    }
  });
});
