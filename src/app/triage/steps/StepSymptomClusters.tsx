import { useState } from "react";
import {
  Plus,
  Edit2,
  Trash2,
  ChevronDown,
  ChevronRight,
  Layers,
  GitBranch,
  FolderOpen,
  ArrowUp,
  ArrowDown,
  CornerDownRight,
  Target,
  CircleDot,
  HelpCircle,
} from "lucide-react";
import type {
  SymptomCluster,
  ClusterQuestion,
  Urgency,
  BranchTarget,
  BranchOutcome,
  AgeGroup,
  AgeEscalation,
} from "../types";
import { urgencyConfig, urgencyLevels } from "../types";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
import {
  FIELD_LIMITS,
  focusFirstInvalidField,
  nextNumericId,
  validateClusterForm,
  validateQuestionForm,
  type ClusterField,
  type FieldErrors,
  type QuestionField,
} from "@/app/utils/adminValidation";

const QUESTION_FIELD_IDS: Record<QuestionField, string> = {
  question: "question-prompt",
  yesLabel: "branch-yes-label",
  yesTarget: "branch-yes-next-question",
  yesAction: "branch-yes-action",
  noLabel: "branch-no-label",
  noTarget: "branch-no-next-question",
  noAction: "branch-no-action",
};

interface Props {
  clusters: SymptomCluster[];
  ageGroups: AgeGroup[];
  onChange: (clusters: SymptomCluster[]) => void;
}

type ModalMode =
  | null
  | { kind: "cluster"; editing: SymptomCluster | null }
  | { kind: "question"; clusterId: number; editing: ClusterQuestion | null };

const emptyCluster: { name: string; description: string; ageGroupIds: number[] } = {
  name: "",
  description: "",
  ageGroupIds: [],
};
const emptyTarget: BranchTarget = { type: "result" as const, urgency: "Non-Urgent" as Urgency };
const emptyBranch: Omit<BranchOutcome, "target"> & { target: BranchTarget } = {
  label: "",
  urgency: "Non-Urgent" as Urgency,
  action: "",
  target: { ...emptyTarget },
  ageEscalations: [],
};
type QuestionFormState = {
  question: string;
  ageGroupIds: number[];
  yesBranch: BranchOutcome;
  noBranch: BranchOutcome;
};

const emptyQuestion: QuestionFormState = {
  question: "",
  ageGroupIds: [],
  yesBranch: { ...emptyBranch, target: { ...emptyTarget }, ageEscalations: [] },
  noBranch: { ...emptyBranch, target: { ...emptyTarget }, ageEscalations: [] },
};

export function StepSymptomClusters({ clusters, ageGroups, onChange }: Props) {
  const [expandedCluster, setExpandedCluster] = useState<number | null>(
    clusters[0]?.id ?? null
  );
  const [modal, setModal] = useState<ModalMode>(null);
  const [clusterForm, setClusterForm] = useState(emptyCluster);
  const [questionForm, setQuestionForm] = useState<QuestionFormState>(emptyQuestion);
  const [clusterErrors, setClusterErrors] = useState<FieldErrors<ClusterField>>({});
  const [questionErrors, setQuestionErrors] = useState<FieldErrors<QuestionField>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: "cluster" | "question";
    id: number;
  } | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "flow">("flow");

  // Cluster CRUD
  const openAddCluster = () => {
    setClusterForm(emptyCluster);
    setClusterErrors({});
    setModal({ kind: "cluster", editing: null });
  };
  const openEditCluster = (c: SymptomCluster) => {
    setClusterForm({
      name: c.name,
      description: c.description,
      ageGroupIds: c.ageGroupIds ?? [],
    });
    setClusterErrors({});
    setModal({ kind: "cluster", editing: c });
  };
  const saveCluster = () => {
    const editingId = modal?.kind === "cluster" ? modal.editing?.id : undefined;
    const otherNames = clusters
      .filter((c) => c.id !== editingId)
      .map((c) => c.name);
    const validation = validateClusterForm(clusterForm, otherNames);
    if (!validation.ok) {
      setClusterErrors(validation.errors);
      focusFirstInvalidField(
        { name: "cluster-name", description: "cluster-description" },
        validation.firstErrorField,
      );
      return;
    }

    setClusterErrors({});
    const cleaned = {
      name: validation.value.name,
      description: validation.value.description,
      ageGroupIds: clusterForm.ageGroupIds,
    };
    if (modal?.kind === "cluster" && modal.editing) {
      onChange(
        clusters.map((c) =>
          c.id === modal.editing!.id ? { ...c, ...cleaned } : c
        )
      );
    } else {
      const newCluster: SymptomCluster = {
        id: nextNumericId(clusters.map((c) => c.id)),
        ...cleaned,
        questions: [],
      };
      onChange([...clusters, newCluster]);
      setExpandedCluster(newCluster.id);
    }
    setModal(null);
  };
  const deleteCluster = (id: number) => {
    onChange(clusters.filter((c) => c.id !== id));
    setDeleteConfirm(null);
    if (expandedCluster === id) setExpandedCluster(null);
  };
  const moveCluster = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= clusters.length) return;
    const next = [...clusters];
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    onChange(next);
  };
  const moveQuestion = (
    clusterId: number,
    index: number,
    direction: -1 | 1,
  ) => {
    onChange(
      clusters.map((c) => {
        if (c.id !== clusterId) return c;
        const targetIdx = index + direction;
        if (targetIdx < 0 || targetIdx >= c.questions.length) return c;
        const nextQuestions = [...c.questions];
        [nextQuestions[index], nextQuestions[targetIdx]] = [
          nextQuestions[targetIdx],
          nextQuestions[index],
        ];
        return { ...c, questions: nextQuestions };
      }),
    );
  };

  // Question CRUD
  const openAddQuestion = (clusterId: number) => {
    setQuestionForm({
      question: "",
      ageGroupIds: [],
      yesBranch: {
        label: "",
        urgency: "Non-Urgent",
        action: "",
        target: { type: "result", urgency: "Non-Urgent" },
        ageEscalations: [],
      },
      noBranch: {
        label: "",
        urgency: "Non-Urgent",
        action: "",
        target: { type: "result", urgency: "Non-Urgent" },
        ageEscalations: [],
      },
    });
    setQuestionErrors({});
    setModal({ kind: "question", clusterId, editing: null });
  };
  const openEditQuestion = (clusterId: number, q: ClusterQuestion) => {
    setQuestionForm({
      question: q.question,
      ageGroupIds: q.ageGroupIds ?? [],
      yesBranch: {
        ...q.yesBranch,
        ageEscalations: q.yesBranch.ageEscalations ?? [],
        target: q.yesBranch.target
          ? { ...q.yesBranch.target }
          : { type: "result", urgency: q.yesBranch.urgency },
      },
      noBranch: {
        ...q.noBranch,
        ageEscalations: q.noBranch.ageEscalations ?? [],
        target: q.noBranch.target
          ? { ...q.noBranch.target }
          : { type: "result", urgency: q.noBranch.urgency },
      },
    });
    setQuestionErrors({});
    setModal({ kind: "question", clusterId, editing: q });
  };
  const saveQuestion = () => {
    if (modal?.kind !== "question") return;
    const cid = modal.clusterId;
    const clusterQuestions =
      clusters.find((c) => c.id === cid)?.questions ?? [];
    const otherQuestionIds = clusterQuestions
      .filter((q) => q.id !== modal.editing?.id)
      .map((q) => q.id);

    const validation = validateQuestionForm(questionForm, otherQuestionIds);
    if (!validation.ok) {
      setQuestionErrors(validation.errors);
      focusFirstInvalidField(QUESTION_FIELD_IDS, validation.firstErrorField);
      return;
    }

    setQuestionErrors({});
    const synced = validation.value;
    const allQuestionIds = clusters.flatMap((c) =>
      c.questions.map((q) => q.id),
    );
    onChange(
      clusters.map((c) => {
        if (c.id !== cid) return c;
        if (modal.editing) {
          return {
            ...c,
            questions: c.questions.map((q) =>
              q.id === modal.editing!.id ? { ...q, ...synced } : q
            ),
          };
        }
        return {
          ...c,
          questions: [
            ...c.questions,
            { id: nextNumericId(allQuestionIds), ...synced },
          ],
        };
      })
    );
    setModal(null);
  };
  const deleteQuestion = (clusterId: number, qId: number) => {
    onChange(
      clusters.map((c) =>
        c.id !== clusterId
          ? c
          : { ...c, questions: c.questions.filter((q) => q.id !== qId) }
      )
    );
    setDeleteConfirm(null);
  };

  const TargetBadge = ({
    target,
    questions,
  }: {
    target: BranchTarget;
    questions: ClusterQuestion[];
  }) => {
    if (target.type === "result") {
      const cfg = urgencyConfig[target.urgency];
      return (
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${cfg.bg} border ${cfg.border} text-xs font-medium`}
        >
          <Target className={`w-3.5 h-3.5 ${cfg.text}`} aria-hidden="true" />
          <span className={cfg.text}>Result: {target.urgency}</span>
        </div>
      );
    }
    const targetQ = questions.find((q) => q.id === target.questionId);
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-xs font-medium">
        <CornerDownRight className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
        <span className="text-[#0F766E]">
          Q:{" "}
          {targetQ
            ? targetQ.question.length > 30
              ? targetQ.question.slice(0, 30) + "…"
              : targetQ.question
            : `#${target.questionId}`}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[#0F172A] font-semibold text-base">
            Symptom Clusters: Decision Tree
          </h3>
          <p className="text-[#64748B] mt-1 text-xs">
            Configure branching logic: each question leads to a result
            or the next question based on Yes/No answers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* View toggle */}
          <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-0.5">
            <button
              type="button"
              aria-pressed={viewMode === "flow"}
              onClick={() => setViewMode("flow")}
              className={`inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-md transition-colors cursor-pointer text-xs font-medium ${
                viewMode === "flow"
                  ? "bg-white text-[#0F766E] border border-[#E2E8F0]"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              Flow
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-md transition-colors cursor-pointer text-xs font-medium ${
                viewMode === "list"
                  ? "bg-white text-[#0F766E] border border-[#E2E8F0]"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              List
            </button>
          </div>
          <button
            type="button"
            onClick={openAddCluster}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Add Category
          </button>
        </div>
      </div>

      {clusters.length === 0 && (
        <div className="bg-white rounded-xl p-10 text-center border border-[#E2E8F0]">
          <FolderOpen className="w-8 h-8 text-[#64748B] mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm text-[#64748B]">
            No symptom categories yet. Add one to get started.
          </p>
        </div>
      )}

      {/* Cluster accordion */}
      <div className="space-y-3">
        {clusters.map((cluster, ci) => {
          const isExpanded = expandedCluster === cluster.id;
          return (
            <div
              key={cluster.id}
              className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden"
            >
              {/* Cluster header */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 hover:bg-[#F8FAFC] transition-colors">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedCluster(isExpanded ? null : cluster.id)
                  }
                  className="flex items-center gap-3 flex-1 min-w-0 min-h-[44px] text-left cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
                  )}
                  <Layers
                    className={`w-4 h-4 shrink-0 ${
                      isExpanded ? "text-[#0F766E]" : "text-[#64748B]"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span
                      className={`block font-medium text-sm ${
                        isExpanded ? "text-[#0F766E]" : "text-[#0F172A]"
                      }`}
                    >
                      {cluster.name}
                    </span>
                    <span className="text-xs text-[#64748B] block truncate">
                      {cluster.description} · {cluster.questions.length}{" "}
                      question{cluster.questions.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={ci === 0}
                    title="Move Category Up"
                    aria-label={`Move category ${cluster.name} up`}
                    onClick={() => moveCluster(ci, -1)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={ci === clusters.length - 1}
                    title="Move Category Down"
                    aria-label={`Move category ${cluster.name} down`}
                    onClick={() => moveCluster(ci, 1)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title="Edit Category"
                    aria-label={`Edit category ${cluster.name}`}
                    onClick={() => openEditCluster(cluster)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                  {deleteConfirm?.kind === "cluster" &&
                  deleteConfirm.id === cluster.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => deleteCluster(cluster.id)}
                        className="min-h-[44px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer text-xs font-medium"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(null)}
                        className="min-h-[44px] px-3 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg cursor-pointer text-xs font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      title="Delete Category"
                      aria-label={`Delete category ${cluster.name}`}
                      onClick={() =>
                        setDeleteConfirm({ kind: "cluster", id: cluster.id })
                      }
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Questions */}
              {isExpanded && (
                <div className="border-t border-[#E2E8F0]">
                  <div className="px-4 sm:px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[#475569] font-medium text-xs">
                        Decision Flow
                      </span>
                      <span className="text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md text-xs font-mono">
                        {cluster.questions.length} nodes
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddQuestion(cluster.id)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] rounded-lg hover:bg-[#CCFBF1]/60 transition-colors cursor-pointer text-xs font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Question
                    </button>
                  </div>

                  {cluster.questions.length === 0 && (
                    <div className="px-5 pb-5">
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-6 text-center">
                        <GitBranch className="w-6 h-6 text-[#64748B] mx-auto mb-2" aria-hidden="true" />
                        <p className="text-xs text-[#64748B]">
                          No questions yet. Add a question to start building
                          the decision tree.
                        </p>
                      </div>
                    </div>
                  )}

                  {viewMode === "flow" && cluster.questions.length > 0 ? (
                    /* === FLOW VIEW === */
                    <div className="px-4 sm:px-5 pb-5">
                      {/* Start node */}
                      <div className="flex justify-center mb-1">
                        <div className="bg-[#0F766E] text-white px-4 py-2 rounded-lg inline-flex items-center gap-2 text-xs font-semibold">
                          <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />
                          START: {cluster.name}
                        </div>
                      </div>
                      <div className="flex justify-center mb-2">
                        <div className="w-0.5 h-5 bg-[#99F6E4] rounded-full" aria-hidden="true" />
                      </div>

                      {cluster.questions.map((q, qi) => (
                        <div key={q.id}>
                          {/* Question node */}
                          <div className="relative bg-white rounded-xl border border-[#0F766E]/40 overflow-hidden">
                            {/* Question header */}
                            <div className="bg-[#F8FAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0]">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="bg-[#0F766E] text-white px-2 py-0.5 rounded-md font-mono text-[11px] font-bold shrink-0">
                                  Q{qi + 1}
                                </span>
                                {qi === 0 && (
                                  <span
                                    className="bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] px-1.5 py-0.5 rounded text-[11px] font-medium shrink-0"
                                    title="First visible question starts this category's triage flow"
                                  >
                                    Entry
                                  </span>
                                )}
                                <HelpCircle className="w-3.5 h-3.5 text-[#0F766E] shrink-0" aria-hidden="true" />
                                <p className="text-[#0F172A] font-medium text-sm">
                                  {q.question}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={qi === 0}
                                  title="Move Question Up"
                                  aria-label={`Move question ${qi + 1} up`}
                                  onClick={() => moveQuestion(cluster.id, qi, -1)}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-white rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={qi === cluster.questions.length - 1}
                                  title="Move Question Down"
                                  aria-label={`Move question ${qi + 1} down`}
                                  onClick={() => moveQuestion(cluster.id, qi, 1)}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-white rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  title="Edit Question"
                                  aria-label={`Edit question ${qi + 1}`}
                                  onClick={() =>
                                    openEditQuestion(cluster.id, q)
                                  }
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-white rounded-lg transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                                {deleteConfirm?.kind === "question" &&
                                deleteConfirm.id === q.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        deleteQuestion(cluster.id, q.id)
                                      }
                                      className="min-h-[44px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer text-xs font-medium"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteConfirm(null)}
                                      className="min-h-[44px] px-3 bg-white border border-[#E2E8F0] text-[#475569] rounded-lg cursor-pointer text-xs font-medium"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    title="Delete Question"
                                    aria-label={`Delete question ${qi + 1}`}
                                    onClick={() =>
                                      setDeleteConfirm({
                                        kind: "question",
                                        id: q.id,
                                      })
                                    }
                                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Branches */}
                            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0]">
                              {/* YES branch */}
                              <div className="p-4">
                                <div className="flex flex-wrap items-center gap-2 mb-2.5">
                                  <span className="bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] px-2.5 py-0.5 rounded-md text-[11px] font-bold">
                                    YES
                                  </span>
                                  <span className="text-[#475569] text-xs">
                                    {q.yesBranch.label}
                                  </span>
                                </div>
                                <div className="mb-2">
                                  <TargetBadge
                                    target={q.yesBranch.target}
                                    questions={cluster.questions}
                                  />
                                </div>
                                <p className="text-[#475569] leading-relaxed text-xs">
                                  {q.yesBranch.action}
                                </p>
                              </div>

                              {/* NO branch */}
                              <div className="p-4">
                                <div className="flex flex-wrap items-center gap-2 mb-2.5">
                                  <span className="bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] px-2.5 py-0.5 rounded-md text-[11px] font-bold">
                                    NO
                                  </span>
                                  <span className="text-[#475569] text-xs">
                                    {q.noBranch.label}
                                  </span>
                                </div>
                                <div className="mb-2">
                                  <TargetBadge
                                    target={q.noBranch.target}
                                    questions={cluster.questions}
                                  />
                                </div>
                                <p className="text-[#475569] leading-relaxed text-xs">
                                  {q.noBranch.action}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Connector to next question */}
                          {qi < cluster.questions.length - 1 && (
                            <div className="flex justify-center my-1" aria-hidden="true">
                              <div className="flex flex-col items-center">
                                <div className="w-0.5 h-3 bg-[#CBD5E1] rounded-full" />
                                <ArrowDown className="w-4 h-4 text-[#64748B]" />
                                <div className="w-0.5 h-3 bg-[#CBD5E1] rounded-full" />
                              </div>
                            </div>
                          )}
                        </div>
                      ))}

                      {/* Flow legend */}
                      <div className="mt-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
                        <p className="text-[#475569] font-medium mb-2.5 text-xs">
                          Flow Legend
                        </p>
                        <div className="flex flex-wrap gap-4">
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 bg-[#0F766E] rounded-sm" aria-hidden="true" />
                            <span className="text-[#475569] text-xs">Question Node</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Target className="w-3 h-3 text-[#B45309]" aria-hidden="true" />
                            <span className="text-[#475569] text-xs">Go to Result</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <CornerDownRight className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                            <span className="text-[#475569] text-xs">Go to Next Question</span>
                          </div>
                          {urgencyLevels.map((u) => {
                            const cfg = urgencyConfig[u];
                            return (
                              <div key={u} className="flex items-center gap-1.5">
                                <span className={`w-2 h-2 rounded-full ${cfg.dot}`} aria-hidden="true" />
                                <span className="text-[#475569] text-xs">{u}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* === LIST VIEW === */
                    <div className="px-4 sm:px-5 pb-4 space-y-3">
                      {cluster.questions.map((q, qi) => (
                        <div
                          key={q.id}
                          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                <span className="bg-white text-[#475569] border border-[#E2E8F0] px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold">
                                  Q{qi + 1}
                                </span>
                                {qi === 0 && (
                                  <span
                                    className="bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] px-1.5 py-0.5 rounded text-[11px] font-medium"
                                    title="First visible question starts this category's triage flow"
                                  >
                                    Entry
                                  </span>
                                )}
                                <p className="text-[#0F172A] font-medium text-sm">
                                  {q.question}
                                </p>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                                {/* Yes branch */}
                                <div className="bg-white rounded-lg p-3 border border-[#E2E8F0]">
                                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                                    <span className="bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] px-2 py-0.5 rounded-md text-[11px] font-bold">
                                      YES
                                    </span>
                                    <span className="text-[#475569] text-xs">
                                      {q.yesBranch.label}
                                    </span>
                                  </div>
                                  <div className="mb-1.5">
                                    <TargetBadge
                                      target={q.yesBranch.target}
                                      questions={cluster.questions}
                                    />
                                  </div>
                                  <p className="text-[#475569] leading-relaxed text-xs">
                                    {q.yesBranch.action}
                                  </p>
                                </div>
                                {/* No branch */}
                                <div className="bg-white rounded-lg p-3 border border-[#E2E8F0]">
                                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                                    <span className="bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] px-2 py-0.5 rounded-md text-[11px] font-bold">
                                      NO
                                    </span>
                                    <span className="text-[#475569] text-xs">
                                      {q.noBranch.label}
                                    </span>
                                  </div>
                                  <div className="mb-1.5">
                                    <TargetBadge
                                      target={q.noBranch.target}
                                      questions={cluster.questions}
                                    />
                                  </div>
                                  <p className="text-[#475569] leading-relaxed text-xs">
                                    {q.noBranch.action}
                                  </p>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={qi === 0}
                                title="Move Question Up"
                                aria-label={`Move question ${qi + 1} up`}
                                onClick={() => moveQuestion(cluster.id, qi, -1)}
                                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-white rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <ArrowUp className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={qi === cluster.questions.length - 1}
                                title="Move Question Down"
                                aria-label={`Move question ${qi + 1} down`}
                                onClick={() => moveQuestion(cluster.id, qi, 1)}
                                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-white rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <ArrowDown className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                title="Edit Question"
                                aria-label={`Edit question ${qi + 1}`}
                                onClick={() =>
                                  openEditQuestion(cluster.id, q)
                                }
                                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-white rounded-lg transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                              {deleteConfirm?.kind === "question" &&
                              deleteConfirm.id === q.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      deleteQuestion(cluster.id, q.id)
                                    }
                                    className="min-h-[44px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer text-xs font-medium"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirm(null)}
                                    className="min-h-[44px] px-3 bg-white border border-[#E2E8F0] text-[#475569] rounded-lg cursor-pointer text-xs font-medium"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  title="Delete Question"
                                  aria-label={`Delete question ${qi + 1}`}
                                  onClick={() =>
                                    setDeleteConfirm({
                                      kind: "question",
                                      id: q.id,
                                    })
                                  }
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Category / Question Modal */}
      <AccessibleModal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={
          modal?.kind === "cluster"
            ? modal.editing
              ? "Edit Category"
              : "Add Category"
            : modal?.editing
              ? "Edit Question & Branching"
              : "Add Question & Branching"
        }
        maxWidthClassName={modal?.kind === "question" ? "max-w-2xl" : "max-w-md"}
        footer={
          <>
            <button
              type="button"
              onClick={() => setModal(null)}
              className="min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="cluster-question-modal-form"
              className="min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
            >
              {modal?.editing ? "Save Changes" : "Add"}
            </button>
          </>
        }
      >
        <form
          id="cluster-question-modal-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (modal?.kind === "cluster") saveCluster();
            else if (modal?.kind === "question") saveQuestion();
          }}
        >
          {modal?.kind === "cluster" ? (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="cluster-name"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Category Name{" "}
                  <span className="text-[#DC2626]" aria-hidden="true">*</span>
                </label>
                <input
                  id="cluster-name"
                  name="name"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.clusterName.max}
                  value={clusterForm.name}
                  onChange={(e) => {
                    setClusterForm({ ...clusterForm, name: e.target.value });
                    if (clusterErrors.name) {
                      setClusterErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  placeholder="e.g. Fever & Infection"
                  aria-invalid={Boolean(clusterErrors.name)}
                  aria-describedby={
                    clusterErrors.name ? "cluster-name-error" : undefined
                  }
                  className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                    clusterErrors.name
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {clusterErrors.name && (
                  <p
                    id="cluster-name-error"
                    role="alert"
                    className="text-xs text-[#B91C1C] mt-1.5"
                  >
                    {clusterErrors.name}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="cluster-description"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Description{" "}
                  <span className="text-[#64748B] font-normal">(optional)</span>
                </label>
                <input
                  id="cluster-description"
                  name="description"
                  type="text"
                  maxLength={FIELD_LIMITS.clusterDescription.max}
                  value={clusterForm.description}
                  onChange={(e) => {
                    setClusterForm({
                      ...clusterForm,
                      description: e.target.value,
                    });
                    if (clusterErrors.description) {
                      setClusterErrors((prev) => ({
                        ...prev,
                        description: undefined,
                      }));
                    }
                  }}
                  placeholder="Brief description"
                  aria-invalid={Boolean(clusterErrors.description)}
                  aria-describedby={
                    clusterErrors.description
                      ? "cluster-description-error"
                      : undefined
                  }
                  className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                    clusterErrors.description
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {clusterErrors.description && (
                  <p
                    id="cluster-description-error"
                    role="alert"
                    className="text-xs text-[#B91C1C] mt-1.5"
                  >
                    {clusterErrors.description}
                  </p>
                )}
              </div>
              <AgeGroupSelector
                ageGroups={ageGroups}
                selected={clusterForm.ageGroupIds}
                onChange={(ids) =>
                  setClusterForm({ ...clusterForm, ageGroupIds: ids })
                }
                label="Show this category to age groups"
              />
            </div>
          ) : modal?.kind === "question" ? (
            <QuestionFormEditor
              form={questionForm}
              onChange={setQuestionForm}
              fieldErrors={questionErrors}
              clearFieldError={(field) =>
                setQuestionErrors((prev) => ({ ...prev, [field]: undefined }))
              }
              ageGroups={ageGroups}
              allQuestions={
                clusters.find((c) => c.id === modal.clusterId)?.questions ?? []
              }
              editingId={modal.editing?.id}
            />
          ) : null}
        </form>
      </AccessibleModal>
    </div>
  );
}

/* ========== Question Form Editor (inside modal) ========== */

function QuestionFormEditor({
  form,
  onChange,
  fieldErrors,
  clearFieldError,
  ageGroups,
  allQuestions,
  editingId,
}: {
  form: {
    question: string;
    ageGroupIds: number[];
    yesBranch: BranchOutcome;
    noBranch: BranchOutcome;
  };
  onChange: (f: typeof form) => void;
  fieldErrors: FieldErrors<QuestionField>;
  clearFieldError: (field: QuestionField) => void;
  ageGroups: AgeGroup[];
  allQuestions: ClusterQuestion[];
  editingId?: number;
}) {
  const otherQuestions = allQuestions.filter((q) => q.id !== editingId);

  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor="question-prompt"
          className="block text-xs font-medium text-[#475569] mb-1.5"
        >
          Question <span className="text-[#DC2626]" aria-hidden="true">*</span>
        </label>
        <input
          id="question-prompt"
          name="question"
          type="text"
          required
          maxLength={FIELD_LIMITS.questionPrompt.max}
          value={form.question}
          onChange={(e) => {
            onChange({ ...form, question: e.target.value });
            if (fieldErrors.question) clearFieldError("question");
          }}
          placeholder="e.g. Temperature above 39°C?"
          aria-invalid={Boolean(fieldErrors.question)}
          aria-describedby={
            fieldErrors.question ? "question-prompt-error" : undefined
          }
          className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
            fieldErrors.question
              ? "border-[#DC2626] focus:border-[#DC2626]"
              : "border-[#CBD5E1] focus:border-[#0F766E]"
          }`}
        />
        {fieldErrors.question && (
          <p
            id="question-prompt-error"
            role="alert"
            className="text-xs text-[#B91C1C] mt-1.5"
          >
            {fieldErrors.question}
          </p>
        )}
      </div>

      <AgeGroupSelector
        ageGroups={ageGroups}
        selected={form.ageGroupIds}
        onChange={(ids) => onChange({ ...form, ageGroupIds: ids })}
        label="Show this question to age groups"
      />

      {/* YES branch */}
      <BranchEditor
        branchLabel="YES"
        branchColor="emerald"
        branch={form.yesBranch}
        errors={{
          label: fieldErrors.yesLabel,
          target: fieldErrors.yesTarget,
          action: fieldErrors.yesAction,
        }}
        onClearError={(kind) => {
          if (kind === "label") clearFieldError("yesLabel");
          else if (kind === "target") clearFieldError("yesTarget");
          else clearFieldError("yesAction");
        }}
        ageGroups={ageGroups}
        otherQuestions={otherQuestions}
        onChange={(b) => onChange({ ...form, yesBranch: b })}
      />

      {/* NO branch */}
      <BranchEditor
        branchLabel="NO"
        branchColor="gray"
        branch={form.noBranch}
        errors={{
          label: fieldErrors.noLabel,
          target: fieldErrors.noTarget,
          action: fieldErrors.noAction,
        }}
        onClearError={(kind) => {
          if (kind === "label") clearFieldError("noLabel");
          else if (kind === "target") clearFieldError("noTarget");
          else clearFieldError("noAction");
        }}
        ageGroups={ageGroups}
        otherQuestions={otherQuestions}
        onChange={(b) => onChange({ ...form, noBranch: b })}
      />
    </div>
  );
}

/* ========== Single branch editor ========== */

function BranchEditor({
  branchLabel,
  branchColor,
  branch,
  errors,
  onClearError,
  ageGroups,
  otherQuestions,
  onChange,
}: {
  branchLabel: "YES" | "NO";
  branchColor: "emerald" | "gray";
  branch: BranchOutcome;
  errors: { label?: string; target?: string; action?: string };
  onClearError: (kind: "label" | "target" | "action") => void;
  ageGroups: AgeGroup[];
  otherQuestions: ClusterQuestion[];
  onChange: (b: BranchOutcome) => void;
}) {
  const isYes = branchColor === "emerald";
  const prefix = branchLabel.toLowerCase();
  const bgOuter = isYes ? "bg-[#F0FDF4]/60" : "bg-[#F8FAFC]";
  const borderOuter = isYes ? "border-[#BBF7D0]" : "border-[#E2E8F0]";
  const labelBg = isYes ? "bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]" : "bg-white text-[#475569] border border-[#E2E8F0]";
  const targetType = branch.target?.type ?? "result";

  const setTarget = (t: BranchTarget) => {
    onClearError("target");
    onChange({ ...branch, target: t, urgency: t.type === "result" ? t.urgency : branch.urgency });
  };

  return (
    <div className={`${bgOuter} rounded-xl p-4 border ${borderOuter}`}>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className={`${labelBg} px-2.5 py-0.5 rounded-md text-xs font-bold`}>
          {branchLabel} BRANCH
        </span>
        <span className="text-[#475569] text-xs">
          When the answer is {branchLabel === "YES" ? "Yes" : "No"}
        </span>
      </div>

      <div className="space-y-3.5">
        {/* Label */}
        <div>
          <label
            htmlFor={`branch-${prefix}-label`}
            className="block text-xs font-medium text-[#475569] mb-1"
          >
            Branch Label{" "}
            <span className="text-[#DC2626]" aria-hidden="true">*</span>
          </label>
          <input
            id={`branch-${prefix}-label`}
            name={`${prefix}_label`}
            type="text"
            required
            maxLength={FIELD_LIMITS.branchLabel.max}
            value={branch.label}
            onChange={(e) => {
              onChange({ ...branch, label: e.target.value });
              if (errors.label) onClearError("label");
            }}
            placeholder={isYes ? "e.g. High Fever" : "e.g. Low-Grade Fever"}
            aria-invalid={Boolean(errors.label)}
            aria-describedby={
              errors.label ? `branch-${prefix}-label-error` : undefined
            }
            className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
              errors.label
                ? "border-[#DC2626] focus:border-[#DC2626]"
                : "border-[#CBD5E1] focus:border-[#0F766E]"
            }`}
          />
          {errors.label && (
            <p
              id={`branch-${prefix}-label-error`}
              role="alert"
              className="text-xs text-[#B91C1C] mt-1.5"
            >
              {errors.label}
            </p>
          )}
        </div>

        {/* Target type selector */}
        <fieldset>
          <legend className="block text-xs font-medium text-[#475569] mb-1.5">
            Then go to...
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={targetType === "result"}
              onClick={() =>
                setTarget({
                  type: "result",
                  urgency: branch.urgency || "Non-Urgent",
                })
              }
              className={`flex items-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-lg border-2 transition-colors cursor-pointer ${
                targetType === "result"
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
              }`}
            >
              <Target className="w-4 h-4 shrink-0" aria-hidden="true" />
              <div className="text-left">
                <span className="block font-medium text-xs">Go to Result</span>
                <span className="block text-[11px] text-[#64748B]">End with urgency level</span>
              </div>
            </button>
            <button
              type="button"
              aria-pressed={targetType === "question"}
              onClick={() => {
                const first = otherQuestions[0];
                setTarget({
                  type: "question",
                  questionId: first?.id ?? 0,
                });
              }}
              className={`flex items-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-lg border-2 transition-colors cursor-pointer ${
                targetType === "question"
                  ? "border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
              }`}
            >
              <CornerDownRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              <div className="text-left">
                <span className="block font-medium text-xs">Go to Question</span>
                <span className="block text-[11px] text-[#64748B]">Continue to next question</span>
              </div>
            </button>
          </div>
        </fieldset>

        {/* Conditional: Result urgency picker */}
        {targetType === "result" && (
          <fieldset>
            <legend className="block text-xs font-medium text-[#475569] mb-1.5">
              Urgency Level
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {urgencyLevels.map((u) => {
                const cfg = urgencyConfig[u];
                const sel =
                  branch.target?.type === "result" &&
                  branch.target.urgency === u;
                return (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={sel}
                    onClick={() =>
                      setTarget({ type: "result", urgency: u })
                    }
                    className={`min-h-[44px] px-2 py-1.5 rounded-lg border transition-colors cursor-pointer text-xs font-medium ${
                      sel
                        ? `${cfg.bg} ${cfg.border} ${cfg.text}`
                        : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]"
                    }`}
                  >
                    {u}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {/* Conditional: Question selector */}
        {targetType === "question" && (
          <div>
            <label
              htmlFor={`branch-${prefix}-next-question`}
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Select Next Question{" "}
              <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            {otherQuestions.length === 0 ? (
              <div
                id={`branch-${prefix}-next-question`}
                tabIndex={-1}
                className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-3"
              >
                <p className="text-[#92400E] text-xs">
                  No other questions available in this category. Add more
                  questions first, or choose "Go to Result".
                </p>
              </div>
            ) : (
              <select
                id={`branch-${prefix}-next-question`}
                name={`${prefix}_next_question`}
                value={(() => {
                  const targetId =
                    branch.target?.type === "question"
                      ? branch.target.questionId
                      : null;
                  return targetId !== null &&
                    otherQuestions.some((oq) => oq.id === targetId)
                    ? String(targetId)
                    : "";
                })()}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  setTarget({
                    type: "question",
                    questionId:
                      Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0,
                  });
                }}
                aria-invalid={Boolean(errors.target)}
                aria-describedby={
                  errors.target ? `branch-${prefix}-target-error` : undefined
                }
                className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] cursor-pointer transition-colors ${
                  errors.target
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              >
                <option value="">Select next question...</option>
                {otherQuestions.map((oq, i) => (
                  <option key={oq.id} value={oq.id}>
                    Q{i + 1}: {oq.question}
                  </option>
                ))}
              </select>
            )}
            {errors.target && (
              <p
                id={`branch-${prefix}-target-error`}
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {errors.target}
              </p>
            )}
          </div>
        )}

        {/* Action / Instruction */}
        <div>
          <label
            htmlFor={`branch-${prefix}-action`}
            className="block text-xs font-medium text-[#475569] mb-1"
          >
            Action / Instruction{" "}
            {targetType === "result" ? (
              <span className="text-[#DC2626]" aria-hidden="true">*</span>
            ) : (
              <span className="text-[#64748B] font-normal">(optional)</span>
            )}
          </label>
          <textarea
            id={`branch-${prefix}-action`}
            name={`${prefix}_action`}
            required={targetType === "result"}
            maxLength={FIELD_LIMITS.branchAction.max}
            value={branch.action}
            onChange={(e) => {
              onChange({ ...branch, action: e.target.value });
              if (errors.action) onClearError("action");
            }}
            placeholder={
              targetType === "result"
                ? "Guidance shown when this outcome is reached..."
                : "Optional transition note..."
            }
            rows={2}
            aria-invalid={Boolean(errors.action)}
            aria-describedby={
              errors.action ? `branch-${prefix}-action-error` : undefined
            }
            className={`w-full px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] resize-y transition-colors ${
              errors.action
                ? "border-[#DC2626] focus:border-[#DC2626]"
                : "border-[#CBD5E1] focus:border-[#0F766E]"
            }`}
          />
          {errors.action && (
            <p
              id={`branch-${prefix}-action-error`}
              role="alert"
              className="text-xs text-[#B91C1C] mt-1.5"
            >
              {errors.action}
            </p>
          )}
        </div>

        {/* Age-based escalation (optional) */}
        <AgeEscalationEditor
          ageGroups={ageGroups}
          escalations={branch.ageEscalations ?? []}
          onChange={(esc) => onChange({ ...branch, ageEscalations: esc })}
        />
      </div>
    </div>
  );
}

/* ========== Age group multi-select (chips) ========== */

function AgeGroupSelector({
  ageGroups,
  selected,
  onChange,
  label,
}: {
  ageGroups: AgeGroup[];
  selected: number[];
  onChange: (ids: number[]) => void;
  label: string;
}) {
  const enabled = ageGroups.filter((g) => g.enabled);
  const toggle = (id: number) => {
    const set = new Set(selected ?? []);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onChange(Array.from(set));
  };
  const showsAll = !selected || selected.length === 0;

  return (
    <fieldset>
      <legend className="block text-xs font-medium text-[#475569] mb-1">
        {label}
      </legend>
      <p className="text-[#64748B] mb-2 text-xs">
        No age groups selected means this item is shown to <strong>all</strong> age groups.
      </p>
      {enabled.length === 0 ? (
        <p className="text-[#92400E] text-xs">
          No enabled age groups. Add one in Step 2 (Patient Context) first.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {enabled.map((g) => {
            const sel = (selected ?? []).includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={sel}
                onClick={() => toggle(g.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg border transition-colors cursor-pointer text-xs font-medium ${
                  sel
                    ? "bg-[#0F766E] text-white border-[#0F766E]"
                    : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#0F766E]"
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      )}
      {showsAll && (
        <p className="text-[#0F766E] mt-1.5 text-xs">
          Currently shown to all age groups.
        </p>
      )}
    </fieldset>
  );
}

/* ========== Age-based urgency escalation editor ========== */

function AgeEscalationEditor({
  ageGroups,
  escalations,
  onChange,
}: {
  ageGroups: AgeGroup[];
  escalations: AgeEscalation[];
  onChange: (esc: AgeEscalation[]) => void;
}) {
  const add = () =>
    onChange([...escalations, { ageGroupIds: [], urgency: "Emergency" }]);
  const update = (i: number, patch: Partial<AgeEscalation>) =>
    onChange(escalations.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const remove = (i: number) =>
    onChange(escalations.filter((_, j) => j !== i));

  return (
    <div className="rounded-lg border border-dashed border-[#CBD5E1] p-3">
      <p className="block text-[#0F172A] mb-1 text-xs font-semibold">
        Age-based escalation (optional)
      </p>
      <p className="text-[#64748B] mb-2.5 text-xs">
        Raise urgency for vulnerable age groups (e.g. fever in newborns).
        This only <strong>raises</strong> urgency and never lowers it.
      </p>

      {escalations.map((esc, i) => (
        <div key={i} className="bg-white rounded-lg border border-[#E2E8F0] p-3 mb-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[#475569] text-xs font-semibold">
              Escalation #{i + 1}
            </span>
            <button
              type="button"
              onClick={() => remove(i)}
              className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
              aria-label={`Remove escalation ${i + 1}`}
              title="Remove escalation"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <AgeGroupSelector
            ageGroups={ageGroups}
            selected={esc.ageGroupIds}
            onChange={(ids) => update(i, { ageGroupIds: ids })}
            label="For these age groups"
          />
          {esc.ageGroupIds.length === 0 && (
            <p className="text-[#92400E] mt-1.5 text-xs">
              Select at least one age group, otherwise this escalation has no effect.
            </p>
          )}
          <fieldset className="mt-3">
            <legend className="block text-[#475569] mb-1.5 text-xs font-medium">
              Raise urgency to
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {urgencyLevels.map((u) => {
                const cfg = urgencyConfig[u];
                const sel = esc.urgency === u;
                return (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={sel}
                    onClick={() => update(i, { urgency: u })}
                    className={`min-h-[44px] px-2 py-1.5 rounded-lg border transition-colors cursor-pointer text-xs font-medium ${
                      sel
                        ? `${cfg.bg} ${cfg.border} ${cfg.text}`
                        : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]"
                    }`}
                  >
                    {u}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      ))}

      <button
        type="button"
        onClick={add}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] rounded-lg hover:bg-[#CCFBF1]/60 transition-colors cursor-pointer text-xs font-medium"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add age escalation
      </button>
    </div>
  );
}
