export const referenceAuthority = {
  environmentKey: "environment.reference.orders",
  tags: {
    domain: "orders",
    dataClassification: "customer-confidential",
    criticality: "business-critical",
  },
  policies: [
    {
      action: "reserve-inventory",
      subjectTag: "domain:orders",
      resourceTag: "inventory:write",
      decision: "allow",
    },
    {
      action: "read-payment-token",
      subjectTag: "domain:orders",
      resourceTag: "payment-token:raw",
      decision: "deny",
    },
  ],
  sourceSlices: [
    {
      sliceKey: "slice.business.order-pricing.v1",
      lane: "business",
      trustProfile: "pure",
      requiredCapabilities: [],
    },
    {
      sliceKey: "slice.business.order-submission.v1",
      lane: "business",
      trustProfile: "pure",
      requiredCapabilities: ["payment-decision", "risk-decision"],
    },
    {
      sliceKey: "slice.business.order-state.v1",
      lane: "business",
      trustProfile: "pure",
      requiredCapabilities: ["actor-state"],
    },
    {
      sliceKey: "slice.business.fulfillment.v1",
      lane: "business",
      trustProfile: "pure",
      requiredCapabilities: ["shipping-label"],
    },
  ],
} as const;
