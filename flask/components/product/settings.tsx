"use client";
import { ShareLinks } from "./share-links";
import Link from "next/link";
import { useState } from "react";
import {
  useProduct,
  Icon,
  IconButton,
  Menu,
  MenuItem,
  Pill,
  Toggle,
  Avatar,
  Modal,
  copyText,
  type IconName,
} from "./ui";
import type { Label, Member, Permission } from "@/lib/product/types";

const tabs: [string, string, IconName][] = [
  ["general", "General", "Settings"],
  ["members", "Members", "Users"],
  ["labels", "Labels", "Palette"],
  ["profile", "Profile", "Users"],
  ["agents", "Agents", "Sparkles"],
];
export function SettingsDialog({
  tab,
  onClose,
}: {
  tab: string;
  onClose: () => void;
}) {
  const { data, store, navigate, notify, openSettings } = useProduct();
  const selected = tabs.some((v) => v[0] === tab) ? tab : "general";
  const [adding, setAdding] = useState<Label["category"] | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState("#9bb5ef");
  const [memberForm, setMemberForm] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [agent, setAgent] = useState("Claude and Claude Code");
  async function change(path: string, body: unknown, message = "Saved") {
    try {
      await store.mutate(path, "PATCH", body);
      notify(message);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save");
    }
  }
  const input = (
    label: string,
    value: string,
    onSave: (value: string) => void,
    placeholder?: string,
  ) => (
    <label className="settings-field">
      <span>{label}</span>
      <input
        aria-label={label}
        defaultValue={value}
        key={`${label}-${value}`}
        placeholder={placeholder}
        onBlur={(event) => {
          if (event.target.value !== value) onSave(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </label>
  );
  const endpoint =
    typeof location === "undefined" ? "/mcp" : `${location.origin}/mcp`;
  const command =
    agent === "ChatGPT and Codex"
      ? `Connect the remote MCP server at ${endpoint}. This workspace does not require OAuth.`
      : agent === "Grokbot and Others"
        ? `MCP server: ${endpoint}\nTransport: Streamable HTTP\nRead get_guide first.`
        : `claude mcp add --transport http flask ${endpoint}`;
  return (
    <div
      className="settings-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <aside className="settings-nav">
          <h2>Settings</h2>
          <p>{data.team.name}</p>
          {tabs.slice(0, 3).map(([id, name, icon]) => (
            <button
              key={id}
              className={selected === id ? "selected" : ""}
              onClick={() => openSettings(id)}
            >
              <Icon name={icon} size={16} />
              {name}
            </button>
          ))}
          <p>{data.team.profileName.split(" ")[0]}</p>
          {tabs.slice(3).map(([id, name, icon]) => (
            <button
              key={id}
              className={selected === id ? "selected" : ""}
              onClick={() => openSettings(id)}
            >
              <Icon name={icon} size={16} />
              {name}
            </button>
          ))}
          <div className="settings-nav-bottom">
            <Link href="/">
              Visit clean_video
              <Icon name="ArrowRight" size={14} />
            </Link>
          </div>
        </aside>
        <main className="settings-main">
          <header>
            <h2>{tabs.find((v) => v[0] === selected)?.[1]}</h2>
            <IconButton icon="X" label="Close Settings" onClick={onClose} />
          </header>
          <div className="settings-content">
            {selected === "general" && (
              <>
                <h3>General</h3>
                <div className="settings-card">
                  {input(
                    "Team Name",
                    data.team.name,
                    (name) => void change("team", { name }),
                    "My Team",
                  )}
                  <div className="settings-field">
                    <span>Team Icon</span>
                    <Menu
                      label={
                        <span className="large-team-icon">
                          {data.team.icon}
                        </span>
                      }
                      className="icon-picker"
                    >
                      {["MU", "🎬", "🎨", "🚀", "✨", "🎥", "🪄", "🌊"].map(
                        (icon) => (
                          <MenuItem
                            key={icon}
                            onClick={() => void change("team", { icon })}
                          >
                            {icon}
                          </MenuItem>
                        ),
                      )}
                    </Menu>
                  </div>
                </div>
                <details className="settings-more-options">
                  <summary>More Options</summary>
                  <h3>Default Sharing</h3>
                  <p className="muted">Choose how new review links work.</p>
                  <SettingToggle
                    label="Anyone with Link"
                    checked={data.team.defaultPermissions.link}
                    onChange={(link) =>
                      void change("team", {
                        defaultPermissions: {
                          ...data.team.defaultPermissions,
                          link,
                        },
                      })
                    }
                  />
                  <SettingToggle
                    label="Leave Feedback"
                    checked={data.team.defaultPermissions.feedback}
                    onChange={(feedback) =>
                      void change("team", {
                        defaultPermissions: {
                          ...data.team.defaultPermissions,
                          feedback,
                        },
                      })
                    }
                  />
                  <SettingToggle
                    label="Download"
                    checked={data.team.defaultPermissions.download}
                    onChange={(download) =>
                      void change("team", {
                        defaultPermissions: {
                          ...data.team.defaultPermissions,
                          download,
                        },
                      })
                    }
                  />
                </details>
              </>
            )}
            {selected === "members" && (
              <>
                <h3>Members</h3>
                <p className="muted">People in {data.team.name}</p>
                <div className="member-list">
                  {data.members.map((member) => (
                    <div className="member-row" key={member.id}>
                      <Avatar
                        name={member.name}
                        color={member.color}
                        size={30}
                      />
                      <div>
                        <strong>
                          {member.name}
                          {member.id === "john" ? " (you)" : ""}
                        </strong>
                        <small>{member.email}</small>
                      </div>
                      <Menu
                        label={
                          <>
                            {member.role}
                            <Icon name="ChevronDown" size={12} />
                          </>
                        }
                      >
                        {(
                          ["Admin", "Editor", "Reviewer"] as Member["role"][]
                        ).map((role) => (
                          <MenuItem
                            key={role}
                            onClick={() =>
                              void change(`members/${member.id}`, {
                                ...member,
                                role,
                              })
                            }
                          >
                            {role}
                          </MenuItem>
                        ))}
                        {member.id !== "john" && (
                          <MenuItem
                            icon="Trash2"
                            danger
                            onClick={async () => {
                              await store.mutate(
                                `members/${member.id}`,
                                "DELETE",
                              );
                              notify("Member Removed");
                            }}
                          >
                            Remove
                          </MenuItem>
                        )}
                      </Menu>
                    </div>
                  ))}
                </div>
                <Pill onClick={() => setMemberForm(true)}>
                  <Icon name="Plus" />
                  Add Member
                </Pill>
                {memberForm && (
                  <form
                    className="inline-form"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      try {
                        await store.mutate("members", "POST", {
                          name: memberName,
                          email: memberEmail,
                          role: "Reviewer",
                        });
                        setMemberForm(false);
                        setMemberName("");
                        setMemberEmail("");
                        notify("Member Added");
                      } catch (error) {
                        notify(String(error));
                      }
                    }}
                  >
                    <input
                      required
                      autoFocus
                      aria-label="Member Name"
                      placeholder="Name"
                      value={memberName}
                      onChange={(event) => setMemberName(event.target.value)}
                    />
                    <input
                      type="email"
                      aria-label="Member Email"
                      placeholder="Email (optional)"
                      value={memberEmail}
                      onChange={(event) => setMemberEmail(event.target.value)}
                    />
                    <button className="pill primary" type="submit">
                      Add
                    </button>
                  </form>
                )}
              </>
            )}
            {selected === "labels" && (
              <>
                {(["Completed", "In Progress", "General"] as const).map(
                  (category) => (
                    <section className="label-category" key={category}>
                      <header>
                        <Icon
                          name={
                            category === "Completed"
                              ? "CheckCircle2"
                              : category === "In Progress"
                                ? "Clock"
                                : "Palette"
                          }
                          size={17}
                        />
                        <h3>{category}</h3>
                        <small>
                          {
                            data.labels.filter((v) => v.category === category)
                              .length
                          }
                        </small>
                        <IconButton
                          icon="Plus"
                          label={`Add Label to ${category}`}
                          onClick={() => setAdding(category)}
                        />
                      </header>
                      {data.labels
                        .filter((v) => v.category === category)
                        .sort((a, b) => a.order - b.order)
                        .map((label, index) => (
                          <div className="label-setting" key={label.id}>
                            <Icon name="GripVertical" size={14} />
                            <input
                              aria-label={`${label.name} color`}
                              type="color"
                              value={label.color}
                              onChange={(event) =>
                                void change(`labels/${label.id}`, {
                                  color: event.target.value,
                                })
                              }
                            />
                            <input
                              aria-label={`Edit ${label.name}`}
                              defaultValue={label.name}
                              onBlur={(event) => {
                                if (event.target.value !== label.name)
                                  void change(`labels/${label.id}`, {
                                    name: event.target.value,
                                  });
                              }}
                            />
                            <Menu label="" title="Label Actions">
                              <MenuItem
                                icon="ArrowUp"
                                onClick={() =>
                                  void change(`labels/${label.id}`, {
                                    order: label.order - 1.5,
                                  })
                                }
                              >
                                Move Up
                              </MenuItem>
                              <MenuItem
                                icon="ArrowDown"
                                onClick={() =>
                                  void change(`labels/${label.id}`, {
                                    order: label.order + 1.5,
                                  })
                                }
                              >
                                Move Down
                              </MenuItem>
                              <div className="separator" />
                              {(
                                ["Completed", "In Progress", "General"] as const
                              )
                                .filter((v) => v !== category)
                                .map((value) => (
                                  <MenuItem
                                    key={value}
                                    onClick={() =>
                                      void change(`labels/${label.id}`, {
                                        category: value,
                                      })
                                    }
                                  >
                                    Move to {value}
                                  </MenuItem>
                                ))}
                              <MenuItem
                                icon="Trash2"
                                danger
                                onClick={async () => {
                                  await store.mutate(
                                    `labels/${label.id}`,
                                    "DELETE",
                                  );
                                  notify("Label Deleted");
                                }}
                              >
                                Delete
                              </MenuItem>
                            </Menu>
                          </div>
                        ))}
                      {!data.labels.some((v) => v.category === category) && (
                        <p className="muted small">No Labels</p>
                      )}
                      {adding === category && (
                        <form
                          className="inline-form"
                          onSubmit={async (event) => {
                            event.preventDefault();
                            if (!newLabel.trim()) return;
                            await store.mutate("labels", "POST", {
                              name: newLabel,
                              color: newColor,
                              category,
                            });
                            setNewLabel("");
                            setAdding(null);
                            notify("Label Created");
                          }}
                        >
                          <input
                            aria-label="Label color"
                            type="color"
                            value={newColor}
                            onChange={(event) =>
                              setNewColor(event.target.value)
                            }
                          />
                          <input
                            autoFocus
                            aria-label="New Label"
                            placeholder="Label name"
                            value={newLabel}
                            onChange={(event) =>
                              setNewLabel(event.target.value)
                            }
                          />
                          <button
                            className="icon-button"
                            type="submit"
                            aria-label="Save Label"
                          >
                            <Icon name="Check" />
                          </button>
                        </form>
                      )}
                    </section>
                  ),
                )}
              </>
            )}
            {selected === "profile" && (
              <>
                <h3>Account</h3>
                <div className="settings-card">
                  {input(
                    "Name",
                    data.team.profileName,
                    (profileName) => void change("team", { profileName }),
                    "Your Name",
                  )}
                  <div className="settings-field">
                    <span>Profile Picture</span>
                    <Menu
                      label={
                        <Avatar
                          name={data.team.profileName}
                          color={data.team.profileColor}
                          size={52}
                        />
                      }
                    >
                      {[
                        "#b09acf",
                        "#88b8d5",
                        "#d0a485",
                        "#91b4a0",
                        "#d388a5",
                        "#cfbc7d",
                      ].map((color) => (
                        <MenuItem
                          key={color}
                          onClick={() =>
                            void change("team", { profileColor: color })
                          }
                        >
                          <span
                            className="color-dot"
                            style={{ background: color }}
                          />
                          {color}
                        </MenuItem>
                      ))}
                    </Menu>
                  </div>
                </div>
              </>
            )}
            {selected === "agents" && (
              <>
                <h3>Add</h3>
                <div className="agent-options">
                  {[
                    "Claude and Claude Code",
                    "ChatGPT and Codex",
                    "Grokbot and Others",
                  ].map((value, i) => (
                    <button
                      key={value}
                      className={agent === value ? "selected" : ""}
                      onClick={() => setAgent(value)}
                    >
                      <span className="agent-logo">
                        {i === 0 ? "✳" : i === 1 ? "◉" : "◈"}
                      </span>
                      {value}
                    </button>
                  ))}
                </div>
                <div className="connection-prompt">
                  <pre>{command}</pre>
                  <Pill onClick={() => void copyText(command, notify)}>
                    <Icon name="Copy" />
                    Copy Prompt
                  </Pill>
                </div>
                <Menu
                  label={
                    <>
                      More Ways to Connect
                      <Icon name="ChevronDown" size={13} />
                    </>
                  }
                >
                  <MenuItem
                    icon="Link"
                    onClick={() => void copyText(endpoint, notify)}
                  >
                    Copy MCP URL
                  </MenuItem>
                  <MenuItem
                    icon="ExternalLink"
                    onClick={() => window.open("/mcp", "_blank")}
                  >
                    View Documentation
                  </MenuItem>
                </Menu>
                <h3>Your Agents</h3>
                <p className="muted">
                  Connect your agent to upload, read feedback and iterate
                  autonomously.
                </p>
                <div className="endpoint-field">
                  <code>{endpoint}</code>
                  <IconButton
                    icon="Copy"
                    label="Copy MCP URL"
                    onClick={() => void copyText(endpoint, notify)}
                  />
                </div>
                <p className="muted small">
                  29 tools · Streamable HTTP · No sign-in required
                </p>
              </>
            )}
          </div>
        </main>
      </section>
    </div>
  );
}
function SettingToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="setting-toggle">
      <span>{label}</span>
      <Toggle label={label} checked={checked} onChange={onChange} />
    </div>
  );
}
export function ShareDialog({
  id,
  kind,
  onClose,
}: {
  id: string;
  kind: "assets" | "folders";
  onClose: () => void;
}) {
  const { data, store, notify } = useProduct();
  const item =
    kind === "assets"
      ? data.assets.find((v) => v.id === id)
      : data.folders.find((v) => v.id === id);
  if (!item) return null;
  const permissions = item.permissions;
  async function update(value: Partial<Permission>) {
    try {
      await store.mutate(`${kind}/${id}`, "PATCH", {
        permissions: { ...permissions, ...value },
      });
    } catch (error) {
      notify(String(error));
    }
  }
  const path = `/${kind === "assets" ? "a" : "f"}/${id}`;
  return (
    <Modal title="Share" onClose={onClose}>
      <div className="share-body">
        {kind === "assets" && <ShareLinks assetId={id} />}
        <div className="share-heading">
          <span className="share-icon">
            <Icon name="Link" size={20} />
          </span>
          <div>
            <strong>Anyone with Link</strong>
            <small>Share a link to review together</small>
          </div>
          <Menu
            label={
              <>
                {permissions.link
                  ? permissions.feedback
                    ? "Can Comment"
                    : "Can View"
                  : "No Access"}
                <Icon name="ChevronDown" size={13} />
              </>
            }
          >
            {[
              ["Can Comment", { link: true, feedback: true }],
              ["Can View", { link: true, feedback: false }],
              ["No Access", { link: false, feedback: false }],
            ].map(([label, value]) => (
              <MenuItem
                key={String(label)}
                onClick={() => void update(value as Partial<Permission>)}
              >
                {String(label)}
              </MenuItem>
            ))}
          </Menu>
        </div>
        <div className="share-options">
          <SettingToggle
            label="Leave Feedback"
            checked={permissions.feedback}
            onChange={(feedback) => void update({ feedback })}
          />
          <SettingToggle
            label="Download"
            checked={permissions.download}
            onChange={(download) => void update({ download })}
          />
          <SettingToggle
            label="View Code and Context"
            checked={permissions.context}
            onChange={(context) => void update({ context })}
          />
          <SettingToggle
            label="Exclusive Version Links"
            checked={permissions.exclusive}
            onChange={(exclusive) => void update({ exclusive })}
          />
        </div>
        <div className="separator" />
        <div className="share-heading">
          <span className="team-icon">{data.team.icon}</span>
          <div>
            <strong>{data.team.name}</strong>
            <small>
              {data.members.length}{" "}
              {data.members.length === 1 ? "member" : "members"}
            </small>
          </div>
          <span className="muted small">All Members</span>
        </div>
        <div className="share-link">
          <input
            readOnly
            aria-label="Review Link"
            value={
              typeof location === "undefined"
                ? path
                : `${location.origin}${path}?review=1`
            }
          />
          <Pill
            primary
            onClick={() =>
              void copyText(`${location.origin}${path}?review=1`, notify)
            }
          >
            <Icon name="Copy" />
            Copy Link
          </Pill>
        </div>
        <Link
          className="preview-link"
          href={`${path}?review=1`}
          target="_blank"
          rel="noreferrer"
        >
          Preview Review Link
          <Icon name="ExternalLink" size={13} />
        </Link>
      </div>
    </Modal>
  );
}
