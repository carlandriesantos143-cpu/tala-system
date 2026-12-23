import type { SymptomCluster, ClusterQuestion, Urgency } from "./types";
import { effectiveUrgency, isVisibleForAge } from "./types";

// Result of walking a single symptom cluster's decision tree.
export interface ClusterWalk {
  // Ordered list of questions already answered along this path.
  path: { question: ClusterQuestion; answer: boolean }[];
  // Next unanswered question, or null when terminal / none remaining.
  current: ClusterQuestion | null;
  // Terminal urgency outcome if reached, or null.
  terminal: Urgency | null;
  started: boolean;
  complete: boolean;
}

/**
 * Walks a cluster's decision tree using the resident's answers.
 *
 * Semantics (aligned with the Admin editor):
 *   - Entry is the first question visible for the selected age group.
 *   - Each answer follows `branch.target`:
 *       * "result": ends cluster with `effectiveUrgency(branch, ageId)`.
 *       * "question": continues to the referenced question.
 *   - Any dangling, cyclic, or age-hidden target terminates safely at the
 *     branch's effective urgency (preventing stuck states).
 *
 * Pure function with no side effects.
 */
export function walkCluster(
  cluster: SymptomCluster,
  answers: Record<number, boolean>,
  ageId: number | null,
): ClusterWalk {
  const visible = cluster.questions.filter((q) =>
    isVisibleForAge(q.ageGroupIds, ageId),
  );
  const byId = new Map(visible.map((q) => [q.id, q]));
  const path: { question: ClusterQuestion; answer: boolean }[] = [];
  const seen = new Set<number>();

  let node: ClusterQuestion | undefined = visible[0];

  while (node) {
    const ans = answers[node.id];
    if (ans === undefined) {
      // Stop at the first unanswered question.
      return { path, current: node, terminal: null, started: path.length > 0, complete: false };
    }

    path.push({ question: node, answer: ans });
    seen.add(node.id);

    const branch = ans ? node.yesBranch : node.noBranch;

    // Result target (or any non-question target) is terminal.
    if (branch.target?.type !== "question") {
      return {
        path,
        current: null,
        terminal: effectiveUrgency(branch, ageId),
        started: true,
        complete: true,
      };
    }

    // Question target: follow link, terminating safely on dangling/loop/hidden targets.
    const next = byId.get(branch.target.questionId);
    if (!next || seen.has(next.id)) {
      return {
        path,
        current: null,
        terminal: effectiveUrgency(branch, ageId),
        started: true,
        complete: true,
      };
    }
    node = next;
  }

  // No questions visible for this age group.
  return { path, current: null, terminal: null, started: false, complete: false };
}
