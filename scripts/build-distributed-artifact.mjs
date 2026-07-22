import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(
  process.argv[2] ??
    resolve(repository, "artifacts/distributed-order-pricing-v1.json"),
);
const dependencyLockDigest =
  process.argv[3] ??
  "sha256:1b07ea4b66608848bb9da39adac853c3b6b51ff6ea8b75e6427c12772a25b94a";
const coreArtifactDigest =
  process.argv[4] ??
  sha256(
    await readFile(
      resolve(repository, "node_modules/@cadenza.io/core/dist/index.mjs"),
    ),
  );

for (const [label, digest] of [
  ["dependency lock", dependencyLockDigest],
  ["core artifact", coreArtifactDigest],
]) {
  if (!/^sha256:[0-9a-f]{64}$/.test(digest)) {
    throw new Error(`${label} digest is invalid`);
  }
}

const validateSource = `(context) => {
  if (!context || typeof context !== "object" || typeof context.orderId !== "string" || context.orderId.length === 0 || context.currency !== "EUR" || !Array.isArray(context.lines) || context.lines.length === 0 || context.lines.some((line) => !line || typeof line.sku !== "string" || !Number.isSafeInteger(line.quantity) || line.quantity <= 0 || !Number.isSafeInteger(line.unitPriceCents) || line.unitPriceCents < 0)) throw new Error("price-order input is invalid");
  return { ...context, validated: true };
}`;
const priceSource = `(context, _emit, _inquire, tools) => {
  const pricing = tools.helpers.calculateTotal(context);
  const policy = tools.globals.policy;
  return { ...context, pricing: { ...pricing, meetsMinimum: pricing.totalCents >= policy.minimumOrderCents } };
}`;
const concludeSource = `(context) => ({
  order: {
    orderId: context.orderId,
    currency: context.currency,
    totalCents: context.pricing.totalCents,
    pricingStatus: context.pricing.meetsMinimum ? "eligible" : "below-minimum"
  }
})`;
const calculateTotalSource = `(context) => ({
  totalCents: context.lines.reduce((total, line) => total + line.quantity * line.unitPriceCents, 0)
})`;

const emptyWiring = () => ({
  emitted_signals: [],
  global_keys_by_alias: {},
  handled_intents: [],
  helper_keys_by_alias: {},
  next_task_relationships: [],
  observed_signals: [],
});

function callable(slot, source) {
  return {
    handler_slot: slot,
    language_id: "typescript",
    source,
    source_digest: sha256(source),
    source_format: "expression",
  };
}

function task(key, name, description, source, wiring) {
  return {
    description,
    handler: callable(`${key}.handler`, source),
    key,
    kind: "task",
    name,
    option_callables: {},
    options: {},
    version_key: `version.${key}.0001`,
    wiring,
  };
}

const validateWiring = emptyWiring();
validateWiring.handled_intents = ["price-order"];
validateWiring.next_task_relationships = [
  {
    contributes_to_result: true,
    target_task_key: "task.orders.distributed-price",
  },
];

const priceWiring = emptyWiring();
priceWiring.global_keys_by_alias = {
  policy: "global.orders.commercial-policy",
};
priceWiring.helper_keys_by_alias = {
  calculateTotal: "helper.orders.calculate-total",
};
priceWiring.next_task_relationships = [
  {
    contributes_to_result: true,
    target_task_key: "task.orders.distributed-conclude-price",
  },
];

const artifact = {
  actors: [],
  core_artifact_digest: coreArtifactDigest,
  dependency_lock_digest: dependencyLockDigest,
  globals: [
    {
      description: "Immutable order acceptance policy.",
      is_meta: false,
      key: "global.orders.commercial-policy",
      name: "Commercial policy",
      value: { currency: "EUR", minimumOrderCents: 100 },
      version_key: "version.global.orders.commercial-policy.0001",
    },
  ],
  helpers: [
    {
      description: "Calculates a deterministic integer-money total.",
      global_keys_by_alias: {},
      handler: callable(
        "helper.orders.calculate-total.handler",
        calculateTotalSource,
      ),
      helper_keys_by_alias: {},
      is_meta: false,
      key: "helper.orders.calculate-total",
      name: "Calculate order total",
      version_key: "version.helper.orders.calculate-total.0001",
    },
  ],
  intents: [
    {
      description: "Validate and price one order without external effects.",
      input_schema: { type: "object" },
      name: "price-order",
      output_schema: { type: "object" },
    },
  ],
  slice_key: "slice.business.order-pricing.v1",
  slice_version_key: "version.slice.business.order-pricing.0001",
  tasks: [
    task(
      "task.orders.distributed-conclude-price",
      "Conclude distributed order price",
      "Returns the bounded pricing decision without infrastructure fields.",
      concludeSource,
      emptyWiring(),
    ),
    task(
      "task.orders.distributed-price",
      "Price distributed order",
      "Applies the same commercial policy used by the local reference flow.",
      priceSource,
      priceWiring,
    ),
    task(
      "task.orders.distributed-validate",
      "Validate distributed order",
      "Rejects malformed order pricing requests before calculation.",
      validateSource,
      validateWiring,
    ),
  ],
};

const bytes = canonicalStringify(artifact);
await mkdir(dirname(output), { recursive: true });
await writeFile(output, bytes, "utf8");
process.stdout.write(
  `${output}\nartifact_digest=sha256:${createHash("sha256").update(bytes.trimEnd()).digest("hex")}\n`,
);

function canonicalStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}
