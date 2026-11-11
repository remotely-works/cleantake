export type Point = { x: number; y: number };
export type Stroke = {
  id: string;
  color: string;
  width: number;
  points: Point[];
  startTimestamp?: number;
  endTimestamp?: number;
};
export type ReviewMoment = {
  recordingTime: number;
  videoTime: number;
  strokes: Stroke[];
};
export type Permission = {
  link: boolean;
  feedback: boolean;
  download: boolean;
  context: boolean;
  exclusive: boolean;
  members: string[];
};
export type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  permissions: Permission;
  deletedAt?: string;
};
export type Asset = {
  id: string;
  projectId?: string;
  name: string;
  folderId: string | null;
  versionIds: string[];
  createdAt: string;
  updatedAt: string;
  permissions: Permission;
  deletedAt?: string;
};
export type MediaFile = {
  key: string;
  name: string;
  mime: string;
  size: number;
  url: string;
};
export type Version = {
  id: string;
  assetId: string;
  name: string;
  file: MediaFile;
  deletedAt?: string;
  proxyFile?: MediaFile;
  thumbnail: string;
  duration: number;
  width: number;
  height: number;
  frameRate?: number;
  notes: string;
  workingFile?: MediaFile;
  createdAt: string;
  status: "uploading" | "ready" | "failed";
  sourceUrl?: string;
  review?: VersionReview;
  audioWaveform?: MediaFile;
};
export type ReviewStatus = "needs_review" | "changes_requested" | "approved";
export type VersionReview = {
  status: ReviewStatus;
  reviewerId: string | null;
  dueAt: string | null;
  history: {
    status: ReviewStatus;
    reviewerId: string | null;
    dueAt: string | null;
    actorId: string;
    at: string;
    note: string;
  }[];
};
export type InboxNotice = {
  id: string;
  memberId: string;
  versionId: string;
  feedbackId?: string;
  kind: "review" | "version" | "mention" | "reply" | "decision";
  text: string;
  createdAt: string;
  readAt: string | null;
};
export type ShareLink = {
  id: string;
  assetId: string;
  name: string;
  versionId: string | null;
  allowComments: boolean;
  allowDownload: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  passwordProtected: boolean;
  createdAt: string;
};
export type Feedback = {
  reviewMoments?: ReviewMoment[];
  postedByAgent?: boolean;
  id: string;
  versionId: string;
  body: string;
  transcript: string;
  anchor?: "time" | "range" | "general" | "image";
  segments?: { text: string; start: number; end: number }[];
  timestamp: number;
  endTimestamp?: number;
  tags: string[];
  replyTo: string | null;
  strokes: Stroke[];
  recording?: MediaFile;
  visuals?: {
    file: MediaFile;
    start: number;
    end: number;
    kind: "camera" | "screen";
  }[];
  waveform?: number[];
  recordingDuration?: number;
  attachments: MediaFile[];
  createdAt: string;
  updatedAt: string;
  authorId: string;
};
export type Label = {
  id: string;
  name: string;
  color: string;
  category: "Completed" | "In Progress" | "General";
  order: number;
};
export type Member = {
  id: string;
  name: string;
  email: string;
  role: "Admin" | "Editor" | "Reviewer";
  color: string;
  avatar?: string;
};
export type Team = {
  id: string;
  name: string;
  icon: string;
  originalDownloadDays: number;
  profileName: string;
  profileColor: string;
  defaultPermissions: Permission;
};
export type Activity = {
  id: string;
  type: "uploaded" | "version" | "feedback" | "reply" | "folder";
  assetId?: string;
  versionId?: string;
  feedbackId?: string;
  folderId?: string;
  authorId: string;
  createdAt: string;
};
export type WorkspaceState = {
  observedAt?: string;
  team: Team;
  folders: Folder[];
  assets: Asset[];
  versions: Version[];
  feedback: Feedback[];
  labels: Label[];
  members: Member[];
  activity: Activity[];
  inbox: InboxNotice[];
  shareLinks: ShareLink[];
};
export const defaultPermissions = (): Permission => ({
  link: true,
  feedback: true,
  download: false,
  context: false,
  exclusive: false,
  members: [],
});
export const timestamp = (seconds: number) =>
  `${Math.floor(Math.max(seconds || 0, 0) / 60)}:${Math.floor(
    Math.max(seconds || 0, 0) % 60,
  )
    .toString()
    .padStart(2, "0")}`;
export const bytes = (size: number) =>
  size > 1_000_000
    ? `${(size / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(size / 1000))} KB`;
export const identifier = () =>
  crypto.randomUUID().replaceAll("-", "").slice(0, 12);
