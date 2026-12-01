import type { Metadata } from 'next';
import { rscSupabase } from '@/lib/admin/session';
import { BRAND_ASSETS, BRAND_GROUPS } from '@/lib/admin/brand-assets';
import { formatDate, cairoDateOf } from '@/lib/dates';
import { AdminHeader } from '../../AdminHeader';
import { BrandUpload, RemoveUpload } from './BrandUpload';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Brand assets' };

type Upload = { name: string; url: string; updated?: string; size?: number };

const kb = (n?: number) => (n ? (n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`) : '');
const uploadedOn = (u: Upload) => `Uploaded ${u.updated ? formatDate(cairoDateOf(u.updated), 'en') : ''}${u.size ? ` · ${kb(u.size)}` : ''}`;
const download = (url: string, name: string) => `${url}${url.includes('?') ? '&' : '?'}download=${encodeURIComponent(name)}`;

/**
 * Every logo and brand file of the site, to preview and download. Uploads go
 * to the "brand" bucket: a file with an asset's name replaces it here, any
 * other name is listed under "Other files". Admins only (dashboard layout).
 */
export default async function BrandAssetsPage() {
  const supabase = rscSupabase();
  const { data, error } = await supabase.storage.from('brand').list('', { limit: 500, sortBy: { column: 'name', order: 'asc' } });
  const uploads = new Map<string, Upload>();
  for (const f of data ?? []) {
    if (!f.name || f.name.startsWith('.')) continue;
    const { data: pub } = supabase.storage.from('brand').getPublicUrl(f.name);
    uploads.set(f.name, {
      name: f.name,
      url: pub.publicUrl,
      updated: f.updated_at ?? f.created_at ?? undefined,
      size: (f.metadata as { size?: number } | null)?.size,
    });
  }
  const known = new Set(BRAND_ASSETS.map((a) => a.name));
  const others = Array.from(uploads.values()).filter((u) => !known.has(u.name));

  return (
    <>
      <AdminHeader title="Brand assets" subtitle="Every logo and brand file of the site, ready to download." />
      <div className="admin-body">
        {error && (
          <p className="admin-alert is-warn">
            Uploads are not available yet ({error.message}). Run <code>supabase/migrations/0007_brand_bucket.sql</code> in the
            Supabase SQL editor. The files below can still be downloaded.
          </p>
        )}

        <div className="admin-card post-card-pad">
          <h2 className="post-sub-h">Upload</h2>
          <p className="admin-help">
            Replacing an asset changes the copy people download here. The files the live site itself uses (favicon,
            header logo, share images) ship with the site and change on the next deploy.
          </p>
          <BrandUpload assets={BRAND_ASSETS.map(({ name, title }) => ({ name, title }))} />
        </div>

        {BRAND_GROUPS.map((group) => (
          <section key={group} className="brand-group" aria-labelledby={`g-${group.replace(/\W+/g, '-')}`}>
            <h2 id={`g-${group.replace(/\W+/g, '-')}`} className="post-sub-h">{group}</h2>
            <div className="brand-grid">
              {BRAND_ASSETS.filter((a) => a.group === group).map((a) => {
                const up = uploads.get(a.name);
                const src = up ? `${up.url}?v=${encodeURIComponent(up.updated ?? '')}` : a.file;
                return (
                  <article key={a.name} className="brand-card">
                    <div className={`brand-preview is-${a.ground}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={a.title} loading="lazy" />
                    </div>
                    <div className="brand-meta">
                      <h3>{a.title}</h3>
                      <p className="admin-muted">{a.name}{a.note ? ` · ${a.note}` : ''}</p>
                      {up && <p className="brand-badge">{uploadedOn(up)}</p>}
                    </div>
                    <div className="brand-actions">
                      <a href={up ? download(up.url, a.name) : a.file} download={a.name} className="btn btn-primary btn-sm">Download</a>
                      {up && <a href={a.file} download={a.name} className="admin-link">Site copy</a>}
                      {up && <RemoveUpload name={a.name} replaced />}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}

        {others.length > 0 && (
          <section className="brand-group" aria-labelledby="g-other">
            <h2 id="g-other" className="post-sub-h">Other files</h2>
            <div className="brand-grid">
              {others.map((u) => (
                <article key={u.name} className="brand-card">
                  <div className="brand-preview is-check">
                    {/\.(svg|png|jpe?g|webp|gif|ico)$/i.test(u.name)
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={`${u.url}?v=${encodeURIComponent(u.updated ?? '')}`} alt={u.name} loading="lazy" />
                      : <span className="admin-muted">{u.name.split('.').pop()?.toUpperCase()}</span>}
                  </div>
                  <div className="brand-meta">
                    <h3>{u.name}</h3>
                    <p className="brand-badge">{uploadedOn(u)}</p>
                  </div>
                  <div className="brand-actions">
                    <a href={download(u.url, u.name)} className="btn btn-primary btn-sm">Download</a>
                    <RemoveUpload name={u.name} replaced={false} />
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
