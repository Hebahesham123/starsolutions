'use client';

import * as React from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { deleteBrandUpload, uploadBrandAsset, type BrandState } from './actions';

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>{pending ? 'Uploading…' : 'Upload'}</button>;
}

/** Upload a replacement for an asset, or a new brand file. */
export function BrandUpload({ assets }: { assets: { name: string; title: string }[] }) {
  const [state, action] = useFormState<BrandState, FormData>(uploadBrandAsset, {});
  const formRef = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => { if (state?.ok) formRef.current?.reset(); }, [state]);
  return (
    <form ref={formRef} action={action} className="brand-upload">
      <label className="brand-upload-field">
        <span className="post-label">Replace or add</span>
        <select name="target" className="admin-select" defaultValue="">
          <option value="">Add as a new file</option>
          {assets.map((a) => <option key={a.name} value={a.name}>Replace: {a.title}</option>)}
        </select>
      </label>
      <label className="brand-upload-field">
        <span className="post-label">File (SVG, PNG, JPG, WebP, ICO, PDF, max 15 MB)</span>
        <input type="file" name="file" required accept=".svg,.png,.jpg,.jpeg,.webp,.gif,.ico,.pdf" />
      </label>
      <Submit />
      {state?.error && <p className="admin-alert is-error">{state.error}</p>}
      {state?.ok && <p className="admin-alert is-ok">{state.ok}</p>}
    </form>
  );
}

/** Removes an uploaded file, after a confirmation. */
export function RemoveUpload({ name, replaced }: { name: string; replaced: boolean }) {
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState('');
  return (
    <>
      <button
        type="button"
        className="brand-remove"
        disabled={pending}
        onClick={() => {
          const msg = replaced ? `Remove the uploaded ${name}? This page goes back to the site's own copy.` : `Delete ${name}?`;
          if (!window.confirm(msg)) return;
          start(async () => {
            try { const r = await deleteBrandUpload(name); if (r.error) setError(r.error); }
            catch { setError('Could not remove it. Try again.'); }
          });
        }}
      >
        {pending ? 'Removing…' : replaced ? 'Remove upload' : 'Delete'}
      </button>
      {error && <span className="post-error">{error}</span>}
    </>
  );
}
