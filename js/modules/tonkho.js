// js/modules/tonkho.js — Tab "Tồn kho" của MỘT dự án: số lượng thiết bị đang ở dự án,
// tính từ các phiếu giao nhận (phiếu tạm theo số kho ghi, phiếu chính thức theo số xác nhận), lọc được theo ngày bất kỳ.
import { supabase } from '../core/config.js';
import { fetchAll } from '../core/fetchAll.js';
import { esc, todayStr } from '../core/utils.js';
import { applyFlows, loadHangGuiReturns, loadHaoHutDeductions } from '../core/stockFlow.js';

const fmtQty = (n) => Number(n).toLocaleString('vi-VN');

export async function render(container, profile, isStale = () => false, opts = {}) {
  const pid = opts.projectId;
  container.innerHTML = '<div class="loading">Đang tải...</div>';
  const sel = 'code, status, ngay_ky, from_location_type, from_location_id, to_location_type, to_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan, qty_tra_lai, qty_thanh_ly)';
  const [{ data: cats }, { data: a1, error: e1 }, { data: a2, error: e2 }, hgRet, hhDed] = await Promise.all([
    supabase.from('categories').select('id, name, unit, group_id, sort_order').order('sort_order', { ascending: true, nullsFirst: false }).order('name'),
    fetchAll(() => supabase.from('transfer_notes').select(sel).eq('to_location_type', 'du_an').eq('to_location_id', pid).in('status', ['tam', 'chinh_thuc'])),
    fetchAll(() => supabase.from('transfer_notes').select(sel).eq('from_location_type', 'du_an').eq('from_location_id', pid).in('status', ['tam', 'chinh_thuc'])),
    loadHangGuiReturns(pid),
    loadHaoHutDeductions(pid),
  ]);
  if (isStale()) return;
  if (e1 || e2) { container.innerHTML = `<div class="error-box">Lỗi tải tồn kho: ${esc((e1 || e2).message)}</div>`; return; }

  const events = [];   // { ngay, cat, delta } — phiếu tạm tính theo số kho ghi, phiếu chính thức theo số xác nhận
  const byId = new Map(); [...(a1 ?? []), ...(a2 ?? [])].forEach(n => byId.set(n.code + '|' + n.ngay_ky + '|' + n.from_location_id + '|' + n.to_location_id, n));
  [...byId.values(), ...hgRet, ...hhDed].forEach(n => applyFlows([n], { onProj: (cat, projId, delta) => { if (projId === pid && delta) events.push({ ngay: n.ngay_ky, cat, delta }); } }));
  const sorted = [...(cats ?? [])].sort((a, b) => (a.group_id ?? '').localeCompare(b.group_id ?? '') || (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || a.name.localeCompare(b.name, 'vi'));

  container.innerHTML = `
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
      <label style="font-size:.85rem;">Tồn đến hết ngày</label>
      <input type="date" id="tkDate" value="${todayStr()}" style="width:auto;">
      <button class="btn secondary small" id="tkToday">Hôm nay</button>
      <label style="font-size:.85rem;display:flex;gap:5px;align-items:center;margin-left:auto;"><input type="checkbox" id="tkZero" style="width:auto;"> Hiện cả chủng loại tồn 0</label>
    </div>
    <div id="tkBody"></div>`;

  const draw = () => {
    const asOf = container.querySelector('#tkDate').value || todayStr();
    const showZero = container.querySelector('#tkZero').checked;
    const stock = {};
    events.forEach(e => { if (e.ngay <= asOf) stock[e.cat] = (stock[e.cat] ?? 0) + e.delta; });
    let stt = 0, last = null, rows = '';
    sorted.forEach(c => {
      const q = stock[c.id] ?? 0;
      if (!q && !showZero) return;
      if (c.group_id !== last) { last = c.group_id; rows += `<tr><td colspan="4" style="background:var(--gray-tint);font-weight:600;font-size:.76rem;color:var(--ink-soft);">NHÓM ${esc(c.group_id ?? '')}</td></tr>`; }
      stt += 1;
      rows += `<tr><td>${stt}</td><td>${esc(c.name)}</td><td>${esc(c.unit ?? '')}</td>
        <td class="num"><b style="${q < 0 ? 'color:var(--red-dark);' : ''}">${fmtQty(q)}</b></td></tr>`;
    });
    container.querySelector('#tkBody').innerHTML = `<div class="panel"><div class="panel-body" style="padding:0;"><table>
      <thead><tr><th>STT</th><th>Chủng loại</th><th>ĐVT</th><th class="num">Số lượng tồn</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="empty-state">Dự án chưa có hàng tồn tại thời điểm này</td></tr>'}</tbody></table></div></div>`;
  };
  container.querySelector('#tkDate').addEventListener('change', draw);
  container.querySelector('#tkZero').addEventListener('change', draw);
  container.querySelector('#tkToday').addEventListener('click', () => { container.querySelector('#tkDate').value = todayStr(); draw(); });
  draw();
}
