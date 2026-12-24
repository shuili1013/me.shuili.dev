import { useMemo } from "react";
import { useClient } from "sanity";
import { MarkdownInput, type MarkdownInputProps } from "sanity-plugin-markdown";
import { isModelUrl } from "../markdown";

// Just the parts of EasyMDE (the editor behind sanity-plugin-markdown) we use.
interface Editor {
  codemirror: {
    getCursor(): { line: number; ch: number };
    getLine(line: number): string;
    replaceSelection(text: string, select?: "end"): void;
    focus(): void;
  };
  updateStatusBar(item: string, text: string): void;
}

interface CodeMirrorLike {
  coordsChar(
    pos: { left: number; top: number },
    mode: "window",
  ): { line: number; ch: number };
  setCursor(pos: { line: number; ch: number }): void;
}

const STATUS_IDLE = "拖曳或貼上圖片、.glb 模型、PDF 等檔案即可上傳";

/** Insert `md` as its own paragraph at the cursor. */
function insertBlock(editor: Editor, md: string) {
  const cm = editor.codemirror;
  const { line, ch } = cm.getCursor();
  const text = cm.getLine(line) ?? "";
  const before = text.slice(0, ch).trim() ? "\n\n" : "";
  const after = text.slice(ch).trim() ? "\n\n" : "\n";
  cm.replaceSelection(`${before}${md}${after}`, "end");
  cm.focus();
}

// HackMD-style editor: type Markdown, drag or paste files straight in.
// - images → Sanity image asset, inserted as `![](url)`
// - .glb / .gltf → file asset, `![](url)`; the site renders a 3D viewer and
//   uses the alt text (inside the brackets) as its caption
// - anything else (PDF, zip, …) → file asset, `[file name](url)`; a PDF alone
//   on its line is embedded as a viewer, other files become a download card
// Each upload goes on its own line at the cursor.
export function PostMarkdownInput(props: MarkdownInputProps) {
  const client = useClient({ apiVersion: "2025-01-01" });

  const reactMdeProps = useMemo<MarkdownInputProps["reactMdeProps"]>(() => {
    // EasyMDE calls this with `this` bound to the editor instance.
    function upload(
      this: Editor,
      file: File,
      _onSuccess: (url: string) => void,
      onError: (message: string) => void,
    ) {
      const isImage =
        file.type.startsWith("image/") && !isModelUrl(file.name);
      const embed = isImage || isModelUrl(file.name);
      client.assets
        .upload(isImage ? "image" : "file", file, { filename: file.name })
        // Arrow functions keep `this` (the editor).
        .then((doc) => {
          const name = file.name.replace(/[[\]]/g, "");
          insertBlock(this, embed ? `![](${doc.url})` : `[${name}](${doc.url})`);
          this.updateStatusBar("upload-image", `已上傳 ${file.name}`);
          setTimeout(
            () => this.updateStatusBar("upload-image", STATUS_IDLE),
            2000,
          );
        })
        .catch((e: Error) => {
          console.error(e);
          onError(`上傳失敗：${file.name}（${e.message}）`);
        });
    }

    return {
      // Our drop handler runs right after EasyMDE's (which starts the upload),
      // so moving the cursor here makes the upload land where it was dropped.
      events: {
        drop: (cm: CodeMirrorLike, event: DragEvent) => {
          cm.setCursor(
            cm.coordsChar({ left: event.clientX, top: event.clientY }, "window"),
          );
        },
      } as unknown as NonNullable<MarkdownInputProps["reactMdeProps"]>["events"],
      options: {
        imageUploadFunction: upload,
        imageAccept: "*/*",
        imageMaxSize: 200 * 1024 * 1024,
        minHeight: "480px",
        placeholder: "用 Markdown 寫內文，圖片、.glb 模型、PDF 直接拖進來…",
        imageTexts: {
          sbInit: STATUS_IDLE,
          sbOnDragEnter: "放開以上傳",
          sbOnDrop: "上傳中：#images_names#",
          sbProgress: "上傳中 #file_name#：#progress#%",
          sbOnUploaded: "已上傳 #image_name#",
          sizeUnits: " B, KB, MB",
        },
        errorCallback: (message: string) => console.error(message),
        status: ["upload-image"],
      },
    };
  }, [client]);

  return <MarkdownInput {...props} reactMdeProps={reactMdeProps} />;
}
