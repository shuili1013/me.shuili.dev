import { defineArrayMember, defineField, defineType } from "sanity";
import { slugify } from "../slugify";
import { PostMarkdownInput } from "../components/PostMarkdownInput";

/** Private notes live under `private.` ids — unreadable without a token. */
export const PRIVATE_PREFIX = "private.";

export const isPrivateId = (id: string | undefined) =>
  Boolean(id?.replace(/^drafts\./, "").startsWith(PRIVATE_PREFIX));

// Slugs used by static routes under /notes.
const RESERVED_SLUGS = ["graph", "private"];

export const note = defineType({
  name: "note",
  title: "筆記",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "標題",
      description: "其他筆記用 [[標題]] 連到這篇。",
      type: "string",
      validation: (r) => r.required(),
    }),
    defineField({
      name: "slug",
      title: "網址代稱（Slug）",
      description: "例如 fdm-settings → /notes/fdm-settings",
      type: "slug",
      options: { source: "title", maxLength: 96, slugify },
      validation: (r) =>
        r.required().custom((slug) =>
          slug?.current && RESERVED_SLUGS.includes(slug.current)
            ? `「${slug.current}」是保留字，請換一個`
            : true,
        ),
    }),
    defineField({
      name: "aliases",
      title: "別名（選填）",
      description: "[[別名]] 也會連到這篇，例如縮寫或英文名稱。",
      type: "array",
      of: [defineArrayMember({ type: "string" })],
      options: { layout: "tags" },
    }),
    defineField({
      name: "tags",
      title: "標籤",
      type: "array",
      of: [defineArrayMember({ type: "string" })],
      options: { layout: "tags" },
    }),
    defineField({
      name: "summary",
      title: "摘要（選填）",
      description: "一兩句話說明這篇在講什麼。會顯示在列表，也會放進「引用給 AI」的內容。",
      type: "text",
      rows: 2,
    }),
    defineField({
      name: "content",
      title: "內文（Markdown）",
      description:
        "用 [[筆記標題]] 連到其他筆記（[[標題|顯示文字]] 可以換顯示的字）。圖片、.glb 模型、PDF 等檔案直接拖進來就會上傳；PDF 單獨一行時會直接嵌在頁面裡預覽；網址最後加上 #card（例如 [講義.pdf](https://…pdf#card)）就會改成小方框。",
      type: "markdown",
      components: { input: PostMarkdownInput },
    }),
  ],
  orderings: [
    {
      title: "最近更新",
      name: "updatedDesc",
      by: [{ field: "_updatedAt", direction: "desc" }],
    },
    {
      title: "標題",
      name: "titleAsc",
      by: [{ field: "title", direction: "asc" }],
    },
  ],
  preview: {
    select: { title: "title", id: "_id", tags: "tags" },
    prepare: ({ title, id, tags }) => ({
      title: `${isPrivateId(id) ? "🔒 " : ""}${title || "（未命名）"}`,
      subtitle: (tags as string[] | undefined)?.map((t) => `#${t}`).join(" "),
    }),
  },
});
