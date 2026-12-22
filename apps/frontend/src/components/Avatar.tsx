import { useState } from "react";
import { avatarUrl } from "../api";
import type { AvatarKind } from "../types";

interface AvatarProps {
  kind: AvatarKind;
  name: string;
  id: string | null;
  className?: string;
}

export function Avatar({ kind, name, id, className = "" }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const url = id ? avatarUrl(kind, id) : undefined;
  const initials = Array.from(name.trim()).slice(0, kind === "projects" ? 1 : 2).join("").toUpperCase();

  return <span aria-hidden="true" className={`avatar ${kind === "projects" ? "project-avatar" : ""} ${className}`}>
    {url && url !== failedUrl ? <img alt="" src={url} onError={() => setFailedUrl(url)} /> : initials || "?"}
  </span>;
}
