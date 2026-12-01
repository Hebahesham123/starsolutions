'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { BRAND_ASSETS } from '@/lib/admin/brand-assets';

export type BrandState = { ok?: string; error?: string };

const MAX = 15 * 1024 * 1024;
const TYPES: Record<string, string> = {
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  gif: 'image/gif', ico: 'image/x-icon', pdf: 'application/pdf',
};
const extOf = (name: string) => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();

async function requireAdmin() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, error: 'Your session has expired. Sign in again.' };
  const { data: admin } = await supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!admin) return { supabase, error: 'You do not have permission to do that.' };
  return { supabase };
}

const bucketHelp = (msg: string) =>
  /bucket|not found|row-level/i.test(msg) ? `${msg}. If the "brand" bucket is missing, run supabase/migrations/0007_brand_bucket.sql.` : msg;

/** Uploads a file to the "brand" bucket: replacing a known asset (same name) or adding a new one. */
export async function uploadBrandAsset(_prev: BrandState, formData: FormData): Promise<BrandState> {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose a file.' };
  if (file.size > MAX) return { error: 'Files must be under 15 MB.' };

  const target = String(formData.get('target') ?? '');
  const ext = extOf(file.name);
  if (!TYPES[ext]) return { error: `Allowed: ${Object.keys(TYPES).join(', ')}.` };

  let name: string;
  if (target) {
    if (!BRAND_ASSETS.some((a) => a.name === target)) return { error: 'Unknown asset.' };
    if (extOf(target) !== ext) return { error: `To replace ${target}, upload a .${extOf(target)} file.` };
    name = target;
  } else {
    const base = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'brand-file';
    name = `${base}.${ext}`;
  }

  const { error } = await supabase.storage.from('brand').upload(name, file, {
    contentType: TYPES[ext], cacheControl: '60', upsert: true,
  });
  if (error) return { error: bucketHelp(error.message) };
  revalidatePath('/admin/brand');
  return { ok: target ? `Replaced ${name}.` : `Added ${name}.` };
}

/** Removes an uploaded file. A replaced asset falls back to the site's own copy. */
export async function deleteBrandUpload(name: string): Promise<BrandState> {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };
  const { error } = await supabase.storage.from('brand').remove([name]);
  if (error) return { error: bucketHelp(error.message) };
  revalidatePath('/admin/brand');
  return { ok: `Removed ${name}.` };
}
