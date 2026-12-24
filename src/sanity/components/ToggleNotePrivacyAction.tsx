import { useState } from "react";
import { LockIcon, UnlockIcon } from "@sanity/icons";
import { useClient, type DocumentActionComponent, type SanityDocument } from "sanity";
import { useRouter } from "sanity/router";
import { isPrivateId, PRIVATE_PREFIX } from "../schemas/note";

// A note is private when its id starts with `private.` (Sanity keeps such
// documents out of unauthenticated reads). Ids can't be renamed, so switching
// copies the published version and the draft to the new id and deletes the old.

function withoutSystemFields(doc: SanityDocument, id: string) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, _rev, _createdAt, _updatedAt, ...rest } = doc;
  return { ...rest, _id: id, _type: doc._type };
}

export const ToggleNotePrivacyAction: DocumentActionComponent = (props) => {
  const { id, type, draft, published, onComplete } = props;
  const client = useClient({ apiVersion: "2025-01-01" });
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const toPrivate = !isPrivateId(id);
  const newId = toPrivate ? `${PRIVATE_PREFIX}${id}` : id.slice(PRIVATE_PREFIX.length);

  const run = async () => {
    setBusy(true);
    try {
      const tx = client.transaction();
      if (published) tx.createOrReplace(withoutSystemFields(published, newId));
      if (draft) tx.createOrReplace(withoutSystemFields(draft, `drafts.${newId}`));
      tx.delete(id).delete(`drafts.${id}`);
      await tx.commit();
      onComplete();
      router.navigateIntent("edit", { id: newId, type });
    } catch (e) {
      console.error(e);
      alert(`切換失敗：${(e as Error).message}`);
      setBusy(false);
      setConfirming(false);
    }
  };

  return {
    label: busy ? "切換中…" : toPrivate ? "改成私人" : "改成公開",
    icon: toPrivate ? LockIcon : UnlockIcon,
    tone: "caution",
    disabled: busy || (!draft && !published),
    onHandle: () => setConfirming(true),
    dialog: confirming && {
      type: "confirm",
      tone: "caution",
      message: toPrivate
        ? "改成私人後，這篇只會出現在需要登入的 /notes/private/ 底下；公開筆記裡連到它的 [[連結]] 會變成灰字。附件（PDF、圖片）的網址仍是公開的。確定要切換嗎？"
        : "改成公開後，任何人都能在 /notes/ 看到這篇，AI 工具也讀得到。確定要切換嗎？",
      onCancel: () => setConfirming(false),
      onConfirm: run,
    },
  };
};
