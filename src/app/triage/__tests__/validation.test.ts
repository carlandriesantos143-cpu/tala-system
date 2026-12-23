import { describe, it, expect } from "vitest";
import { validateTriageConfig } from "../validation";
import type {
  TriageFlowData,
  Urgency,
  BranchOutcome,
  BranchTarget,
  ResultConfig,
} from "../types";

const rc = (u: Urgency): ResultConfig => ({
  urgency: u,
  title: `${u} Guidance`,
  description: `Summary for ${u}`,
  defaultAction: `Follow ${u} care steps and consult a clinician as advised.`,
  escalationNote: "Seek emergency care if symptoms worsen.",
  color: "",
});

const br = (
  u: Urgency,
  ageEscalations?: BranchOutcome["ageEscalations"],
  target?: BranchTarget,
): BranchOutcome => ({
  label: "",
  urgency: u,
  action: "",
  target: target ?? { type: "result", urgency: u },
  ageEscalations,
});

// A minimal, fully-valid config to mutate per test.
const base = (): TriageFlowData => ({
  schemaVersion: 2,
  disclaimer: "Sample disclaimer.",
  ageGroups: [{ id: 1, label: "Adult", rangeDesc: "18-59", enabled: true }],
  userTypes: [{ id: 1, label: "BHW", description: "", enabled: true }],
  redFlags: [],
  symptomClusters: [
    {
      id: 1,
      name: "Fever",
      description: "",
      questions: [
        {
          id: 101,
          question: "High fever?",
          yesBranch: br("Urgent"),
          noBranch: br("Non-Urgent"),
        },
      ],
    },
  ],
  resultConfigs: [
    rc("Emergency"),
    rc("Urgent"),
    rc("Semi-Urgent"),
    rc("Non-Urgent"),
  ],
});

const errors = (d: TriageFlowData) =>
  validateTriageConfig(d).filter((i) => i.level === "error");
const warnings = (d: TriageFlowData) =>
  validateTriageConfig(d).filter((i) => i.level === "warning");

describe("validateTriageConfig — valid baseline", () => {
  it("reports no errors and no warnings for a complete config", () => {
    expect(errors(base())).toHaveLength(0);
    expect(warnings(base())).toHaveLength(0);
  });

  it("allows an acyclic diamond DAG without false-positive cycle errors", () => {
    const d = base();
    d.symptomClusters[0].questions = [
      {
        id: 101,
        question: "Q1",
        yesBranch: br("Urgent", undefined, { type: "question", questionId: 102 }),
        noBranch: br("Non-Urgent", undefined, { type: "question", questionId: 103 }),
      },
      {
        id: 102,
        question: "Q2",
        yesBranch: br("Urgent"),
        noBranch: br("Semi-Urgent", undefined, { type: "question", questionId: 104 }),
      },
      {
        id: 103,
        question: "Q3",
        yesBranch: br("Semi-Urgent", undefined, { type: "question", questionId: 104 }),
        noBranch: br("Non-Urgent"),
      },
      {
        id: 104,
        question: "Q4",
        yesBranch: br("Urgent"),
        noBranch: br("Non-Urgent"),
      },
    ];
    expect(errors(d)).toHaveLength(0);
  });
});

describe("validateTriageConfig — errors (block save)", () => {
  it("blocks save when the medical disclaimer is blank", () => {
    const d = base();
    d.disclaimer = "   ";
    expect(
      errors(d).some(
        (i) => i.step === 1 && i.message.toLowerCase().includes("disclaimer"),
      ),
    ).toBe(true);
  });

  it("blocks save when Emergency result title or defaultAction is blank", () => {
    const d = base();
    d.resultConfigs[0] = {
      ...d.resultConfigs[0],
      title: "   ",
      defaultAction: "",
    };
    const step5Errors = errors(d).filter((i) => i.step === 5);
    expect(step5Errors.length).toBeGreaterThanOrEqual(2);
  });

  it("blocks save on a coerced questionId: 0 target", () => {
    const d = base();
    d.symptomClusters[0].questions[0].yesBranch.target = {
      type: "question",
      questionId: 0,
    };
    expect(
      errors(d).some(
        (i) => i.step === 4 && i.message.toLowerCase().includes("missing"),
      ),
    ).toBe(true);
  });

  it("flags when no age group is enabled", () => {
    const d = base();
    d.ageGroups[0].enabled = false;
    expect(errors(d).some((i) => i.step === 2)).toBe(true);
  });

  it("flags when no user types are enabled", () => {
    const d = base();
    d.userTypes[0].enabled = false;
    expect(
      errors(d).some(
        (i) => i.step === 2 && i.message.toLowerCase().includes("user type"),
      ),
    ).toBe(true);
  });

  it("flags when userTypes array is empty", () => {
    const d = base();
    d.userTypes = [];
    expect(errors(d).some((i) => i.step === 2)).toBe(true);
  });

  it("flags when there are no symptom clusters", () => {
    const d = base();
    d.symptomClusters = [];
    expect(errors(d).some((i) => i.step === 4)).toBe(true);
  });

  it("flags a missing Emergency result config (red-flag path would render blank)", () => {
    const d = base();
    d.resultConfigs = [rc("Urgent"), rc("Semi-Urgent"), rc("Non-Urgent")];
    expect(errors(d).some((i) => i.message.includes("Emergency"))).toBe(true);
  });

  it("blocks save on a dangling question link", () => {
    const d = base();
    d.symptomClusters[0].questions[0].yesBranch.target = {
      type: "question",
      questionId: 999,
    };
    expect(
      errors(d).some(
        (i) => i.step === 4 && i.message.toLowerCase().includes("missing"),
      ),
    ).toBe(true);
  });

  it("blocks save on a self-referencing question link (self-loop)", () => {
    const d = base();
    d.symptomClusters[0].questions[0].yesBranch.target = {
      type: "question",
      questionId: 101,
    };
    expect(
      errors(d).some(
        (i) => i.step === 4 && i.message.toLowerCase().includes("loop"),
      ),
    ).toBe(true);
  });

  it("blocks save on a 2-node multi-question cycle (A -> B -> A)", () => {
    const d = base();
    d.symptomClusters[0].questions = [
      {
        id: 101,
        question: "Fever > 39C?",
        yesBranch: br("Urgent"),
        noBranch: br("Non-Urgent", undefined, {
          type: "question",
          questionId: 102,
        }),
      },
      {
        id: 102,
        question: "Chills present?",
        yesBranch: br("Urgent", undefined, {
          type: "question",
          questionId: 101,
        }),
        noBranch: br("Non-Urgent"),
      },
    ];
    expect(
      errors(d).some(
        (i) => i.step === 4 && i.message.toLowerCase().includes("cycle"),
      ),
    ).toBe(true);
  });

  it("blocks save on a 3-node multi-question cycle (A -> B -> C -> A)", () => {
    const d = base();
    d.symptomClusters[0].questions = [
      {
        id: 101,
        question: "Step A",
        yesBranch: br("Urgent", undefined, { type: "question", questionId: 102 }),
        noBranch: br("Non-Urgent"),
      },
      {
        id: 102,
        question: "Step B",
        yesBranch: br("Urgent", undefined, { type: "question", questionId: 103 }),
        noBranch: br("Non-Urgent"),
      },
      {
        id: 103,
        question: "Step C",
        yesBranch: br("Urgent", undefined, { type: "question", questionId: 101 }),
        noBranch: br("Non-Urgent"),
      },
    ];
    expect(
      errors(d).some(
        (i) => i.step === 4 && i.message.toLowerCase().includes("cycle"),
      ),
    ).toBe(true);
  });
});

describe("validateTriageConfig — warnings (allow save)", () => {
  it("warns on a missing non-Emergency result config", () => {
    const d = base();
    d.resultConfigs = [rc("Emergency"), rc("Urgent"), rc("Semi-Urgent")];
    expect(warnings(d).some((i) => i.message.includes("Non-Urgent"))).toBe(true);
  });

  it("warns on an empty cluster", () => {
    const d = base();
    d.symptomClusters.push({
      id: 2,
      name: "Empty",
      description: "",
      questions: [],
    });
    expect(
      warnings(d).some((i) => i.message.toLowerCase().includes("no questions")),
    ).toBe(true);
  });

  it("warns on an age escalation with no ages selected (no-op)", () => {
    const d = base();
    d.symptomClusters[0].questions[0].yesBranch.ageEscalations = [
      { ageGroupIds: [], urgency: "Emergency" },
    ];
    expect(
      warnings(d).some((i) => i.message.toLowerCase().includes("no effect")),
    ).toBe(true);
  });

  // AGE DEAD-END LINT: an enabled age with zero applicable questions anywhere.
  it("warns when an enabled age group has no applicable questions", () => {
    const d = base();
    d.ageGroups.push({
      id: 2,
      label: "Infant",
      rangeDesc: "1-11 mo",
      enabled: true,
    });
    d.symptomClusters[0].questions[0].ageGroupIds = [1]; // Adult only → Infant is stranded
    expect(warnings(d).some((i) => i.message.includes("Infant"))).toBe(true);
  });
});
