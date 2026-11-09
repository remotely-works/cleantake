import { defaultPermissions, type WorkspaceState } from "./types";

export function seedState(): Omit<WorkspaceState, "observedAt"> {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 3600_000).toISOString();
  const permissions = defaultPermissions();
  return {
    inbox: [],
    shareLinks: [],
    team: {
      id: "team",
      name: "mega-upload",
      icon: "MU",
      originalDownloadDays: 14,
      profileName: "John Doe",
      profileColor: "#b09acf",
      defaultPermissions: permissions,
    },
    members: [
      {
        id: "john",
        name: "John Doe",
        email: "johndoebonell@gmail.com",
        role: "Admin",
        color: "#b09acf",
      },
    ],
    folders: [
      {
        id: "syMcm",
        name: "REA walkthrough - 2026-11-08",
        parentId: null,
        createdAt: now,
        permissions,
      },
    ],
    assets: [
      {
        id: "rEBLB",
        name: "REA e2e - Gesture demo",
        folderId: null,
        versionIds: ["ByTuZ", "qM4ku"],
        createdAt: earlier,
        updatedAt: now,
        permissions,
      },
    ],
    versions: [
      {
        id: "qM4ku",
        assetId: "rEBLB",
        name: "Gesture demo",
        file: {
          key: "demo/gesture.mp4",
          name: "wVEeuXncRJ6bx6NN.mp4",
          mime: "video/mp4",
          size: 1441466,
          url: "/demo/gesture.mp4",
        },
        thumbnail: "/demo/gesture.jpg",
        duration: 21.6,
        width: 2160,
        height: 2160,
        notes:
          "REA walkthrough. Source: Downloads/wVEeuXncRJ6bx6NN.mp4. Verify playback, timestamped comments, reply threads and Done labels.",
        createdAt: earlier,
        status: "ready",
      },
      {
        id: "ByTuZ",
        assetId: "rEBLB",
        name: "ssstwitter.com_1794147533592",
        file: {
          key: "demo/review.mp4",
          name: "ssstwitter.com_1794147533592.mp4",
          mime: "video/mp4",
          size: 14985981,
          url: "/demo/review.mp4",
        },
        thumbnail: "/demo/review.jpg",
        duration: 138.56,
        width: 1440,
        height: 720,
        notes: "",
        createdAt: now,
        status: "ready",
      },
    ],
    feedback: [
      {
        id: "19089185-6540-412e-98d6-4d91777e05f4",
        versionId: "qM4ku",
        body: "REA end-to-end test: review the easing and snap-back around this moment. Test feedback for product mapping.",
        transcript: "",
        timestamp: 16,
        tags: ["done"],
        replyTo: null,
        strokes: [],
        attachments: [],
        createdAt: earlier,
        updatedAt: earlier,
        authorId: "john",
      },
      {
        id: "reply-demo",
        versionId: "qM4ku",
        body: "Verified playback and timestamp anchoring. This thread is part of the REA product walkthrough.",
        transcript: "",
        timestamp: 16,
        tags: [],
        replyTo: "19089185-6540-412e-98d6-4d91777e05f4",
        strokes: [],
        attachments: [],
        createdAt: now,
        updatedAt: now,
        authorId: "john",
      },
    ],
    labels: [
      {
        id: "done",
        name: "Done",
        color: "#7dbd8c",
        category: "Completed",
        order: 0,
      },
      ...["Edit", "Graphics", "Important", "Music", "SFX"].map((name, i) => ({
        id: name.toLowerCase(),
        name,
        color: ["#90adfa", "#bd96ed", "#f7af73", "#e995bc", "#e9d37d"][i],
        category: "General" as const,
        order: i,
      })),
    ],
    activity: [
      {
        id: "activity-demo-upload",
        type: "uploaded",
        assetId: "rEBLB",
        versionId: "qM4ku",
        authorId: "john",
        createdAt: earlier,
      },
      {
        id: "activity-demo-feedback",
        type: "feedback",
        assetId: "rEBLB",
        versionId: "qM4ku",
        feedbackId: "19089185-6540-412e-98d6-4d91777e05f4",
        authorId: "john",
        createdAt: earlier,
      },
      {
        id: "activity-demo-version",
        type: "version",
        assetId: "rEBLB",
        versionId: "ByTuZ",
        authorId: "john",
        createdAt: now,
      },
    ],
  };
}
