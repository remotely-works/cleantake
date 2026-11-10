import { get, list, ProductError, save } from "./repository";
import {
  identifier,
  type Feedback,
  type InboxNotice,
  type Member,
} from "./types";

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
