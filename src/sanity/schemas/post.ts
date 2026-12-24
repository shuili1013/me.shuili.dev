import { defineArrayMember, defineField, defineType } from "sanity";
import { slugify } from "../slugify";
import type { SanityDocument } from "sanity";

export const post = defineType({
  name: "post",
  title: "文章",
  type: "document",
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
        source: (doc: SanityDocument) => {
          const t = doc.title as { en?: string; zhTW?: string } | undefined;
          return t?.en || t?.zhTW || "";
        },
        maxLength: 96,
        slugify,
      },
      validation: (r) => r.required(),
    }),
    defineField({ name: "date", title: "日期", type: "date" }),
    defineField({
      name: "client",
      title: "案主（選填）",
      description: "有填才會顯示在日期旁邊。",
      type: "localeString",
      options: { columns: 2, collapsible: true, collapsed: true },
    }),
    defineField({
      name: "summary",
      title: "摘要",
      type: "localeText",
      options: { columns: 2, collapsible: true, collapsed: true },
    }),
    defineField({
      name: "tags",
      title: "標籤",
      type: "array",
      of: [defineArrayMember({ type: "localeString" })],
    }),
    defineField({
      name: "content",
      title: "內文（Markdown）",
      description:
        "像 HackMD 一樣用 Markdown 寫。圖片、.glb / .gltf 模型直接拖進編輯器（或貼上）就會上傳並插入在游標位置；![說明](網址) 方括號裡的文字會顯示成模型的說明。",
      type: "localeMarkdown",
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
    select: { zh: "title.zhTW", en: "title.en", subtitle: "date" },
    prepare: ({ zh, en, subtitle }) => ({ title: zh || en, subtitle }),
  },
});
