import { get, list, ProductError, save, saveAll } from "./repository";
import {
  identifier,
  type Feedback,
  type InboxNotice,
  type Member,
  type ReviewStatus,
  type Version,
  type VersionReview,
} from "./types";

export const emptyReview = (): VersionReview => ({
  status: "needs_review",
  reviewerId: null,
  dueAt: null,
  history: [],
});

export function notice(
  memberId: string,
  versionId: string,
  kind: InboxNotice["kind"],
  text: string,
  feedbackId?: string,
): InboxNotice {
  return {
    id: identifier(),
    memberId,
    versionId,
    feedbackId,
    kind,
    text,
    createdAt: new Date().toISOString(),
    readAt: null,
  };
}

export async function actorId(request: Request) {
  const id = request.headers.get("x-flask-member") || "john";
  await get<Member>("members", id);
  return id;
}

export async function updateReview(
  versionId: string,
  input: Record<string, unknown>,
  actor: string,
) {
  const member = await get<Member>("members", actor);
  const version = await get<Version>("versions", versionId);
  if (version.deletedAt) throw new ProductError("Version not found", 404);
  const current = version.review || emptyReview();
  const assigning = "reviewerId" in input || "dueAt" in input;
  if (assigning && member.role === "Reviewer")
    throw new ProductError("Only editors can assign reviews", 403);
  const reviewerId =
    "reviewerId" in input
      ? input.reviewerId
        ? String(input.reviewerId)
        : null
      : current.reviewerId;
  if (reviewerId) await get<Member>("members", reviewerId);
  const dueAt =
    "dueAt" in input
      ? input.dueAt
        ? String(input.dueAt)
        : null
      : current.dueAt;
  if (dueAt && !Number.isFinite(Date.parse(dueAt)))
    throw new ProductError("Choose a valid review deadline");
  const status = (input.status ??
    (assigning ? "needs_review" : current.status)) as ReviewStatus;
  if (!["needs_review", "changes_requested", "approved"].includes(status))
    throw new ProductError("Invalid review status");
  if (
    status !== "needs_review" &&
    actor !== reviewerId &&
    member.role !== "Admin"
  )
    throw new ProductError("Only the assigned reviewer can decide", 403);
  if (status !== "needs_review" && version.status !== "ready")
    throw new ProductError("Wait for the version to finish uploading", 409);
  const at = new Date().toISOString();
  const review: VersionReview = {
    status,
    reviewerId,
    dueAt,
    history: [
      ...current.history,
      {
        status,
        reviewerId,
        dueAt,
        actorId: actor,
        at,
        note: String(input.note || "").slice(0, 4000),
      },
    ],
  };
  const next = { ...version, review };
  const notifications: InboxNotice[] = [];
  if (reviewerId && status === "needs_review")
    notifications.push(
      notice(
        reviewerId,
        versionId,
        "review",
        `${version.name} needs your review`,
      ),
    );
  if (status !== "needs_review") {
    for (const editor of (await list<Member>("members")).filter(
      (value) => value.role !== "Reviewer" && value.id !== actor,
    ))
      notifications.push(
        notice(
          editor.id,
          versionId,
          "decision",
          `${version.name}: ${status.replaceAll("_", " ")}`,
        ),
      );
  }
  await saveAll([
    { kind: "versions", value: next },
    ...notifications.map((value) => ({ kind: "inbox" as const, value })),
  ]);
  return next;
}

export async function feedbackNotices(feedback: Feedback, parent?: Feedback) {
  const members = await list<Member>("members");
  const mentioned = members.filter((member) =>
    [member.name, member.name.replaceAll(" ", "_"), member.id].some((value) =>
      new RegExp(
        `(^|\\W)@${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|\\W)`,
      ).test(feedback.body),
    ),
  );
  const recipients = new Map(
    mentioned.map((member) => [member.id, "mention" as InboxNotice["kind"]]),
  );
  if (parent) recipients.set(parent.authorId, "reply");
  recipients.delete(feedback.authorId);
  return [...recipients]
    .filter(([id]) => members.some((member) => member.id === id))
    .map(([id, kind]) =>
      notice(
        id,
        feedback.versionId,
        kind,
        kind === "reply"
          ? "A reply to your feedback"
          : "You were mentioned in feedback",
        feedback.id,
      ),
    );
}

export async function markNotice(id: string, memberId: string, read: boolean) {
  const item = await get<InboxNotice>("inbox", id);
  if (item.memberId !== memberId)
    throw new ProductError("This notification belongs to another member", 403);
  return save("inbox", {
    ...item,
    readAt: read ? new Date().toISOString() : null,
  });
}
