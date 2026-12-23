import type { TriageFlowData, Urgency, ClusterQuestion } from "./types";
import { isVisibleForAge } from "./types";

export type IssueLevel = "error" | "warning";

export interface ValidationIssue {
  level: IssueLevel;
  message: string;
  step?: number; // 1–5: which editor step to open to resolve the issue
}

const trunc = (s: string, n = 34) =>
  s.length > n ? s.slice(0, n) + "…" : s;

/**
 * Validates the entire triage configuration prior to saving.
 * - "error" blocks saving (would break resident triage traversal or leave dead states).
 * - "warning" allows saving while alerting the Super Admin to potential gaps.
 * Pure function with no side effects.
 */
export function validateTriageConfig(data: TriageFlowData): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const enabledAges = data.ageGroups.filter((a) => a.enabled);
  const enabledUserTypes = data.userTypes.filter((u) => u.enabled);
  const knownAgeIds = new Set(data.ageGroups.map((a) => a.id));
  const enabledAgeIds = new Set(enabledAges.map((a) => a.id));

  // ── Step 1: Disclaimer (Required medical boundary — blocks publish if blank)
  if (!data.disclaimer || !data.disclaimer.trim()) {
    issues.push({
      level: "error",
      message:
        "Medical disclaimer is required: residents must see guidance scope before starting triage.",
      step: 1,
    });
  }

  // ── Step 2: Age groups & User types ───────────────────────
  if (enabledAges.length === 0) {
    issues.push({
      level: "error",
      message:
        "No enabled age groups: residents cannot proceed past Step 2.",
      step: 2,
    });
  }

  for (const ag of data.ageGroups) {
    if (!ag.label || !ag.label.trim()) {
      issues.push({
        level: "error",
        message: "An age group has an empty label.",
        step: 2,
      });
    }
  }

  if (enabledUserTypes.length === 0) {
    issues.push({
      level: "error",
      message:
        "No enabled user types: residents cannot select a profile in Step 2.",
      step: 2,
    });
  }

  for (const ut of data.userTypes) {
    if (!ut.label || !ut.label.trim()) {
      issues.push({
        level: "error",
        message: "A user type has an empty label.",
        step: 2,
      });
    }
  }

  // ── Step 3: Red flags ─────────────────────────────────────
  for (const rf of data.redFlags) {
    if (!rf.symptom || !rf.symptom.trim() || !rf.instruction || !rf.instruction.trim()) {
      issues.push({
        level: "error",
        message: "A red flag entry is missing its emergency symptom or action instruction.",
        step: 3,
      });
    }
  }

  // ── Step 5: Result configs ────────────────────────────────
  const emergencyConfig = data.resultConfigs.find(
    (r) => r.urgency === "Emergency",
  );
  if (!emergencyConfig) {
    issues.push({
      level: "error",
      message:
        "Missing 'Emergency' result configuration: red-flag outcomes would render blank.",
      step: 5,
    });
  } else {
    if (!emergencyConfig.title || !emergencyConfig.title.trim()) {
      issues.push({
        level: "error",
        message:
          "The 'Emergency' result configuration must have a title.",
        step: 5,
      });
    }
    if (
      !emergencyConfig.defaultAction ||
      !emergencyConfig.defaultAction.trim()
    ) {
      issues.push({
        level: "error",
        message:
          "The 'Emergency' result configuration must have a default action instruction.",
        step: 5,
      });
    }
  }
  (["Urgent", "Semi-Urgent", "Non-Urgent"] as Urgency[]).forEach((u) => {
    const cfg = data.resultConfigs.find((r) => r.urgency === u);
    if (!cfg) {
      issues.push({
        level: "warning",
        message: `Missing '${u}' result configuration: residents will see a generic consult fallback.`,
        step: 5,
      });
    } else if (!cfg.title?.trim() || !cfg.defaultAction?.trim()) {
      issues.push({
        level: "warning",
        message: `Result configuration '${u}' is missing a title or default action.`,
        step: 5,
      });
    }
  });

  // ── Step 4: Symptom clusters ──────────────────────────────
  if (data.symptomClusters.length === 0) {
    issues.push({
      level: "error",
      message:
        "No symptom categories configured: Step 4 has no assessment paths.",
      step: 4,
    });
  }

  const checkAgeRefs = (ids: number[] | undefined, ctx: string) => {
    for (const gid of ids ?? []) {
      if (!knownAgeIds.has(gid)) {
        issues.push({
          level: "warning",
          message: `${ctx} references an age group that no longer exists.`,
          step: 4,
        });
      } else if (!enabledAgeIds.has(gid)) {
        issues.push({
          level: "warning",
          message: `${ctx} references a disabled age group.`,
          step: 4,
        });
      }
    }
  };

  for (const c of data.symptomClusters) {
    if (!c.name || !c.name.trim()) {
      issues.push({
        level: "error",
        message: "A symptom category has an empty name.",
        step: 4,
      });
    }
    if (c.questions.length === 0) {
      issues.push({
        level: "warning",
        message: `Category "${c.name}" has no questions.`,
        step: 4,
      });
    }
    checkAgeRefs(c.ageGroupIds, `Category "${c.name}"`);

    const qById = new Map<number, ClusterQuestion>(
      c.questions.map((q) => [q.id, q]),
    );
    const adjacency = new Map<number, number[]>();

    for (const q of c.questions) {
      if (!q.question || !q.question.trim()) {
        issues.push({
          level: "error",
          message: `In "${c.name}", a question has an empty prompt.`,
          step: 4,
        });
      }
      checkAgeRefs(q.ageGroupIds, `Question "${trunc(q.question)}"`);
      const neighbors: number[] = [];

      const branches: [string, ClusterQuestion["yesBranch"]][] = [
        ["Yes", q.yesBranch],
        ["No", q.noBranch],
      ];
      for (const [name, b] of branches) {
        if (b.target?.type === "question") {
          const targetId = b.target.questionId;
          if (!Number.isSafeInteger(targetId) || targetId <= 0 || !qById.has(targetId)) {
            issues.push({
              level: "error",
              message: `In "${c.name}", the ${name}-branch of "${trunc(q.question)}" points to a missing question target.`,
              step: 4,
            });
          } else if (targetId === q.id) {
            issues.push({
              level: "error",
              message: `In "${c.name}", the ${name}-branch of "${trunc(q.question)}" loops back to itself.`,
              step: 4,
            });
          } else {
            neighbors.push(targetId);
          }
        }
        for (const esc of b.ageEscalations ?? []) {
          if (esc.ageGroupIds.length === 0) {
            issues.push({
              level: "warning",
              message: `In "${c.name}", an age escalation has no age groups selected (no effect).`,
              step: 4,
            });
          }
          checkAgeRefs(esc.ageGroupIds, `Escalation in "${c.name}"`);
        }
      }

      adjacency.set(q.id, neighbors);
    }

    // Detect multi-node cycles (e.g. A -> B -> A or A -> B -> C -> A) via 3-color DFS
    const color = new Map<number, 0 | 1 | 2>(); // 0 = unvisited, 1 = visiting, 2 = done
    const reportedCycles = new Set<string>();

    const dfs = (nodeId: number, stack: number[]) => {
      color.set(nodeId, 1);
      stack.push(nodeId);

      for (const nextId of adjacency.get(nodeId) ?? []) {
        const nextColor = color.get(nextId) ?? 0;
        if (nextColor === 1) {
          const startIdx = stack.indexOf(nextId);
          const cycleNodes = startIdx >= 0 ? stack.slice(startIdx) : [nodeId, nextId];
          const canonicalKey = [...cycleNodes].sort((a, b) => a - b).join(",");
          if (!reportedCycles.has(canonicalKey)) {
            reportedCycles.add(canonicalKey);
            const cycleLabels = [...cycleNodes, nextId]
              .map((id) => `"${trunc(qById.get(id)?.question ?? `#${id}`, 24)}"`)
              .join(" to ");
            issues.push({
              level: "error",
              message: `In "${c.name}", a multi-question loop (cycle) was detected: ${cycleLabels}.`,
              step: 4,
            });
          }
        } else if (nextColor === 0) {
          dfs(nextId, stack);
        }
      }

      stack.pop();
      color.set(nodeId, 2);
    };

    for (const q of c.questions) {
      if ((color.get(q.id) ?? 0) === 0) {
        dfs(q.id, []);
      }
    }
  }

  // ── Age dead-end lint: every enabled age group has at least one question ──
  if (data.symptomClusters.length > 0) {
    for (const ag of enabledAges) {
      const hasAny = data.symptomClusters.some(
        (c) =>
          isVisibleForAge(c.ageGroupIds, ag.id) &&
          c.questions.some((q) => isVisibleForAge(q.ageGroupIds, ag.id)),
      );
      if (!hasAny) {
        issues.push({
          level: "warning",
          message: `Age group "${ag.label}" has no applicable questions and will see a consult fallback.`,
          step: 4,
        });
      }
    }
  }

  // Deduplicate identical messages
  const seen = new Set<string>();
  return issues.filter((i) => {
    const key = `${i.level}|${i.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
