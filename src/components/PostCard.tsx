import { FORWARD, vtName } from "./vt";
import { ViewTransition } from "react";
import Link from "next/link";
import type { PostMeta } from "@/sanity/types";
import type { Locale } from "@/i18n/config";

export function PostCard({ post, locale }: { post: PostMeta; locale: Locale }) {
  return (
    <Link
      href={`/${locale}/blog/${post.slug}`}
      transitionTypes={FORWARD}
      className="group flex items-start justify-between gap-4 py-4 transition-[background-color,padding] duration-200 hover:bg-card hover:pl-2"
    >
      <div>
        <ViewTransition name={vtName("post", post.slug)} share="morph">
          <p className="w-fit font-bold transition-colors group-hover:text-accent">{post.title}</p>
        </ViewTransition>
        {post.client && <p className="text-muted">{post.client}</p>}
        {post.summary && <p className="mt-1 text-muted">{post.summary}</p>}
        {post.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted">
            {post.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
        )}
      </div>
      {post.date && (
        <span className="shrink-0 text-muted">{post.date}</span>
      )}
    </Link>
  );
}
