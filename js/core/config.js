// js/core/config.js
// Cấu hình kết nối Supabase duy nhất cho toàn bộ app.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';
import { clearCache } from './cache.js';

export const SUPABASE_URL = 'https://shgorgwdphqyxdfwufvu.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNoZ29yZ3dkcGhxeXhkZnd1ZnZ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg2NjMwMDgsImV4cCI6MjEwNDIzOTAwOH0.OdUuwrmC_Uc3pEL8pKHR9r_uvQIX_0-3Q5IT81I-XNw';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Mọi thao tác ghi (insert / update / delete / upsert / rpc) xóa bộ nhớ tạm khi bắt đầu VÀ khi xong,
// để số liệu tải sau đó luôn là số mới.
function clearAfter(builder) {
  const origThen = builder.then.bind(builder);
  builder.then = (res, rej) => { clearCache(); return origThen((r) => { clearCache(); return res ? res(r) : r; }, rej); };
  return builder;
}
const origFrom = supabase.from.bind(supabase);
supabase.from = (table) => {
  const b = origFrom(table);
  for (const m of ['insert', 'update', 'delete', 'upsert']) {
    const o = b[m].bind(b);
    b[m] = (...a) => { clearCache(); return clearAfter(o(...a)); };
  }
  return b;
};
const origRpc = supabase.rpc.bind(supabase);
supabase.rpc = (...a) => { clearCache(); return clearAfter(origRpc(...a)); };

export async function getCurrentProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();
  if (error) { console.error('getCurrentProfile', error); return null; }
  return data;
}
