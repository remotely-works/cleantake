export type ChatReference = {
  kind: "asset" | "annotation" | "version" | "scene" | "layer" | "transcript" | "agent";
  id: string;
  label: string;
  token: string;
  description?: string;
};
import type { MediaFile, Feedback } from "@/lib/product/types";
export type Selection = {
  id?: string;
  kind?: "scene" | "layer";
  duration?: number;
  track?: number;
  selector?: string;
  name: string;
  sceneId?: string;
  time?: number;
  start?: number;
  end?: number;
  box?: { x: number; y: number; width: number; height: number } | null;
};
export type Stroke = { points: { x: number; y: number }[]; color: string };
export type ViewSnapshot = {
  revision: string;
  time: number;
  elements: { id: string; tag: string; audio: boolean; text: string; box: Selection["box"] | null }[];
};
export type Entry = {
  id: string;
  at: string;
  role: string;
  runId?: string;
  mode?: "ask" | "edit";
  activity?: { id: string; label: string; state: "working" | "completed" | "failed"; details?: string };
  comparison?: { id: string; label: string; duration: number }[];
  text?: string;
  selection?: Selection;
  strokes?: Stroke[];
  recording?: string;
  recordingMedia?: MediaFile;
  visuals?: Feedback["visuals"];
  attachments?: MediaFile[];
  tags?: string[];
  anchor?: string;
  transcript?: string;
  reviewMoments?: Feedback["reviewMoments"];
  revision?: string;
  replyTo?: string;
  commentId?: string;
  resolved?: boolean;
  author?: string;
  question?: boolean;
  progress?: boolean;
  feedbackId?: string;
  references?: ChatReference[];
  viewContext?: ViewSnapshot & { sceneId?: string };
  options?: { id: string; label: string }[];
  conflicts?: { choiceId: string; text: string; reason: string }[];
  retryText?: string;
};
export type ElementInfo = Selection & {
  tag: string;
  sourceId?: string;
  start: number;
  duration: number;
  track: number;
  source?: string;
  mediaStart?: number;
  playbackRate?: number;
  text?: string;
};
export type Checkpoint = {
  id: string; at: string; label: string; signature?: string; runId?: string;
  duration?: number; width?: number; height?: number; engineVersion?: string; brief?: ProjectBrief;
};
export type Workflows = { revision: string | null; items: { name: string; instructions: string }[] };
export type TranscriptQuote = { id: string; text: string; start: number | null; end: number | null; sceneId?: string; sceneName?: string; source: string };
export type EditorState = {
  workflows?: Workflows;
  transcripts?: TranscriptQuote[];
  brief?: ProjectBrief;
  project: { id: string; name: string; engineVersion: string; folder?: { id: string; name: string } };
  siblings?: { id: string; name: string }[];
  preview: {
    revision?: string;
    duration?: number;
    width?: number;
    height?: number;
    scenes?: { id: string; name: string; start: number; duration: number }[];
    elements?: ElementInfo[];
    error?: string;
    subtitles?: { id: string; name: string; enabled: boolean; style: string }[];
  };
  run?: { id: string; status: string; text: string; error?: string };
  busy: boolean;
  messages: Entry[];
  checkpoints: Checkpoint[];
  current?: { id: string };
  assets: { path: string; name: string; type: string }[];
  export?: { at: string; checkpointId: string };
};

export type VersionTarget = {
  tag?: string;
  mediaStart?: number;
  playbackRate?: number;
  mediaSource?: string | null;
  kind: "composition" | "scene" | "layer" | "transcript";
  id: string;
  name: string;
  sceneId?: string;
  sceneName?: string;
  selector: string;
  start: number;
  duration: number;
  source?: { file: string; line: number };
};
export type VersionChange = {
  id: string;
  kind: VersionTarget["kind"] | "file";
  status: "added" | "removed" | "modified";
  name: string;
  sceneName?: string;
  before: VersionTarget | null;
  after: VersionTarget | null;
  properties: { property: string; label: string; before: string | null; after: string | null; source?: { file: string; line: number } }[];
};
export type VersionDiff = {
  beforeId: string | null;
  afterId: string;
  beforeDuration?: number;
  afterDuration?: number;
  summary: string;
  changes: VersionChange[];
  files: { file: string; status: VersionChange["status"]; binary: boolean; patch: string | null; truncated?: boolean }[];
};

export type ChoiceScope = { kind: "video" | "scene" | "layer"; id?: string; sourceId?: string; sceneId?: string; label?: string };
export type ProtectedChoice = {
  id: string;
  text: string;
  scope: ChoiceScope;
  property: "instruction" | "aspectRatio" | "text" | "mediaSource";
  value: string | { source: string; hash: string | null } | null;
};
export type ProjectBrief = { revision: string | null; text: string; choices: ProtectedChoice[] };
