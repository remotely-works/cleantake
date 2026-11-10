"use client";
import { useStoredString } from "@/lib/product/preferences";
import { useState } from "react";
import { TemplateLibrary } from "../editor/TemplateLibrary";
import type { BriefTemplate } from "../editor/types";
import { useSearchParams } from "next/navigation";
import {
  useProduct,
  Icon,
  IconButton,
  Menu,
  MenuItem,
  Pill,
  EditableName,
  Avatar,
  ago,
  copyText,
  Modal,
} from "./ui";
import {
  timestamp,
  type Asset,
  type Folder,
  type Version,
} from "@/lib/product/types";

type Item = {
  id: string;
  name: string;
  kind: "asset" | "folder";
  createdAt: string;
  updatedAt: string;
  thumbnail: string;
  mime: string;
  duration: number;
  versions: number;
  value: Asset | Folder;
};
export function Library({
  folderId,
  templates = [],
  activity,
  createFolder,
  share,
}: {
  folderId?: string;
  templates?: BriefTemplate[];
  activity: boolean;
  createFolder: (id?: string) => Promise<void>;
  share: (id: string, kind?: "assets" | "folders") => void;
}) {
  const {
    data,
    store,
    navigate,
    notify,
    openUpload,
    openImport,
    openSettings,
  } = useProduct();
  const guest = useSearchParams().get("review") === "1";
  const folder = data.folders.find((v) => v.id === folderId && !v.deletedAt);
  const [view, setView] = useStoredString("flask-view", "list");
  const [sort, setSort] = useState("Activity");
  const [group, setGroup] = useState("Latest Activity");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [move, setMove] = useState(false);
  const [tab, setTab] = useState(activity ? "Activity" : "Assets");
  const items: Item[] = [
    ...data.folders
      .filter((v) => !v.deletedAt && v.parentId === (folderId || null))
      .map((v) => ({
        id: v.id,
        name: v.name,
        kind: "folder" as const,
        createdAt: v.createdAt,
        updatedAt: v.createdAt,
        thumbnail: "",
        mime: "",
        duration: 0,
        versions: 0,
        value: v,
      })),
    ...data.assets
      .filter((v) => !v.deletedAt && v.folderId === (folderId || null))
      .map((v) => {
        const version = data.versions.find(
          (version) => version.id === v.versionIds[0],
        );
        return {
          id: v.id,
          name: v.name,
          kind: "asset" as const,
          createdAt: v.createdAt,
          updatedAt: v.updatedAt,
          thumbnail: version?.thumbnail || "",
          mime: version?.file.mime || "",
          duration: version?.duration || 0,
          versions: v.versionIds.length,
          value: v,
        };
      }),
  ]
    .filter(
      (v) =>
        filter === "All" ||
        (filter === "Folders"
          ? v.kind === "folder"
          : v.kind === "asset" &&
            v.mime.startsWith(
              filter === "Images"
                ? "image/"
                : filter === "Audio"
                  ? "audio/"
                  : "video/",
            )),
    )
    .sort((a, b) =>
      sort === "A–Z"
        ? a.name.localeCompare(b.name)
        : sort === "Z–A"
          ? b.name.localeCompare(a.name)
          : sort === "Last Created"
            ? b.createdAt.localeCompare(a.createdAt)
            : b.updatedAt.localeCompare(a.updatedAt),
    );
  const groups = items.reduce<Record<string, Item[]>>((all, item) => {
    const key =
      group === "Type"
        ? item.kind === "folder"
          ? "Folders"
          : item.mime.startsWith("audio/")
            ? "Audio"
            : item.mime.startsWith("image/")
              ? "Images"
              : "Videos"
        : group === "Creator"
          ? "John Doe"
          : new Date(item.updatedAt).toDateString() ===
              new Date().toDateString()
            ? "Today"
            : new Date(item.updatedAt).toDateString() ===
                new Date(
                  new Date().setDate(new Date().getDate() - 1),
                ).toDateString()
              ? "Yesterday"
              : new Date(item.updatedAt).toLocaleDateString(undefined, {
                  month: "long",
                  day: "numeric",
                });
    (all[key] ||= []).push(item);
    return all;
  }, {});
  async function mutate(
    path: string,
    method: string,
    body?: unknown,
    message?: string,
  ) {
    try {
      await store.mutate(path, method, body);
      if (message) notify(message);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save");
    }
  }
  const path = (item: Item) =>
    `/${item.kind === "folder" ? "f" : "a"}/${item.id}${guest ? "?review=1" : ""}`;
  async function drop(event: React.DragEvent, target: string | null) {
    event.preventDefault();
    event.stopPropagation();
    if (guest) return;
    const raw = event.dataTransfer.getData("application/flask-items");
    if (!raw) {
      if (event.dataTransfer.files.length)
        await uploadDroppedFiles(event.dataTransfer.files, target || undefined);
      return;
    }
    try {
      const moved = JSON.parse(raw) as { id: string; kind: string }[];
      for (const item of moved)
        await mutate(
          `${item.kind === "folder" ? "folders" : "assets"}/${item.id}`,
          "PATCH",
          item.kind === "folder" ? { parentId: target } : { folderId: target },
        );
      notify("Items Moved");
      setSelected([]);
    } catch (error) {
      notify(String(error));
    }
  }
  const uploadDroppedFiles = useProduct().upload;
  function select(event: React.MouseEvent, item: Item, index: number) {
    event.stopPropagation();
    if (event.shiftKey && selected.length) {
      const from = items.findIndex(
        (v) => v.id === selected[selected.length - 1],
      );
      setSelected(
        items
          .slice(Math.min(from, index), Math.max(from, index) + 1)
          .map((v) => v.id),
      );
    } else
      setSelected((current) =>
        current.includes(item.id)
          ? current.filter((id) => id !== item.id)
          : [...current, item.id],
      );
  }
  const options = (item: Item) => (
    <Menu
      label=""
      title={`${item.kind === "folder" ? "Folder" : "Asset"} Options`}
    >
      <MenuItem
        icon="Link"
        onClick={() => void copyText(location.origin + path(item), notify)}
      >
        Copy Link
      </MenuItem>
      <MenuItem
        icon="Users"
        onClick={() =>
          share(item.id, item.kind === "folder" ? "folders" : "assets")
        }
      >
        Permissions
      </MenuItem>
      <MenuItem
        icon="Pencil"
        onClick={() => {
          const name = prompt("Rename", item.name);
          if (name)
            void mutate(
              `${item.kind === "folder" ? "folders" : "assets"}/${item.id}`,
              "PATCH",
              { name },
              "Renamed",
            );
        }}
      >
        Rename
      </MenuItem>
      <MenuItem
        icon="Move"
        onClick={() => {
          setSelected([item.id]);
          setMove(true);
        }}
      >
        Move To
      </MenuItem>
      {item.kind === "asset" && (
        <MenuItem
          icon="Copy"
          onClick={() => navigate(path(item) + "?versions=1")}
        >
          Versions
        </MenuItem>
      )}
      {item.kind === "asset" && (
        <MenuItem
          icon="Download"
          onClick={() =>
            download(
              data.versions.find(
                (v) => v.id === (item.value as Asset).versionIds[0],
              ),
            )
          }
        >
          Download
        </MenuItem>
      )}
      <div className="separator" />
      <MenuItem
        icon="Trash2"
        danger
        onClick={() =>
          void mutate(
            `${item.kind === "folder" ? "folders" : "assets"}/${item.id}`,
            "DELETE",
            undefined,
            "Deleted",
          )
        }
      >
        Delete {item.kind === "folder" ? "Folder" : "Asset"}
      </MenuItem>
    </Menu>
  );
  const newMenu = (
    <Menu
      label={
        <>
          <Icon name="Plus" />
          New
        </>
      }
      className="pill-menu"
    >
      <MenuItem icon="Upload" onClick={() => openUpload(folderId)}>
        From Device
      </MenuItem>
      <MenuItem icon="Folder" onClick={() => openImport(folderId)}>
        Drive / Link
      </MenuItem>
      <MenuItem icon="Sparkles" onClick={() => openSettings("agents")}>
        Let Your Agent Upload
      </MenuItem>
      <div className="separator" />
      <MenuItem icon="Folder" onClick={() => void createFolder(folderId)}>
        Folder
      </MenuItem>
    </Menu>
  );
  if (folderId && !folder)
    return (
      <div className="not-found">
        <h1>Folder Not Found</h1>
        <Pill onClick={() => navigate("/assets")}>Go to Assets</Pill>
      </div>
    );
  if (guest && folder && !folder.permissions.link)
    return (
      <div className="not-found">
        <h1>This link is private</h1>
        <p>The owner hasn’t enabled access to this folder.</p>
      </div>
    );
  return (
    <div
      className="library"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => void drop(event, folderId || null)}
    >
      <header className="page-header">
        <div className="breadcrumbs">
          {folder ? (
            <>
              <button
                onClick={() =>
                  navigate(
                    folder.parentId ? `/f/${folder.parentId}` : "/assets",
                  )
                }
              >
                <Icon name="Folder" />
                Assets
              </button>
              <Icon name="ChevronRight" size={14} />
              {guest ? (
                <span>{folder.name}</span>
              ) : (
                <EditableName
                  label="Folder Name"
                  value={folder.name}
                  onSave={(name) =>
                    void mutate(
                      `folders/${folder.id}`,
                      "PATCH",
                      { name },
                      "Folder Renamed",
                    )
                  }
                />
              )}
              {!guest && (
                <Menu label="" title="Folder Options">
                  <MenuItem
                    icon="Link"
                    onClick={() => void copyText(location.href, notify)}
                  >
                    Copy Link to Folder
                  </MenuItem>
                  <MenuItem
                    icon="Users"
                    onClick={() => share(folder.id, "folders")}
                  >
                    Permissions
                  </MenuItem>
                  <MenuItem
                    icon="Trash2"
                    danger
                    onClick={() =>
                      void mutate(
                        `folders/${folder.id}`,
                        "DELETE",
                        undefined,
                        "Folder Deleted",
                      ).then(() => navigate("/assets"))
                    }
                  >
                    Delete Folder
                  </MenuItem>
                </Menu>
              )}
            </>
          ) : (
            <>
              <Icon name="FileArchive" size={21} />
              <span>Assets</span>
            </>
          )}
        </div>
        <div className="header-actions">
          {folder && !guest && (
            <>
              <IconButton
                icon="Link"
                label="Copy Link to Folder"
                onClick={() => void copyText(location.href, notify)}
              />
              <Pill onClick={() => share(folder.id, "folders")}>
                Share
                <Icon name="ChevronDown" size={13} />
              </Pill>
            </>
          )}
          {!guest && newMenu}
        </div>
      </header>
      <div className="library-toolbar">
        <div className="tabs">
          <Menu
            label={
              <>
                {tab === "Assets"
                  ? filter === "All"
                    ? "Assets"
                    : filter
                  : "Assets"}
                <Icon name="ChevronDown" size={13} />
              </>
            }
            className={tab === "Assets" ? "selected" : ""}
          >
            {["All", "Videos", "Images", "Audio", "Folders"].map((value) => (
              <MenuItem
                key={value}
                onClick={() => {
                  setFilter(value);
                  setTab("Assets");
                  if (!folderId) navigate("/assets");
                }}
              >
                {value}
              </MenuItem>
            ))}
          </Menu>
          <button
            className={tab === "Activity" ? "selected" : ""}
            onClick={() => {
              setTab("Activity");
              if (!folderId) navigate("/activity");
            }}
          >
            Activity
          </button>
          {folder && (!guest || folder.permissions.context) && (
            <button
              className={tab === "Files" ? "selected" : ""}
              onClick={() => setTab("Files")}
            >
              Files
            </button>
          )}
        </div>
        <div className="view-controls">
          <Menu label="" icon="SlidersHorizontal" title="Sort and Group">
            <div className="menu-caption">Sort by</div>
            {["Activity", "Last Created", "A–Z", "Z–A"].map((value) => (
              <MenuItem key={value} onClick={() => setSort(value)}>
                {sort === value ? "✓ " : ""}
                {value}
              </MenuItem>
            ))}
            <div className="separator" />
            <div className="menu-caption">Group by</div>
            {["Latest Activity", "Creator", "Type"].map((value) => (
              <MenuItem key={value} onClick={() => setGroup(value)}>
                {group === value ? "✓ " : ""}
                {value}
              </MenuItem>
            ))}
          </Menu>
          <IconButton
            icon="Grid2X2"
            label="Grid"
            active={view === "grid"}
            onClick={() => {
              setView("grid");
            }}
          />
          <IconButton
            icon="List"
            label="List"
            active={view === "list"}
            onClick={() => {
              setView("list");
            }}
          />
        </div>
      </div>
      {tab === "Activity" ? (
        <ActivityFeed folderId={folderId} />
      ) : tab === "Files" ? (
        <div className="file-list">
          {data.versions
            .filter(
              (v) =>
                v.workingFile &&
                data.assets.some(
                  (a) => a.id === v.assetId && a.folderId === folderId,
                ),
            )
            .map((v) => (
              <button key={v.id} onClick={() => downloadFile(v.workingFile!)}>
                <Icon name="FileArchive" />
                <span>{v.workingFile?.name}</span>
                <Icon name="Download" />
              </button>
            ))}
          <p className="muted">Version working files appear here.</p>
        </div>
      ) : (
        <div className={`library-content ${view}`}>
          <TemplateLibrary templates={templates} />
          {Object.entries(groups).map(([name, rows]) => (
            <section className="item-group" key={name}>
              <button
                className="group-title"
                onClick={() =>
                  setCollapsed((current) =>
                    current.includes(name)
                      ? current.filter((v) => v !== name)
                      : [...current, name],
                  )
                }
              >
                <Icon
                  name={
                    collapsed.includes(name) ? "ChevronRight" : "ChevronDown"
                  }
                  size={13}
                />
                {name}
                <span>{rows.length}</span>
              </button>
              {!collapsed.includes(name) && (
                <div className="group-items">
                  {rows.map((item, index) => (
                    <article
                      key={item.id}
                      className={`library-item ${item.kind} ${selected.includes(item.id) ? "chosen" : ""}`}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        const menu = event.currentTarget.querySelector(
                          ".item-options details",
                        ) as HTMLDetailsElement | null;
                        if (menu) menu.open = true;
                      }}
                      draggable={!guest}
                      onDragStart={(event) =>
                        event.dataTransfer.setData(
                          "application/flask-items",
                          JSON.stringify(
                            (selected.includes(item.id)
                              ? items.filter((v) => selected.includes(v.id))
                              : [item]
                            ).map((v) => ({ id: v.id, kind: v.kind })),
                          ),
                        )
                      }
                      onDragOver={(event) => {
                        if (item.kind === "folder") {
                          event.preventDefault();
                          event.currentTarget.classList.add("drop-target");
                        }
                      }}
                      onDragLeave={(event) =>
                        event.currentTarget.classList.remove("drop-target")
                      }
                      onDrop={(event) => {
                        event.currentTarget.classList.remove("drop-target");
                        if (item.kind === "folder") void drop(event, item.id);
                      }}
                      onClick={() => navigate(path(item))}
                    >
                      {!guest && (
                        <button
                          className="selection-check"
                          aria-label={`Select ${item.name}`}
                          onClick={(event) => select(event, item, index)}
                        >
                          {selected.includes(item.id) && (
                            <Icon name="Check" size={13} />
                          )}
                        </button>
                      )}
                      <div className="item-art">
                        {item.kind === "folder" ? (
                          <Icon
                            name="Folder"
                            size={view === "grid" ? 80 : 40}
                          />
                        ) : item.thumbnail ? (
                          <img src={item.thumbnail} alt={item.name} />
                        ) : (
                          <Icon name="Video" size={30} />
                        )}
                        <span className="item-duration">
                          {item.kind === "asset" && timestamp(item.duration)}
                        </span>
                      </div>
                      <div className="item-name">
                        <span>{item.name}</span>
                        {item.versions > 1 && <small>v{item.versions}</small>}
                      </div>
                      <span className="list-duration">
                        {item.kind === "asset" && timestamp(item.duration)}
                      </span>
                      <div className="item-meta">
                        <span>
                          {item.kind === "folder"
                            ? "Created"
                            : item.versions > 1
                              ? "Version Added"
                              : "Uploaded"}{" "}
                          {ago(item.updatedAt)}
                        </span>
                        <Avatar size={19} />
                      </div>
                      <div
                        className="item-options"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {!guest && options(item)}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ))}
          {!items.length && (
            <div className="empty-library">
              <Icon name="Folder" size={44} />
              <h2>No Assets Yet</h2>
              <div>
                <Pill primary onClick={() => openUpload(folderId)}>
                  <Icon name="Upload" />
                  Upload
                </Pill>
                <Pill onClick={() => openImport(folderId)}>Drive</Pill>
                <Pill onClick={() => openSettings("agents")}>
                  Let Agent Upload
                </Pill>
              </div>
            </div>
          )}
        </div>
      )}
      {selected.length > 0 && (
        <div className="bulk-toolbar">
          <strong>{selected.length} selected</strong>
          <IconButton
            icon="Link"
            label="Copy selected links"
            onClick={() =>
              void copyText(
                items
                  .filter((v) => selected.includes(v.id))
                  .map((v) => location.origin + path(v))
                  .join("\n"),
                notify,
              )
            }
          />
          <IconButton
            icon="Move"
            label="Move selected"
            onClick={() => setMove(true)}
          />
          {selected.filter((id) => data.assets.some((a) => a.id === id))
            .length > 1 && (
            <Pill
              onClick={async () => {
                const ids = selected.filter((id) =>
                  data.assets.some((a) => a.id === id),
                );
                await mutate(
                  `assets/${ids[0]}/merge`,
                  "POST",
                  { sourceIds: ids.slice(1) },
                  "Assets Merged",
                );
                setSelected([]);
              }}
            >
              Merge Versions
            </Pill>
          )}
          <IconButton
            icon="Trash2"
            label="Delete selected"
            onClick={async () => {
              for (const item of items.filter((v) => selected.includes(v.id)))
                await mutate(
                  `${item.kind === "folder" ? "folders" : "assets"}/${item.id}`,
                  "DELETE",
                );
              setSelected([]);
              notify("Items Deleted");
            }}
          />
          <IconButton
            icon="X"
            label="Clear selection"
            onClick={() => setSelected([])}
          />
        </div>
      )}
      {move && (
        <Modal title="Move to Folder" onClose={() => setMove(false)}>
          <div className="folder-picker">
            {[
              { id: "", name: "Assets — Top Level" },
              ...data.folders.filter(
                (v) => !v.deletedAt && !selected.includes(v.id),
              ),
            ].map((destination) => (
              <button
                key={destination.id}
                onClick={async () => {
                  for (const item of items.filter((v) =>
                    selected.includes(v.id),
                  ))
                    await mutate(
                      `${item.kind === "folder" ? "folders" : "assets"}/${item.id}`,
                      "PATCH",
                      item.kind === "folder"
                        ? { parentId: destination.id || null }
                        : { folderId: destination.id || null },
                    );
                  setMove(false);
                  setSelected([]);
                  notify("Items Moved");
                }}
              >
                <Icon name="Folder" />
                {destination.name}
                <Icon name="ArrowRight" />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function downloadFile(file: { url: string; name: string }) {
  const anchor = document.createElement("a");
  anchor.href =
    file.url +
    (file.url.includes("?") ? "&" : "?") +
    `download=${encodeURIComponent(file.name)}`;
  anchor.download = file.name;
  anchor.click();
}
export function download(version?: Version) {
  if (version) downloadFile(version.file);
}
export function ActivityFeed({ folderId }: { folderId?: string }) {
  const { data, navigate } = useProduct();
  const [person, setPerson] = useState("All Members");
  const events = data.activity
    .filter(
      (v) =>
        v.type !== "reply" &&
        v.type !== "folder" &&
        (!folderId ||
          data.assets.some(
            (a) => a.id === v.assetId && a.folderId === folderId,
          )) &&
        (person === "All Members" || v.authorId === person),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="activity-feed">
      <div className="activity-filters">
        <Menu
          label={
            <>
              <Icon name="Users" size={14} />
              {person === "All Members"
                ? person
                : data.members.find((v) => v.id === person)?.name}
              <Icon name="ChevronDown" size={12} />
            </>
          }
        >
          {["All Members", ...data.members.map((v) => v.id)].map((id) => (
            <MenuItem key={id} onClick={() => setPerson(id)}>
              {id === "All Members"
                ? id
                : data.members.find((v) => v.id === id)?.name}
            </MenuItem>
          ))}
        </Menu>
      </div>
      {events.map((event) => {
        const asset = data.assets.find(
          (v) => v.id === event.assetId && !v.deletedAt,
        );
        const version = data.versions.find((v) => v.id === event.versionId);
        if (!asset || !version) return null;
        const feedback = data.feedback.find((v) => v.id === event.feedbackId);
        const number =
          asset.versionIds.length - asset.versionIds.indexOf(version.id);
        return (
          <article className="activity-entry" key={event.id}>
            <div className="activity-summary">
              <Icon name="ChevronDown" size={13} />
              <Avatar size={20} />
              <span>
                John{" "}
                {event.type === "version" ? (
                  <>
                    added <b>v{number}</b> of{" "}
                  </>
                ) : event.type === "feedback" ? (
                  "left Feedback on "
                ) : (
                  "added "
                )}
                <button onClick={() => navigate(`/a/${version.id}?pin=1`)}>
                  {asset.name}
                </button>
              </span>
            </div>
            {feedback ? (
              <div
                className="activity-feedback"
                onClick={() =>
                  navigate(`/a/${version.id}?pin=1&comment=${feedback.id}`)
                }
              >
                <div>
                  <Avatar size={21} />
                  <small>{ago(feedback.createdAt)} John</small>
                  <span className="time-chip">
                    {timestamp(feedback.timestamp)}
                  </span>
                </div>
                <p>{feedback.body}</p>
                <div className="tag-row">
                  {feedback.tags.map((id) => {
                    const label = data.labels.find((v) => v.id === id);
                    return (
                      label && (
                        <span key={id} style={{ color: label.color }}>
                          <Icon name="CheckCircle2" size={12} />
                          {label.name}
                        </span>
                      )
                    );
                  })}
                </div>
                {data.feedback
                  .filter((v) => v.replyTo === feedback.id)
                  .map((reply) => (
                    <div className="activity-reply" key={reply.id}>
                      <Avatar size={18} />
                      <p>{reply.body}</p>
                    </div>
                  ))}
              </div>
            ) : (
              <button
                className="activity-asset"
                onClick={() => navigate(`/a/${asset.id}`)}
              >
                {version.thumbnail && <img src={version.thumbnail} alt="" />}
                <span>{asset.name}</span>
                <small>v{number}</small>
                <span className="time-chip">{timestamp(version.duration)}</span>
                <Avatar size={21} />
              </button>
            )}
            <small className="activity-time">{ago(event.createdAt)}</small>
          </article>
        );
      })}
      {!events.length && (
        <div className="empty-library">
          <Icon name="Clock" size={38} />
          <h2>No Activity Yet</h2>
          <p>Uploads and feedback will appear here.</p>
        </div>
      )}
    </div>
  );
}
