import pack from "@/data/integrity-pack.json";
import { zipTextFiles } from "./zip-store";

export const PACK_FILENAME = "muhanai-integrity-gate.zip";
export const PACK_FILES: { path: string; content: string }[] = pack.files;

export type SaveResult = "saved" | "shared" | "copied" | "blocked";

function zipBlob(): Blob {
  const bytes = zipTextFiles(PACK_FILES);
  return new Blob([Uint8Array.from(bytes)], { type: "application/zip" });
}

async function saveWithPicker(blob: Blob): Promise<boolean> {
  const w = window as unknown as {
    showSaveFilePicker?: (opts: {
      suggestedName: string;
      types: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<{ createWritable: () => Promise<{ write: (d: Blob) => Promise<void>; close: () => Promise<void> }> }>;
  };
  if (typeof w.showSaveFilePicker !== "function") return false;
  const handle = await w.showSaveFilePicker({
    suggestedName: PACK_FILENAME,
    types: [{ description: "ZIP", accept: { "application/zip": [".zip"] } }],
  });
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return true;
}

export async function saveIntegrityZip(): Promise<SaveResult> {
  const blob = zipBlob();
  const file = new File([blob], PACK_FILENAME, { type: "application/zip" });

  try {
    if (await saveWithPicker(blob)) return "saved";
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
  }

  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
    share?: (data: { files: File[]; title: string }) => Promise<void>;
  };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: PACK_FILENAME });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = PACK_FILENAME;
    a.rel = "noopener";
    a.target = "_blank";
    a.style.display = "none";
    document.body.appendChild(a);
    a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    a.remove();
    return "saved";
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

export async function copyFileContent(content: string): Promise<void> {
  await navigator.clipboard.writeText(content);
}
