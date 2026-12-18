import { defineArrayMember, defineField, defineType } from "sanity";
import type { SanityDocument } from "sanity";
import {
  SectionOrderInput,
  sectionTitles,
} from "../components/SectionOrderInput";
import type { PostSection } from "../types";

export const post = defineType({
  name: "post",
  title: "文章",
  type: "document",
  fieldsets: [
    {
      name: "legacy",
      title: "舊版內容（已轉成 Markdown 的文章可以忽略）",
      description:
        "改用 Markdown 之前的欄位。「內文（Markdown）」有內容時，網站只顯示 Markdown；兩種語言都空白時才會顯示這裡的舊內容。",
      options: { collapsible: true, collapsed: true },
      // Only shown on posts that still have old content.
      hidden: ({ document }) =>
        !document?.body && !document?.cover && !document?.models,
    },
  ],
  fields: [
    defineField({
      name: "title",
      title: "標題",
      type: "localeString",
      validation: (r) => r.required(),
    }),
    defineField({
      name: "slug",
      title: "網址代稱（Slug）",
      description: "中英文共用，例如 my-post → /en/blog/my-post、/zh-TW/blog/my-post",
      type: "slug",
      options: {
        source: (doc: SanityDocument) =>
          (doc.title as { en?: string })?.en ?? "",
        maxLength: 96,
      },
      validation: (r) => r.required(),
    }),
    defineField({ name: "date", title: "日期", type: "date" }),
    defineField({
      name: "client",
      title: "案主（選填）",
      description: "有填才會顯示在日期旁邊。",
      type: "localeString",
    }),
    defineField({ name: "summary", title: "摘要", type: "localeText" }),
    defineField({
      name: "tags",
      title: "標籤",
      type: "array",
      of: [defineArrayMember({ type: "localeString" })],
    }),
    defineField({
      name: "sections",
      title: "內容順序",
      description: "拖曳調整封面圖、內文、3D 模型在文章頁出現的順序（標題固定在最上面）。",
      type: "array",
      of: [
        defineArrayMember({
          type: "object",
          name: "postSection",
          title: "區塊",
          fields: [
            defineField({
              name: "kind",
              title: "區塊",
              type: "string",
              readOnly: true,
              options: {
                list: Object.entries(sectionTitles).map(([value, title]) => ({
                  value,
                  title,
                })),
              },
            }),
          ],
          preview: {
            select: { kind: "kind" },
            prepare: ({ kind }) => ({
              title: sectionTitles[kind as PostSection] ?? "（未知區塊）",
            }),
          },
        }),
      ],
      components: { input: SectionOrderInput },
      fieldset: "legacy",
      hidden: true,
    }),
    defineField({
      name: "content",
      title: "內文（Markdown）",
      description:
        "像 HackMD 一樣用 Markdown 寫。圖片、.glb / .gltf 模型直接拖進編輯器（或貼上）就會上傳並插入在游標位置；![說明](網址) 方括號裡的文字會顯示成模型的說明。",
      type: "localeMarkdown",
    }),
    defineField({
      fieldset: "legacy",
      name: "cover",
      title: "封面圖",
      description: "在文章頁的位置由「內容順序」決定。",
      type: "image",
      options: { hotspot: true },
    }),
    defineField({
      fieldset: "legacy",
      name: "models",
      title: "3D 模型（可多個）",
      description:
        "可拖曳排序；整組在文章頁的位置由「內容順序」決定。想穿插在文字之間的話，也可以在內文插入「3D 模型」區塊。",
      type: "array",
      of: [
        defineArrayMember({
          type: "object",
          name: "modelItem",
          title: "3D 模型",
          fields: [
            defineField({
              name: "file",
              title: "GLB / glTF 檔案",
              type: "file",
              options: { accept: ".glb,.gltf" },
              validation: (r) => r.required(),
            }),
            defineField({
              name: "caption",
              title: "說明（選填）",
              description: "顯示在模型下方。",
              type: "localeString",
            }),
          ],
          preview: {
            select: {
              zh: "caption.zhTW",
              en: "caption.en",
              filename: "file.asset.originalFilename",
            },
            prepare: ({ zh, en, filename }) => ({
              title: zh || en || filename || "3D 模型",
              subtitle: zh || en ? filename : undefined,
            }),
          },
        }),
      ],
    }),
    defineField({
      fieldset: "legacy",
      name: "body",
      title: "內文（舊版）",
      type: "localePortableText",
    }),
  ],
  orderings: [
    {
      title: "日期（新到舊）",
      name: "dateDesc",
      by: [{ field: "date", direction: "desc" }],
    },
  ],
  preview: {
    select: { zh: "title.zhTW", en: "title.en", subtitle: "date", media: "cover" },
    prepare: ({ zh, en, subtitle, media }) => ({
      title: zh || en,
      subtitle,
      media,
    }),
  },
});
