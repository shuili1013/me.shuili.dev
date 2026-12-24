import { useEffect, useState } from "react";
import { set, useFormValue, type StringInputProps } from "sanity";
import { Button, Card, Flex, Stack, Text } from "@sanity/ui";

const SITE = "https://me.shuili.dev";

/** Random, unguessable link key (URL-safe). */
export function newShareKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

// Shows the share link for a private note, with copy / regenerate. The key is
// created the first time sharing is turned on.
export function ShareLinkInput(props: StringInputProps) {
  const { value, onChange } = props;
  const enabled = useFormValue(["shareEnabled"]) === true;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (enabled && !value) onChange(set(newShareKey()));
  }, [enabled, value, onChange]);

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
    <Stack space={2}>
      <Card padding={3} radius={2} border>
        <Text size={1} style={{ wordBreak: "break-all", fontFamily: "monospace" }}>
          {url}
        </Text>
      </Card>
      <Flex gap={2}>
        <Button
          mode="ghost"
          text={copied ? "已複製" : "複製連結"}
          onClick={() => {
            navigator.clipboard.writeText(url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        />
        <Button
          mode="ghost"
          tone="caution"
          text="重新產生連結"
          onClick={() => {
            if (confirm("舊連結會失效（發佈並等網站重建後）。確定要重新產生嗎？")) {
              onChange(set(newShareKey()));
            }
          }}
        />
      </Flex>
    </Stack>
  );
}
