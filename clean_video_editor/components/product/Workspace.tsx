"use client";
import Link from "next/link";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createWorkspaceStore } from "@/lib/product/client-store";
import { transferFile } from "@/lib/product/upload";
import { useStoredString } from "@/lib/product/preferences";
import type { WorkspaceState } from "@/lib/product/types";
import {
  Context,
  Icon,
  IconButton,
  Menu,
  MenuItem,
  Pill,
  Modal,
  Avatar,
  copyText,
  type ProductContext,
} from "./ui";
import { Library, ActivityFeed } from "./library";
import { Review } from "./review";
import { SettingsDialog, ShareDialog } from "./settings";
import { ReviewInbox } from "./review-workflow";
import { AppNavigation } from "../AppNavigation";
import type { BriefTemplate } from "../editor/types";
import "../editor/editor.css";

export function Workspace({
  initial,
  path,
  templates = [],
}: {
  initial: WorkspaceState;
  path: string;
  templates?: BriefTemplate[];
}) {
  const [store] = useState(() => createWorkspaceStore(initial));
  const data = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const router = useRouter();
  const search = useSearchParams();
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [storedPins, setStoredPins] = useStoredString("flask-pins", "[]");
  const pins: string[] = JSON.parse(storedPins);
  const [sidebar, setSidebar] = useState(false);
  const [importing, setImporting] = useState<{
    folderId?: string;
    versionOf?: string;
  } | null>(null);
  const [url, setUrl] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    name: string;
    percent: number;
  } | null>(null);
  const [share, setShare] = useState<{
    id: string;
    kind: "assets" | "folders";
  } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<{ folderId?: string; versionOf?: string }>({});
  const transfer = useRef<XMLHttpRequest | null>(null);
  const transferId = useRef<string | null>(null);
  const notify = (text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 3500);
  };
  const navigate = (to: string) => {
    router.push(to);
    setSearchOpen(false);
  };
  const context: ProductContext = {
    data,
    store,
    navigate,
    notify,
    upload,
    openUpload,
    openImport: (folderId, versionOf) => {
      setImporting({ folderId, versionOf });
      setUrl("");
    },
    openSearch: () => setSearchOpen(true),
    openSettings: (tab) => navigate(`${path}?settings=${tab}`),
  };
  function openUpload(folderId?: string, versionOf?: string) {
    uploadTarget.current = { folderId, versionOf };
    input.current?.click();
  }
  async function upload(
    files: FileList | File[],
    folderId?: string,
    versionOf?: string,
  ) {
    try {
      for (const file of Array.from(files)) {
        const result = await transferFile(file, store, {
          folderId,
          versionOf,
          progress: (percent) =>
            setUploadProgress({ name: file.name, percent }),
          created: (id) => navigate(`/a/${id}`),
          handle: (xhr, id) => {
            transfer.current = xhr;
            transferId.current = id;
          },
        });
        await store.refresh();
        navigate(`/a/${result.asset.id}`);
        notify(versionOf ? "Version Added" : "Upload Complete");
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Upload failed");
    } finally {
      transfer.current = null;
      setUploadProgress(null);
      if (input.current) input.current.value = "";
    }
  }
  async function createFolder(parentId?: string) {
    try {
      const folder = await store.mutate<{ id: string }>("folders", "POST", {
        name: "New Folder",
        parentId,
      });
      navigate(`/f/${folder.id}`);
      notify("Folder Created");
    } catch (error) {
      notify(String(error));
    }
  }
  const lifecycle = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      clearTimeout(noticeTimer.current);
    };
  }, []);
  const q = query.toLowerCase().trim();
  const results = [
    ...data.assets
      .filter((v) => !v.deletedAt && (!q || v.name.toLowerCase().includes(q)))
      .map((v) => ({
        id: v.id,
        label: v.name,
        path: `/a/${v.id}`,
        kind: "Asset",
      })),
    ...data.folders
      .filter((v) => !v.deletedAt && (!q || v.name.toLowerCase().includes(q)))
      .map((v) => ({
        id: v.id,
        label: v.name,
        path: `/f/${v.id}`,
        kind: "Folder",
      })),
    ...data.feedback
      .filter((v) => q && v.body.toLowerCase().includes(q))
      .map((v) => ({
        id: v.id,
        label: v.body,
        path: `/a/${v.versionId}?pin=1&comment=${v.id}`,
        kind: "Feedback",
      })),
  ];
  const settings = search.get("settings");
  const isReview = path.startsWith("/a/");
  const folderId = path.startsWith("/f/") ? path.split("/")[2] : undefined;
  return (
    <Context value={context}>
      <div className="app-navigation-layout">
      <AppNavigation active={path === "/home" ? "home" : "assets"} actions={<>
        <button aria-label="Upload media" data-nav-label="Upload media" data-nav-description="Add a video, image, or audio file from your device." onClick={() => openUpload(folderId)}><Icon name="Upload" size={20} /></button>
        <button aria-label="Settings" data-nav-label="Settings" data-nav-description="Manage your workspace, profile, and preferences." onClick={() => context.openSettings("general")}><Icon name="Settings" size={20} /></button>
      </>}>
        <div className="app-navigation-context">
          <button aria-label="Search assets" data-nav-label="Search" data-nav-description="Find assets, folders, and feedback." onClick={() => setSearchOpen(true)}><Icon name="Search" size={20} /></button>
          <button aria-label="Workspace menu" data-nav-label="Workspace menu" data-nav-description="Open recent assets, updates, and workspace options." aria-pressed={sidebar} onClick={() => setSidebar(!sidebar)}><Icon name="PanelLeft" size={20} /></button>
        </div>
      </AppNavigation>
      <div
        className="workspace"
        ref={lifecycle}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files"))
            event.preventDefault();
        }}
        onDrop={(event) => {
          if (search.get("review") !== "1" && event.dataTransfer.files.length) {
            event.preventDefault();
            void upload(event.dataTransfer.files, folderId);
          }
        }}
      >
        <input
          ref={input}
          type="file"
          multiple
          accept="video/*,image/*,audio/*"
          hidden
          aria-label="Upload files"
          onChange={(event) => {
            if (event.target.files)
              void upload(
                event.target.files,
                uploadTarget.current.folderId,
                uploadTarget.current.versionOf,
              );
          }}
        />
        {sidebar && (
          <aside className="sidebar">
            <div className="sidebar-logo">
              <Link className="wordmark clean-video-wordmark" href="/home">
                clean_video
              </Link>
              <IconButton
                icon="Search"
                label="Search"
                onClick={() => setSearchOpen(true)}
              />
            </div>
            <Menu
              label={
                <>
                  <span className="team-icon">{data.team.icon}</span>
                  <span>{data.team.name}</span>
                  <Icon name="ChevronDown" size={14} />
                </>
              }
              className="team-menu"
            >
              <MenuItem
                icon="Settings"
                onClick={() => context.openSettings("general")}
              >
                Team Settings
              </MenuItem>
              <MenuItem
                icon="Users"
                onClick={() => context.openSettings("members")}
              >
                Members
              </MenuItem>
              <MenuItem
                icon="Palette"
                onClick={() => context.openSettings("labels")}
              >
                Labels
              </MenuItem>
            </Menu>
            <div className="sidebar-nav">
              <Menu
                label={
                  <>
                    <Icon name="Plus" />
                    <span>New</span>
                  </>
                }
                className="new-sidebar"
              >
                <MenuItem icon="Upload" onClick={() => openUpload(folderId)}>
                  From Device
                </MenuItem>
                <MenuItem
                  icon="Folder"
                  onClick={() => context.openImport(folderId)}
                >
                  Drive / Link
                </MenuItem>
                <MenuItem
                  icon="Sparkles"
                  onClick={() => context.openSettings("agents")}
                >
                  Let Your Agent Upload
                </MenuItem>
                <div className="separator" />
                <MenuItem
                  icon="Folder"
                  onClick={() => void createFolder(folderId)}
                >
                  Folder
                </MenuItem>
              </Menu>
              <button
                className={path === "/assets" ? "selected" : ""}
                onClick={() => navigate("/assets")}
              >
                <Icon name="FileArchive" />
                <span>Assets</span>
              </button>
              <button
                className={path === "/inbox" ? "selected" : ""}
                onClick={() => navigate("/inbox")}
              >
                <Icon name="MessageSquare" />
                <span>Updates</span>
              </button>
            </div>
            <div className="sidebar-recent">
              <div className="separator" />
              {data.assets
                .filter((v) => !v.deletedAt)
                .sort(
                  (a, b) =>
                    Number(pins.includes(b.id)) - Number(pins.includes(a.id)),
                )
                .slice(0, 7)
                .map((asset) => {
                  const version = data.versions.find(
                    (v) => v.id === asset.versionIds[0],
                  );
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      key={asset.id}
                      className={path === `/a/${asset.id}` ? "current" : ""}
                      onClick={() => navigate(`/a/${asset.id}`)}
                    >
                      {version?.thumbnail ? (
                        <img src={version.thumbnail} alt="" />
                      ) : (
                        <Icon name="Video" />
                      )}
                      <span>{asset.name}</span>
                      <IconButton
                        icon="Pin"
                        label={pins.includes(asset.id) ? "Unpin" : "Pin"}
                        active={pins.includes(asset.id)}
                        onClick={() => {
                          const next = pins.includes(asset.id)
                            ? pins.filter((id) => id !== asset.id)
                            : [...pins, asset.id];
                          setStoredPins(JSON.stringify(next));
                          notify(
                            pins.includes(asset.id) ? "Unpinned" : "Pinned",
                          );
                        }}
                      />
                    </div>
                  );
                })}
            </div>
            <div className="sidebar-bottom">
              <button onClick={() => context.openSettings("agents")}>
                <Icon name="Sparkles" />
                <span>Connect Agent</span>
              </button>
              <div className="sidebar-profile">
                <Menu
                  label={
                    <>
                      <Avatar name={data.team.profileName} />
                      <span>{data.team.profileName.split(" ")[0]}</span>
                    </>
                  }
                >
                  <div className="menu-caption">
                    {data.team.profileName}
                    <small>johndoebonell@gmail.com</small>
                  </div>
                  <MenuItem
                    icon="MessageSquare"
                    onClick={() => window.open("/about", "_blank")}
                  >
                    Feedback and Help
                  </MenuItem>
                  <MenuItem
                    icon="Settings"
                    onClick={() => context.openSettings("profile")}
                  >
                    Settings
                  </MenuItem>
                </Menu>
                <IconButton
                  icon="Settings"
                  label="Settings"
                  onClick={() => context.openSettings("general")}
                />
              </div>
            </div>
          </aside>
        )}
        <main className={`app-panel ${isReview ? "review-panel" : ""}`}>
          {isReview ? (
            <Review
              path={path}
              showSidebar={() => setSidebar((value) => !value)}
              sidebar={sidebar}
              share={(id) => setShare({ id, kind: "assets" })}
            />
          ) : path === "/inbox" ? (
            <ReviewInbox />
          ) : path === "/home" ? (
            <div className="home-workspace dot-field">
              <div className="home-toolbar">
                <Pill onClick={() => openUpload()}>
                  <Icon name="Plus" />
                  New
                </Pill>
              </div>
              <div className="home-upload">
                <h2>Add a video to get started</h2>
                <div>
                  <Pill primary onClick={() => openUpload()}>
                    <Icon name="Upload" />
                    Upload
                  </Pill>
                  <Pill onClick={() => context.openImport()}>
                    <Icon name="Folder" />
                    Drive
                  </Pill>
                  <Pill onClick={() => context.openSettings("agents")}>
                    <Icon name="Sparkles" />
                    Let Agent Upload
                  </Pill>
                </div>
                <p>
                  Drop a video, image or audio file anywhere to start a review.
                </p>
              </div>
            </div>
          ) : (
            <Library
              templates={path === "/assets" ? templates : []}
              folderId={folderId}
              activity={path === "/activity"}
              createFolder={createFolder}
              share={(id, kind = "assets") => setShare({ id, kind })}
            />
          )}
        </main>
        <div
          className="workspace-drop"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            if (event.dataTransfer.files.length)
              void upload(event.dataTransfer.files, folderId);
          }}
        />
        {settings && (
          <SettingsDialog tab={settings} onClose={() => navigate(path)} />
        )}
        {share && <ShareDialog {...share} onClose={() => setShare(null)} />}
        {searchOpen && (
          <Modal title="Search" onClose={() => setSearchOpen(false)}>
            <div className="search-field">
              <Icon name="Search" />
              <input
                autoFocus
                aria-label="Search workspace"
                placeholder="Search..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <kbd>ESC</kbd>
            </div>
            <div className="search-results">
              {results.slice(0, 20).map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  onClick={() => navigate(item.path)}
                >
                  <Icon
                    name={
                      item.kind === "Folder"
                        ? "Folder"
                        : item.kind === "Feedback"
                          ? "MessageSquare"
                          : "Video"
                    }
                  />
                  <span>{item.label}</span>
                  <small>{item.kind}</small>
                </button>
              ))}
              {!results.length && <p className="empty">No results found</p>}
            </div>
          </Modal>
        )}
        {importing && (
          <Modal
            title="Import from Drive or link"
            onClose={() => setImporting(null)}
          >
            <div className="modal-body">
              <p>
                Paste a public Google Drive file link, YouTube link, or a direct
                video or image URL.
              </p>
              <input
                aria-label="Import URL"
                autoFocus
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://"
              />
              <Pill
                primary
                disabled={!url || importBusy}
                onClick={async () => {
                  setImportBusy(true);
                  try {
                    const result = await store.mutate<{
                      asset: { id: string };
                    }>("import", "POST", { url, ...importing });
                    setImporting(null);
                    navigate(`/a/${result.asset.id}`);
                    notify("Video Imported");
                  } catch (error) {
                    notify(
                      error instanceof Error ? error.message : "Import failed",
                    );
                  } finally {
                    setImportBusy(false);
                  }
                }}
              >
                {importBusy ? (
                  <Icon name="LoaderCircle" />
                ) : (
                  <Icon name="ArrowRight" />
                )}
                {importBusy ? "Importing..." : "Import"}
              </Pill>
            </div>
          </Modal>
        )}
        {uploadProgress && (
          <div className="upload-toast">
            <Icon name="Upload" />
            <div>
              <strong>{uploadProgress.name}</strong>
              <progress value={uploadProgress.percent} max={100} />
              <small>
                {uploadProgress.percent === 100
                  ? "Processing..."
                  : `${uploadProgress.percent}% uploaded`}
              </small>
            </div>
            <IconButton
              icon="X"
              label="Cancel upload"
              onClick={() => {
                transfer.current?.abort();
                if (transferId.current)
                  void store.mutate(`uploads/${transferId.current}`, "DELETE");
              }}
            />
          </div>
        )}
        {notice && (
          <div role="status" className="toast">
            <Icon name="Check" />
            {notice}
            <IconButton
              icon="X"
              label="Close notification"
              onClick={() => setNotice("")}
            />
          </div>
        )}
      </div>
      </div>
    </Context>
  );
}
