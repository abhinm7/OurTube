"use client";

import Link from "next/link";
import { useState } from "react";
import { ShareButton } from "@/components/ShareButton";
import { formatDuration, formatRelativeDate } from "@/lib/format";
import type {
  UserProfile,
  VideoComment,
  VideoEngagement,
} from "@/lib/types";

interface WatchEngagementProps {
  videoId: string;
  title: string;
  description: string;
  creatorName: string;
  creatorAvatar: string | null;
  createdAt: string;
  duration: number;
  initialEngagement: VideoEngagement;
  currentUser: UserProfile | null;
}

function AvatarBadge({
  avatarUrl,
  name,
  size = "sm",
}: {
  avatarUrl: string | null;
  name: string;
  size?: "sm" | "md";
}) {
  const dims = size === "md" ? "h-9 w-9 text-xs" : "h-7 w-7 text-[10px]";
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        className={`${dims} shrink-0 rounded-full object-cover ring-1 ring-emerald-500/35`}
      />
    );
  }
  const initials =
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "GF";

  return (
    <span
      className={`${dims} flex shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-bold text-emerald-400 ring-1 ring-emerald-500/30`}
    >
      {initials}
    </span>
  );
}

export function WatchEngagement({
  videoId,
  title,
  description,
  creatorName,
  creatorAvatar,
  createdAt,
  duration,
  initialEngagement,
  currentUser,
}: WatchEngagementProps) {
  const [likeCount, setLikeCount] = useState(initialEngagement.likeCount);
  const [liked, setLiked] = useState(initialEngagement.liked);
  const [liking, setLiking] = useState(false);

  const [comments, setComments] = useState<VideoComment[]>(
    initialEngagement.comments
  );
  const [commentCount, setCommentCount] = useState(
    initialEngagement.commentCount
  );
  const [commentBody, setCommentBody] = useState("");
  const [guestName, setGuestName] = useState("");
  const [commentFocused, setCommentFocused] = useState(false);
  const [posting, setPosting] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(
    null
  );

  const handleToggleLike = async () => {
    if (liking) return;
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!prevLiked);
    setLikeCount(Math.max(0, prevCount + (prevLiked ? -1 : 1)));
    setLiking(true);

    try {
      const res = await fetch(`/api/videos/${videoId}/like`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          likeCount: number;
          liked: boolean;
        };
        setLikeCount(data.likeCount);
        setLiked(data.liked);
      } else {
        setLiked(prevLiked);
        setLikeCount(prevCount);
      }
    } catch {
      setLiked(prevLiked);
      setLikeCount(prevCount);
    } finally {
      setLiking(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed || posting) return;

    setPosting(true);
    setCommentError(null);
    try {
      const res = await fetch(`/api/videos/${videoId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: trimmed,
          guestName: currentUser ? undefined : guestName.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        comment?: VideoComment;
        commentCount?: number;
        error?: string;
      };
      if (!res.ok || !data.comment) {
        setCommentError(data.error || "Could not post comment.");
        return;
      }
      setComments((prev) => [data.comment!, ...prev]);
      setCommentCount(data.commentCount ?? comments.length + 1);
      setCommentBody("");
      setCommentFocused(false);
    } catch {
      setCommentError("Network error while posting comment.");
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setDeletingCommentId(commentId);
    try {
      const res = await fetch(
        `/api/videos/${videoId}/comments?commentId=${encodeURIComponent(
          commentId
        )}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = (await res.json()) as { commentCount: number };
        setComments((prev) => prev.filter((c) => c.id !== commentId));
        setCommentCount(data.commentCount);
      }
    } finally {
      setDeletingCommentId(null);
    }
  };

  return (
    <div className="mt-4">
      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
        {title}
      </h1>

      {/* Creator & YouTube-style Action Pills */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-2 font-medium text-zinc-100">
            <AvatarBadge avatarUrl={creatorAvatar} name={creatorName} size="md" />
            <span>{creatorName}</span>
          </span>
          <span>·</span>
          <span>{formatRelativeDate(createdAt)}</span>
          {duration > 0 && (
            <>
              <span>·</span>
              <span>{formatDuration(duration)}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleLike()}
            aria-pressed={liked}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
              liked
                ? "border-emerald-400/60 bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20"
                : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill={liked ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={liked ? 0 : 2}
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.633 10.25c.806 0 1.533-.446 2.031-1.08a9.041 9.041 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75a.75.75 0 0 1 .75-.75 2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282m0 0h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H13.48c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23H5.904m10.598-9.75H14.25M5.904 18.5c.083.205.173.405.27.602.197.4-.078.898-.523.898h-.908c-.889 0-1.713-.518-1.972-1.368a12 12 0 0 1-.521-3.507c0-1.553.295-3.036.831-4.398C3.387 9.953 4.167 9.5 5 9.5h1.053c.472 0 .745.556.5.96a8.958 8.958 0 0 0-1.302 4.665c0 1.194.232 2.333.654 3.375Z"
              />
            </svg>
            <span>{likeCount}</span>
          </button>

          <a
            href="#comments"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 0 1 .865-.501 48.172 48.172 0 0 0 3.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z"
              />
            </svg>
            <span>{commentCount}</span>
          </a>

          <ShareButton
            path={`/watch/${videoId}`}
            title={title}
            description={description}
            variant="watch"
          />
        </div>
      </div>

      {description && (
        <div className="mt-4 rounded-xl border border-emerald-500/15 bg-zinc-950/80 p-4 text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
          {description}
        </div>
      )}

      {/* YouTube-style Comments Section */}
      <section id="comments" className="mt-7 border-t border-white/10 pt-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            {commentCount} {commentCount === 1 ? "Comment" : "Comments"}
          </h2>
          {!currentUser && (
            <Link
              href="/profile"
              className="text-xs font-medium text-emerald-400 transition hover:text-emerald-300"
            >
              Sign in for your name &amp; DP →
            </Link>
          )}
        </div>

        {/* Add Comment Composer */}
        <form onSubmit={handleAddComment} className="mb-6 flex items-start gap-3">
          <AvatarBadge
            avatarUrl={currentUser?.avatarUrl ?? null}
            name={
              currentUser
                ? `${currentUser.firstName} ${currentUser.lastName}`
                : guestName || "Viewer"
            }
            size="md"
          />
          <div className="min-w-0 flex-1 space-y-2">
            {!currentUser && commentFocused && (
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Your name (optional, defaults to Viewer)"
                className="w-full max-w-xs rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
            )}
            <input
              type="text"
              value={commentBody}
              onFocus={() => setCommentFocused(true)}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Add a comment..."
              maxLength={1000}
              className="w-full border-b border-white/20 bg-transparent pb-2 text-sm text-white placeholder:text-zinc-500 transition focus:border-emerald-400 focus:outline-none"
            />
            {commentError && (
              <p className="text-xs text-red-400">{commentError}</p>
            )}
            {(commentFocused || commentBody.length > 0) && (
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCommentBody("");
                    setCommentFocused(false);
                    setCommentError(null);
                  }}
                  className="rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!commentBody.trim() || posting}
                  className="rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-40"
                >
                  {posting ? "Posting..." : "Comment"}
                </button>
              </div>
            )}
          </div>
        </form>

        {/* Comments List */}
        {comments.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No comments yet. Be the first to comment!
          </p>
        ) : (
          <div className="space-y-4">
            {comments.map((comment) => (
              <div key={comment.id} className="flex items-start gap-3">
                <AvatarBadge
                  avatarUrl={comment.authorAvatar}
                  name={comment.authorName}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      {comment.authorName}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {formatRelativeDate(comment.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-zinc-200">
                    {comment.body}
                  </p>
                </div>
                {comment.canDelete && (
                  <button
                    type="button"
                    disabled={deletingCommentId === comment.id}
                    onClick={() => void handleDeleteComment(comment.id)}
                    className="shrink-0 rounded-lg px-2 py-1 text-[11px] text-zinc-500 transition hover:bg-red-500/10 hover:text-red-300"
                  >
                    {deletingCommentId === comment.id ? "..." : "Delete"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
