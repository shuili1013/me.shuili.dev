import type { SchemaTypeDefinition } from "sanity";
import { localeString, localeText } from "./localeString";
import { localeMarkdown } from "./localeMarkdown";
import { siteSettings } from "./siteSettings";
import { profile } from "./profile";
import { post } from "./post";
import { note } from "./note";

export const schemaTypes: SchemaTypeDefinition[] = [
  localeString,
  localeText,
  localeMarkdown,
  siteSettings,
  profile,
  post,
  note,
];
