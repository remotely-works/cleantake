"use client";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clipboard,
  Code2,
  Download,
  Ellipsis,
  File,
  FileArchive,
  Filter,
  Folder,
  Grid2X2,
  Image,
  Link,
  List,
  Maximize,
  Mic,
  Monitor,
  PanelLeft,
  PanelRight,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  MessageSquare,
  CornerDownRight,
  GripVertical,
  Undo2,
  Redo2,
  Bold,
  Italic,
  ListOrdered,
  Heading2,
  AtSign,
  Copy,
  CheckCircle2,
  Clock,
  Palette,
  ExternalLink,
  Camera,
  Move,
  RefreshCw,
  Info,
  Sun,
  Moon,
  FileText,
  LoaderCircle,
} from "lucide-react";
import type { WorkspaceStore } from "@/lib/product/client-store";
import type { WorkspaceState } from "@/lib/product/types";
const icons = {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clipboard,
  Code2,
  Download,
  Ellipsis,
  File,
  FileArchive,
  Filter,
  Folder,
  Grid2X2,
  Image,
  Link,
  List,
  Maximize,
  Mic,
  Monitor,
  PanelLeft,
  PanelRight,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  MessageSquare,
  CornerDownRight,
  GripVertical,
  Undo2,
  Redo2,
  Bold,
  Italic,
  ListOrdered,
  Heading2,
  AtSign,
  Copy,
  CheckCircle2,
  Clock,
  Palette,
  ExternalLink,
  Camera,
  Move,
  RefreshCw,
  Info,
  Sun,
  Moon,
  FileText,
  LoaderCircle,
};
export type IconName = keyof typeof icons;
export function Icon({
  name,
  size = 17,
  ...props
}: {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const Component = icons[name];
  return <Component size={size} strokeWidth={1.5} {...props} />;
}
export function IconButton({
  icon,
  label,
  onClick,
  active,
  disabled,
  className = "",
  size = 17,
}: {
  icon: IconName;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  size?: number;
}) {
  return (
    <button
      className={`icon-button ${active ? "active" : ""} ${className}`}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
      disabled={disabled}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}
export function Pill({
  children,
  onClick,
  primary = false,
  disabled = false,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      disabled={disabled}
      className={`pill ${primary ? "primary" : ""} ${className}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function Menu({
  label,
  children,
  icon = "Ellipsis",
  className = "",
  title,
}: {
  label: ReactNode;
  children: ReactNode;
  icon?: IconName;
  className?: string;
  title?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details
      className={`menu ${className}`}
      ref={(node) => {
        ref.current = node;
        if (!node) return;
        const outside = (event: PointerEvent) => {
          if (!node.contains(event.target as Node)) node.open = false;
        };
        const key = (event: KeyboardEvent) => {
          if (event.key === "Escape") node.open = false;
        };
        document.addEventListener("pointerdown", outside);
        document.addEventListener("keydown", key);
        return () => {
          document.removeEventListener("pointerdown", outside);
          document.removeEventListener("keydown", key);
        };
      }}
    >
      <summary
        title={title}
        aria-label={(typeof label === "string" && label) || title}
      >
        {label || <Icon name={icon} />}
      </summary>
      <div
        className="menu-panel"
        role="menu"
        onClick={(event) => {
          if ((event.target as Element).closest("button,a")) {
            if (ref.current) ref.current.open = false;
          }
        }}
      >
        {children}
      </div>
    </details>
  );
}
export function MenuItem({
  icon,
  children,
  onClick,
  danger = false,
  disabled = false,
}: {
  icon?: IconName;
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      role="menuitem"
      disabled={disabled}
      className={danger ? "danger" : ""}
      onClick={onClick}
    >
      {icon && <Icon name={icon} />}
      <span>{children}</span>
    </button>
  );
}
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}
export const avatarInitials = (name: string) => name.trim().split(/\s+/).filter(Boolean).map((part, index, parts) => index === 0 || index === parts.length - 1 ? part[0] : "").join("").toUpperCase().slice(0, 2);
export function Avatar({
  name = "John Doe",
  color,
  size = 23,
}: {
  name?: string;
  color?: string;
  size?: number;
}) {
  const initials = avatarInitials(name);
  const hue = (Array.from(initials).reduce((hash, character) => Math.imul(hash ^ character.charCodeAt(0), 16777619), 2166136261) >>> 0) % 360;
  return (
    <span
      className="avatar"
      style={{
        background: color || `hsl(${hue} 38% 68%)`,
        width: size,
        height: size,
        fontSize: size * 0.36,
      }}
      title={name}
    >
      {initials}
    </span>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`modal ${wide ? "wide" : ""}`}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
        ref={(node) => {
          if (node) node.focus();
        }}
        tabIndex={-1}
      >
        <header>
          <h2>{title}</h2>
          <IconButton icon="X" label="Close" onClick={onClose} />
        </header>
        {children}
      </section>
    </div>
  );
}
export type ProductContext = {
  data: WorkspaceState;
  store: WorkspaceStore;
  navigate: (path: string) => void;
  notify: (text: string) => void;
  upload: (
    files: FileList | File[],
    folderId?: string,
    versionOf?: string,
  ) => Promise<void>;
  openUpload: (folderId?: string, versionOf?: string) => void;
  openImport: (folderId?: string, versionOf?: string) => void;
  openSearch: () => void;
  openSettings: (tab: string) => void;
};
export const Context = createContext<ProductContext | null>(null);
export function useProduct() {
  const context = useContext(Context);
  if (!context) throw new Error("Product context is missing");
  return context;
}
export function EditableName({
  value,
  onSave,
  label,
  className = "",
}: {
  value: string;
  onSave: (value: string) => void;
  label: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  return editing ? (
    <input
      autoFocus
      className={`editable ${className}`}
      aria-label={label}
      defaultValue={value}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => {
        setEditing(false);
        if (event.currentTarget.value.trim() !== value)
          onSave(event.currentTarget.value.trim() || value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          event.currentTarget.value = value;
          event.currentTarget.blur();
        }
      }}
    />
  ) : (
    <button
      className={`editable-label ${className}`}
      aria-label={label}
      onClick={() => setEditing(true)}
    >
      {value}
    </button>
  );
}
export async function copyText(text: string, notify: (text: string) => void) {
  try {
    await navigator.clipboard.writeText(text);
    notify("Copied to clipboard");
  } catch {
    notify("Clipboard unavailable. Select and copy the link.");
  }
}
export function ago(value: string) {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
