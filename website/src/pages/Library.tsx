import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Download, FileUp, Trash2, UploadCloud } from "lucide-react";
import { addItem, deleteItem, exportManifestWithContent, exportManifest, importManifest, listItems, KIND_LABELS, type LibraryItem, type LibraryKind } from "@/lib/library";

const KINDS: LibraryKind[] = ["book", "doc", "comic", "video", "slide", "guide", "story"];

export default function Library() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<LibraryKind>("doc");
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const viewRefs = useRef<Record<string, string>>({});

  const refresh = () => listItems().then(setItems);
  useEffect(() => { refresh(); }, []);

  const upload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) { setNote("Choose a file first."); return; }
    await addItem({
      title: title.trim() || file.name,
      kind,
      description: description.trim(),
      mime: file.type || "application/octet-stream",
      size: file.size,
      blob: file,
    });
    setTitle(""); setDescription("");
    if (fileRef.current) fileRef.current.value = "";
    setNote(`Added "${file.name}" to your local library.`);
    refresh();
  };

  const importJson = async (file: File) => {
    try {
      const text = await file.text();
      const result = await importManifest(text);
      setNote(`Imported ${result.restored} item(s)${result.skipped ? `, skipped ${result.skipped} manifest-only entr(y/ies)` : ""}.`);
      refresh();
    } catch (e) {
      setNote(`Import failed: ${(e as Error).message}`);
    }
  };

  const viewUrl = (item: LibraryItem) => {
    if (!viewRefs.current[item.id]) {
      viewRefs.current[item.id] = URL.createObjectURL(item.blob);
    }
    return viewRefs.current[item.id];
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <h1 className="text-3xl font-extrabold">Content Library</h1>
        <Badge variant="gray">IndexedDB · client-side only</Badge>
      </div>
      <p className="text-[#9db2c2] text-sm mb-6 max-w-3xl">
        Upload books, docs, comics, videos, slides, guides, and stories into a library that lives entirely in your browser.
        Export a JSON manifest to move it; re-import it on any machine. Nothing is uploaded to any server.
      </p>

      <div className="grid lg:grid-cols-[380px_1fr] gap-6">
        <div className="card rounded-2xl border border-[color:var(--line)] bg-[color:var(--surface)] p-5 no-print">
          <h2 className="font-bold mb-3 flex items-center gap-2"><UploadCloud className="h-4 w-4 text-[color:var(--accent)]" /> Add content</h2>
          <div className="space-y-3">
            <Input placeholder="Title (defaults to file name)" value={title} onChange={(e) => setTitle(e.target.value)} />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as LibraryKind)}
              className="w-full h-10 rounded-lg border border-[color:var(--line)] bg-[rgba(11,28,44,0.8)] px-3 text-sm"
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>{KIND_LABELS[k]}</option>
              ))}
            </select>
            <Input placeholder="Short description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
            <input ref={fileRef} type="file" className="text-xs text-[#9db2c2] file:mr-3 file:rounded-lg file:border-0 file:bg-[color:var(--accent-deep)] file:px-3 file:py-2 file:text-white" />
            <Button className="w-full" onClick={upload}><FileUp className="h-4 w-4" /> Add to library</Button>

            <hr className="border-[color:var(--line)]" />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" onClick={() => {
                exportManifest().then((json) => downloadJson(json, "triad-library-manifest.json"));
                setNote("Exported manifest (metadata only).");
              }}>
                <Download className="h-3.5 w-3.5" /> Manifest JSON
              </Button>
              <Button variant="secondary" size="sm" onClick={() => {
                exportManifestWithContent().then((json) => downloadJson(json, "triad-library-full.json"));
                setNote("Exported manifest with content (items ≤ 4 MB inlined).");
              }}>
                <Download className="h-3.5 w-3.5" /> Full JSON
              </Button>
            </div>
            <input
              ref={importRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importJson(f);
              }}
            />
            <Button variant="outline" size="sm" className="w-full" onClick={() => importRef.current?.click()}>
              <UploadCloud className="h-3.5 w-3.5" /> Import JSON
            </Button>
            {note && <div className="text-xs text-[#ffb45c]">{note}</div>}
          </div>
        </div>

        <div className="space-y-3">
          {items.length === 0 && <div className="card rounded-2xl border border-[color:var(--line)] p-6 text-[#8fa5b5]">Your library is empty. Add a PDF, an image, a comic folder zip, or an MP4 — it stays on this device.</div>}
          {items.map((item) => (
            <div key={item.id} className="card rounded-2xl border border-[color:var(--line)] bg-[color:var(--surface)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">{KIND_LABELS[item.kind]}</Badge>
                <strong className="text-sm">{item.title}</strong>
                <span className="text-xs text-[#8fa5b5]">{(item.size / 1024).toFixed(0)} KB · {new Date(item.addedAt).toLocaleString()}</span>
                <div className="ml-auto flex gap-2">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button size="sm" variant="secondary">View</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-[min(92vw,960px)]">
                      <DialogTitle>{item.title}</DialogTitle>
                      <DialogDescription>{item.description || item.mime}</DialogDescription>
                      <div className="max-h-[60vh] overflow-auto rounded-lg border border-[color:var(--line)] bg-[#0b1220]">
                        {item.mime.startsWith("image/") ? (
                          <img src={viewUrl(item)} alt={item.title} className="w-full h-auto" />
                        ) : item.mime.startsWith("video/") ? (
                          <video src={viewUrl(item)} controls className="w-full" />
                        ) : item.mime === "application/pdf" ? (
                          <iframe src={viewUrl(item)} title={item.title} className="w-full h-[60vh]" />
                        ) : (
                          <div className="p-6 text-sm text-[#9db2c2]">
                            Preview not available for {item.mime}. <a href={viewUrl(item)} download className="text-[color:var(--accent)] underline">Download the file</a>.
                          </div>
                        )}
                      </div>
                    </DialogContent>
                  </Dialog>
                  <Button size="sm" variant="danger" onClick={() => { deleteItem(item.id).then(refresh); }}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              {item.description && <p className="text-xs text-[#9db2c2] mt-2">{item.description}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function downloadJson(json: string, name: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
