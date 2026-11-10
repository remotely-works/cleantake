"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
export function OpenMediaProject({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const open = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const controller = new AbortController();
    void fetch(`/api/projects/${id}`, { method: "POST", signal: controller.signal }).then(async (response) => {
      const project = await response.json();
      if (!response.ok || !project?.id) throw new Error(project.error || "This media cannot be opened as a video project");
      router.replace(`/projects/${project.id}`);
    }).catch((error) => { if (error.name !== "AbortError") setError(error.message); });
    return () => controller.abort();
  }, [id, router]);
  return <div className="editor-library" ref={open}><p role="status">{error || "Opening video…"}</p></div>;
}
