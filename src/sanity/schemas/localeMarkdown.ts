import { defineField, defineType } from "sanity";
import { PostMarkdownInput } from "../components/PostMarkdownInput";

// Post body as Markdown, one per language. A blank language falls back to
// English on the site.
export const localeMarkdown = defineType({
  name: "localeMarkdown",
  title: "中英 Markdown",
  type: "object",
  fields: [
    defineField({
      name: "zhTW",
      title: "中文",
      type: "markdown",
      components: { input: PostMarkdownInput },
    }),
    defineField({
      name: "en",
      title: "English",
      type: "markdown",
      components: { input: PostMarkdownInput },
    }),
  ],
});
