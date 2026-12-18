import type { SchemaTypeDefinition } from "sanity";
import { localeString, localeText } from "./localeString";
import { localePortableText, modelBlock } from "./modelBlock";
import { localeMarkdown } from "./localeMarkdown";
import { siteSettings } from "./siteSettings";
import { profile } from "./profile";
import { post } from "./post";

export const schemaTypes: SchemaTypeDefinition[] = [
  localeString,
  localeText,
  localePortableText,
  localeMarkdown,
  modelBlock,
  siteSettings,
  profile,
  post,
];
