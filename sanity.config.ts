"use client";

import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { visionTool } from "@sanity/vision";
import { zhHantLocale } from "@sanity/locale-zh-hant";
import { markdownSchema } from "sanity-plugin-markdown";
import {
  AddIcon,
  CogIcon,
  DocumentTextIcon,
  EarthGlobeIcon,
  LockIcon,
  UserIcon,
  BookIcon,
} from "@sanity/icons";
import { schemaTypes } from "./src/sanity/schemas";
import { projectId, dataset } from "./src/sanity/env";
import { ToggleNotePrivacyAction } from "./src/sanity/components/ToggleNotePrivacyAction";

const PRIVATE_NOTES = `(_id in path("private.**") || _id in path("drafts.private.**"))`;

const singletons = ["siteSettings", "profile"];

export default defineConfig({
  name: "default",
  title: "shuili",
  projectId,
  dataset,
  // Embedded in the site at /edit — see src/app/(studio)/edit.
  basePath: "/edit",
  plugins: [
    structureTool({
      structure: (S) =>
        S.list()
          .id("content")
          .title("內容")
          .items([
            S.listItem()
              .title("網站設定")
              .id("siteSettings")
              .icon(CogIcon)
              .child(
                S.document()
                  .id("siteSettings")
                  .schemaType("siteSettings")
                  .documentId("siteSettings")
                  .title("網站設定"),
              ),
            S.listItem()
              .title("個人資料")
              .id("profile")
              .icon(UserIcon)
              .child(
                S.document()
                  .id("profile")
                  .schemaType("profile")
                  .documentId("profile")
                  .title("個人資料"),
              ),
            S.divider(),
            S.documentTypeListItem("post").title("文章").icon(DocumentTextIcon),
            S.listItem()
              .title("筆記")
              .id("notes")
              .icon(BookIcon)
              .child(
                S.list()
                  .id("notesLists")
                  .title("筆記")
                  .items([
                    S.listItem()
                      .title("公開筆記")
                      .id("publicNotes")
                      .icon(EarthGlobeIcon)
                      .child(
                        S.documentList()
                          .id("publicNotesList")
                          .title("公開筆記")
                          .schemaType("note")
                          .apiVersion("2025-01-01")
                          .filter(`_type == "note" && !${PRIVATE_NOTES}`)
                          .defaultOrdering([{ field: "_updatedAt", direction: "desc" }])
                          .initialValueTemplates([S.initialValueTemplateItem("note")]),
                      ),
                    S.listItem()
                      .title("私人筆記")
                      .id("privateNotes")
                      .icon(LockIcon)
                      .child(() =>
                        S.documentList()
                          .id("privateNotesList")
                          .title("私人筆記")
                          .schemaType("note")
                          .apiVersion("2025-01-01")
                          .filter(`_type == "note" && ${PRIVATE_NOTES}`)
                          .defaultOrdering([{ field: "_updatedAt", direction: "desc" }])
                          .initialValueTemplates([])
                          .menuItems([
                            S.menuItem()
                              .title("新增私人筆記")
                              .icon(AddIcon)
                              .showAsAction(true)
                              .intent({
                                type: "create",
                                params: {
                                  type: "note",
                                  id: `private.${crypto.randomUUID()}`,
                                },
                              }),
                          ]),
                      ),
                  ]),
              ),
          ]),
    }),
    markdownSchema(),
    visionTool(),
    zhHantLocale(),
  ],
  schema: {
    types: schemaTypes,
    // keep singletons out of the global "create new" menu
    templates: (templates) =>
      templates.filter(({ schemaType }) => !singletons.includes(schemaType)),
  },
  document: {
    actions: (input, context) => {
      if (singletons.includes(context.schemaType)) {
        return input.filter(({ action }) =>
          ["publish", "discardChanges", "restore"].includes(action ?? ""),
        );
      }
      if (context.schemaType === "note") return [...input, ToggleNotePrivacyAction];
      return input;
    },
  },
});
