import { useEffect, useState } from "react";
import { set, useFormValue, type StringInputProps } from "sanity";
import { Button, Card, Flex, Stack, Text } from "@sanity/ui";
import { CopyIcon, RefreshIcon } from "@sanity/icons";

const SITE = "https://me.shuili.dev";

/** Random, unguessable link key (URL-safe, no look-alike characters). */
export function newShareKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

// Shows the share link for a private note, with copy / regenerate. The key is
// created the first time sharing is turned on. Regenerating asks inline (no
// browser confirm dialog, which some browsers / embedded views suppress).
export function ShareLinkInput(props: StringInputProps) {
  const { value, onChange, readOnly } = props;
  const enabled = useFormValue(["shareEnabled"]) === true;
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [regenerated, setRegenerated] = useState(false);

  useEffect(() => {
    if (enabled && !value && !readOnly) onChange(set(newShareKey()));
  }, [enabled, value, readOnly, onChange]);

  if (!value) {
    return (
      <Card padding={3} radius={2} tone="transparent" border>
        <Text size={1} muted>
          開啟「用連結分享」後會自動產生連結。
        </Text>
      </Card>
    );
  }

  const url = `${SITE}/zh-TW/s/${value}/`;
  return (
    <Stack space={3}>
      <Card padding={3} radius={2} border tone={regenerated ? "positive" : "default"}>
        <Text size={1} style={{ wordBreak: "break-all", fontFamily: "monospace" }}>
          {url}
        </Text>
      </Card>
      {regenerated && (
        <Text size={1} muted>
          已產生新連結。發佈並等網站重建後，舊連結就會失效。
        </Text>
      )}
      {confirming ? (
        <Card padding={3} radius={2} tone="caution" border>
          <Stack space={3}>
            <Text size={1}>
              重新產生後，舊連結會失效（發佈並等網站重建後生效），已經拿到舊連結的人要用新連結才能打開。
            </Text>
            <Flex gap={2}>
              <Button
                tone="caution"
                text="確定重新產生"
                onClick={() => {
                  onChange(set(newShareKey()));
                  setConfirming(false);
                  setRegenerated(true);
                }}
              />
              <Button mode="ghost" text="取消" onClick={() => setConfirming(false)} />
            </Flex>
          </Stack>
        </Card>
      ) : (
        <Flex gap={2}>
          <Button
            mode="ghost"
            icon={CopyIcon}
            text={copied ? "已複製" : "複製連結"}
            onClick={async () => {
              if (await copy(url)) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
          />
          <Button
            mode="ghost"
            tone="caution"
            icon={RefreshIcon}
            text="重新產生連結"
            disabled={readOnly}
            onClick={() => setConfirming(true)}
          />
        </Flex>
      )}
    </Stack>
  );
}
