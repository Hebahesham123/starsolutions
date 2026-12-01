'use client';

/**
 * If anything in the posts editor ever throws, show this instead of Next's
 * blank "Application error". The editor keeps a copy of the form in this
 * browser, so reopening the post offers to restore it.
 */
export default function PostsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="admin-body">
      <div className="admin-alert is-error">
        <strong>Something went wrong in the editor.</strong>
        <span>{error.message || 'Unexpected error.'}{error.digest ? ` (ref ${error.digest})` : ''}</span>
        <span>Your changes are backed up in this browser: open the post again and choose “Restore them”.</span>
      </div>
      <p style={{ marginTop: 12, display: 'flex', gap: 10 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={reset}>Try again</button>
        <a href="/admin/posts" className="btn btn-ghost btn-sm">All posts</a>
      </p>
    </div>
  );
}
