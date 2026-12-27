// js/modules/hanggui.js — Tab "Hàng gửi" của MỘT dự án (kho tạm của dự án).
// Hàng gửi = hàng dự án trả về kho nhưng KHÔNG nhập kho sử dụng: hàng hư hỏng (chờ thanh lý) và
// hàng không phải của Trường Thịnh (chờ trả chủ). "Đã gửi" lấy từ phiếu chính thức dự án → kho;
// Số tồn gửi tính CỘNG DỒN theo dự án + chủng loại (qua mọi phiếu trả về); mỗi lần xuất ghi 1 dòng xử lý kèm ảnh/PDF (lưu R2 như phiếu giao nhận):
// hàng hư hỏng → Thanh lý hoặc Trả lại dự án; hàng không phải của TT → Trả chủ. Server chặn xuất vượt số còn.
import { supabase } from '../core/config.js';
import { fetchAll } from '../core/fetchAll.js';
import { esc, fmtDate, todayStr } from '../core/utils.js';
import { openModal, closeModal } from '../core/modal.js';
import { putToWorker, viewAttachment } from '../core/attachments.js';
import { enhanceSelect } from '../core/searchSelect.js';

export const LOAI = {
  hu_hong: { title: 'Hàng hư hỏng', act: 'Thanh lý', done: 'Đã xử lý', col: 'qty_thanh_ly',
    acts: [{ k: 'thanh_ly', label: 'Thanh lý' }, { k: 'tra_du_an', label: 'Trả lại dự án' }] },
  ngoai: { title: 'Không phải của Trường Thịnh', act: 'Trả chủ', done: 'Đã xử lý', col: 'qty_tra_lai',
    acts: [{ k: 'tra_chu', label: 'Trả chủ' }] },
};
export const ACT_LABEL = { thanh_ly: 'Thanh lý', tra_chu: 'Trả chủ', tra_du_an: 'Trả lại dự án' };
export const actOf = (e) => e.hanh_dong ?? (e.loai === 'hu_hong' ? 'thanh_ly' : 'tra_chu');
// Ai được ghi xuất trả: Admin, Sale (dự án được gán), Kho, Điều phối
export const CAN_ACT = ['admin', 'sale', 'kho', 'dieu_phoi'];
const fmtQty = (n) => Number(n).toLocaleString('vi-VN');

// Trả về { rows: [{project_id, category_id, loai, gui, xl, con}], events, cats, projects }
// projectId = null → tất cả dự án (cho màn Kho tạm của kho).
export async function loadHangGui(projectId) {
  const qn = fetchAll(() => {
    const q = supabase.from('transfer_notes')
      .select('from_location_id, transfer_note_items(category_id, qty_thanh_ly, qty_tra_lai)')
      .eq('from_location_type', 'du_an').eq('to_location_type', 'kho').eq('status', 'chinh_thuc');
    return projectId ? q.eq('from_location_id', projectId) : q;
  });
  const qe = fetchAll(() => {
    const q = supabase.from('hang_gui_xu_ly').select('*, hang_gui_files(id, ten, r2_key)').order('ngay', { ascending: false }).order('created_at', { ascending: false });
    return projectId ? q.eq('project_id', projectId) : q;
  });
  const [{ data: notes, error: e1 }, { data: events, error: e2 }, { data: cats }, { data: projects }] = await Promise.all([
    qn, qe,
    supabase.from('categories').select('id, name, unit, group_id, sort_order'),
    supabase.from('projects').select('id, name'),
  ]);
  if (e1 || e2) throw (e1 || e2);
  const map = new Map();
  const get = (p, c, l) => {
    const k = `${p}|${c}|${l}`;
    if (!map.has(k)) map.set(k, { project_id: p, category_id: c, loai: l, gui: 0, xl: 0, con: 0 });
    return map.get(k);
  };
  (notes ?? []).forEach(n => (n.transfer_note_items ?? []).forEach(it => {
    Object.keys(LOAI).forEach(l => { const q = Number(it[LOAI[l].col]) || 0; if (q) get(n.from_location_id, it.category_id, l).gui += q; });
  }));
  (events ?? []).forEach(e => { get(e.project_id, e.category_id, e.loai).xl += Number(e.so_luong); });
  const rows = [...map.values()].map(r => ({ ...r, con: r.gui - r.xl }));
  return { rows, events: events ?? [], cats: cats ?? [], projects: projects ?? [] };
}


// Gom các dòng xử lý cùng phiếu (phieu_id) thành 1 phiếu; dòng cũ chưa có phieu_id = 1 phiếu riêng.
export function groupEvents(events) {
  const m = new Map();
  (events ?? []).forEach(e => {
    const k = e.phieu_id ?? e.id;
    if (!m.has(k)) m.set(k, { key: k, project_id: e.project_id, ngay: e.ngay, hd: actOf(e), loai: e.loai, bien_so: e.bien_so, so_phieu: e.so_phieu, nguoi_giao: e.nguoi_giao, quan_ly_xuat: e.quan_ly_xuat, transport_fee: e.transport_fee, ghi_chu: e.ghi_chu, by: e.created_by_name, created_at: e.created_at, lines: [], ids: [], files: [] });
    const g = m.get(k);
    g.lines.push({ category_id: e.category_id, so_luong: Number(e.so_luong) });
    g.ids.push(e.id);
    (e.hang_gui_files ?? []).forEach(f => g.files.push(f));
  });
  return [...m.values()];
}

// Phiếu xuất trả — giao diện & thông tin như phiếu giao nhận (PGN): số phiếu theo giấy, ngày ký, nơi xuất / nơi nhận,
// dòng hàng (mã TB, tên, ĐVT, còn, SL), thông tin vận chuyển (người giao, quản lý duyệt, xe, loại xe, đơn vị vận chuyển, phí).
// 1 phiếu = 1 xe, nhiều chủng loại. pid cố định (tab Hàng gửi của dự án) hoặc null (màn Kho tạm: chọn dự án trong phiếu).
export async function openPhieuXuat({ hd, allRows, cats, projects, pid, profile, onDone }) {
  const l = hd === 'tra_chu' ? 'ngoai' : 'hu_hong';
  const L = LOAI[l], act = ACT_LABEL[hd], traDuAn = hd === 'tra_du_an';
  const catOf = new Map(cats.map(c => [c.id, c]));
  const pname = (id) => projects.find(p => p.id === id)?.name ?? '?';
  const avail = (p) => allRows.filter(r => r.loai === l && r.project_id === p && r.con > 0)
    .sort((a, b) => (catOf.get(a.category_id)?.name ?? '').localeCompare(catOf.get(b.category_id)?.name ?? '', 'vi'));
  const projIds = [...new Set(allRows.filter(r => r.loai === l && r.con > 0).map(r => r.project_id))]
    .sort((a, b) => pname(a).localeCompare(pname(b), 'vi'));
  if (!projIds.length || (pid && !projIds.includes(pid))) { alert('Không còn hàng ở kho tạm để ' + act.toLowerCase() + '.'); return; }
  let curPid = pid ?? projIds[0];

  const [{ data: vt }, { data: tc }, { data: cv }] = await Promise.all([
    supabase.from('vehicle_types').select('*').order('name'),
    supabase.from('transport_carriers').select('*').order('name'),
    supabase.from('company_vehicles').select('id, bien_so').order('bien_so'),
  ]);
  const vehicleTypes = vt ?? [], carriers = tc ?? [], companyVehicles = cv ?? [];
  const nhanText = () => traDuAn ? pname(curPid) : hd === 'thanh_ly' ? 'Đơn vị thanh lý (ghi ở Ghi chú)' : 'Chủ hàng (ghi ở Ghi chú)';
  const ro = 'readonly style="width:100%;background:var(--bg);"';

  openModal({
    title: `Phiếu ${act.toLowerCase()} — ${L.title.toLowerCase()}`,
    wide: 'xl',
    bodyHtml: `
      <div class="field-row">
        <div class="field"><label>Số phiếu (theo đúng số ghi trên giấy tại hiện trường)</label><input type="text" id="hgSo" placeholder="VD: 0006302"></div>
        <div class="field"><label>Ngày ký phiếu</label><input type="date" id="hgNgay" value="${todayStr()}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Nơi xuất</label>${pid
          ? `<input type="text" ${ro} value="Kho tạm — ${esc(pname(pid))}">`
          : `<select id="hgProj" style="width:100%;">${projIds.map(id => `<option value="${id}">Kho tạm — ${esc(pname(id))}</option>`).join('')}</select>`}</div>
        <div class="field"><label>Nơi nhận</label><input type="text" id="hgNhan" ${ro} value="${esc(nhanText())}"></div>
      </div>
      <div class="field">
        <label>Dòng hàng <span style="font-weight:400;color:var(--ink-soft);">(số "Còn" = tồn kho tạm của dự án, cộng dồn mọi phiếu trả về)</span></label>
        <table id="hgTable" style="margin-top:6px;">
          <thead><tr><th style="width:40px;">STT</th><th style="width:96px;">Mã TB</th><th>Tên hàng &amp; quy cách</th><th style="width:80px;">ĐVT</th><th class="num" style="width:100px;">Còn</th><th class="num" style="width:130px;">SL xuất</th><th style="width:60px;"></th></tr></thead>
          <tbody id="hgLines"></tbody>
        </table>
        <button class="btn secondary small" type="button" id="hgAdd" style="margin-top:8px;">+ Thêm dòng</button>
        ${traDuAn ? '<div class="muted" style="margin-top:8px;font-size:13px;">Hàng được cộng lại vào số liệu tài sản của dự án; không tính tiền thuê.</div>' : ''}
      </div>

      <details class="fold" open><summary style="cursor:pointer;font-weight:600;margin:6px 0 12px;">Thông tin vận chuyển</summary>
      <div class="field-row">
        <div class="field"><label>Người giao (bên xuất)</label><input type="text" id="hgNguoiGiao" placeholder="Tên người giao"></div>
        <div class="field"><label>Quản lý duyệt (bên xuất)</label><input type="text" id="hgQuanLy" placeholder="Tên quản lý"></div>
      </div>
      <div class="field"><label>Xe vận chuyển</label>
        <select id="hgVcType"><option value="congty">Xe Trường Thịnh</option><option value="ngoai">Xe thuê ngoài (tự đánh số xe)</option></select></div>
      <div class="field-row" style="grid-template-columns:1fr 1fr;">
        <div class="field"><label>Số xe</label>
          <select id="hgCompanyVehicle"><option value="">— Chọn xe —</option>${companyVehicles.map(v => `<option value="${v.id}">${esc(v.bien_so)}</option>`).join('')}</select>
          <input type="text" id="hgBienSo" placeholder="VD: 50E-123.45" style="display:none;"></div>
        <div class="field"><label>Loại xe / tải trọng</label><select id="hgLoaiXe"><option value="">— Chọn —</option>${vehicleTypes.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}<option value="khac">Khác (khai báo riêng)</option></select></div>
      </div>
      <div class="field" id="hgLoaiKhacWrap" style="display:none;"><label>Loại xe khác — ghi rõ</label><input type="text" id="hgLoaiKhac" placeholder="VD: Xe cẩu 25T"></div>
      <div class="field" id="hgNhaXeWrap" style="display:none;"><label>Đơn vị vận chuyển (nếu có)</label><select id="hgNhaXe"><option value="">— Không chọn —</option>${carriers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Phí vận chuyển (chỉ ghi nhận trên phiếu)</label><input type="number" id="hgFee" placeholder="VD: 5000000"></div>
      </details>

      <div class="field"><label>Ghi chú</label><input type="text" id="hgNote" placeholder="${l === 'ngoai' ? 'Trả cho ai, biên bản...' : traDuAn ? 'Người nhận tại dự án, lý do...' : 'Đơn vị thu mua phế liệu, biên bản...'}"></div>
      <div class="field"><label>File đính kèm (phiếu ký scan, ảnh giao nhận)</label><input type="file" id="hgFiles" style="width:100%;" multiple accept="image/*,application/pdf"></div>
      <div id="hgErr" class="error-box" style="display:none;"></div>`,
    footerHtml: `<button class="btn secondary" id="hgCancel">Hủy</button><button class="btn" id="hgSave">Lưu phiếu ${act.toLowerCase()}</button>`,
    onMount: (dlg) => {
      const box = dlg.querySelector('#hgLines');
      const err = (m) => { const e = dlg.querySelector('#hgErr'); e.textContent = m; e.style.display = m ? 'block' : 'none'; };
      const opts = (selected) => avail(curPid).map(r => { const c = catOf.get(r.category_id); return `<option value="${r.category_id}" data-ma="${esc(c?.code ?? '')}" data-tag="${esc(c?.code ?? '')}"${r.category_id === selected ? ' selected' : ''}>${esc(c?.name ?? '?')}</option>`; }).join('');
      const conOf = (cat) => avail(curPid).find(r => r.category_id === cat)?.con ?? 0;
      const renum = () => [...box.children].forEach((r, i) => { r.querySelector('.stt').textContent = i + 1; });
      function addLine() {
        const used = new Set([...box.querySelectorAll('.hg-cat')].map(x => x.value));
        const first = avail(curPid).find(r => !used.has(r.category_id))?.category_id;
        if (!first) { err('Đã chọn hết các chủng loại còn hàng.'); return; }
        err('');
        const row = document.createElement('tr');
        row.innerHTML = `<td class="stt"></td><td class="hg-ma ma-tb"></td>
          <td data-l="Tên hàng"><select class="hg-cat">${opts(first)}</select></td>
          <td class="hg-unit"></td><td class="num hg-con" data-l="Còn"></td>
          <td data-l="SL xuất"><input type="number" class="hg-qty" min="1" value="${conOf(first)}"></td>
          <td class="hg-del-td"><button class="btn secondary small hg-del" type="button" style="padding:2px 8px;">Xóa</button></td>`;
        box.appendChild(row);
        const sel = row.querySelector('.hg-cat'), qty = row.querySelector('.hg-qty');
        const info = () => { const c = catOf.get(sel.value); row.querySelector('.hg-ma').textContent = c?.code || '—'; row.querySelector('.hg-unit').textContent = c?.unit ?? ''; row.querySelector('.hg-con').textContent = fmtQty(conOf(sel.value)); };
        sel.addEventListener('change', () => { qty.value = conOf(sel.value); info(); });
        enhanceSelect(sel, { placeholder: 'Gõ mã hoặc tên để lọc…' });
        row.querySelector('.hg-del').addEventListener('click', () => { row.remove(); renum(); });
        info(); renum();
      }
      addLine();
      dlg.querySelector('#hgAdd').addEventListener('click', addLine);
      dlg.querySelector('#hgProj')?.addEventListener('change', (e) => { curPid = e.target.value; box.innerHTML = ''; dlg.querySelector('#hgNhan').value = nhanText(); addLine(); });
      dlg.querySelector('#hgVcType').addEventListener('change', (e) => {
        const ct = e.target.value === 'congty';
        dlg.querySelector('#hgCompanyVehicle').style.display = ct ? '' : 'none';
        dlg.querySelector('#hgBienSo').style.display = ct ? 'none' : '';
        dlg.querySelector('#hgNhaXeWrap').style.display = ct ? 'none' : 'block';
      });
      dlg.querySelector('#hgLoaiXe').addEventListener('change', (e) => { dlg.querySelector('#hgLoaiKhacWrap').style.display = e.target.value === 'khac' ? 'block' : 'none'; });
      dlg.querySelector('#hgCancel').addEventListener('click', closeModal);

      let saving = false;
      dlg.querySelector('#hgSave').addEventListener('click', async (ev) => {
        if (saving) return;
        const so_phieu = dlg.querySelector('#hgSo').value.trim();
        if (!so_phieu) return err('Nhập số phiếu theo đúng giấy tại hiện trường.');
        const lines = [...box.children].map(r => ({ cat: r.querySelector('.hg-cat').value, qty: parseFloat(r.querySelector('.hg-qty').value) || 0 }));
        if (!lines.length) return err('Thêm ít nhất 1 dòng hàng.');
        if (new Set(lines.map(x => x.cat)).size !== lines.length) return err('Có chủng loại bị chọn 2 lần — gộp thành 1 dòng.');
        for (const x of lines) {
          const con = conOf(x.cat);
          if (x.qty <= 0 || x.qty > con) return err(`${catOf.get(x.cat)?.name ?? ''}: số lượng phải từ 1 đến ${fmtQty(con)}.`);
        }
        // xe: giống PGN
        const ct = dlg.querySelector('#hgVcType').value === 'congty';
        let nha_xe_id = null, bien_so = null, company_vehicle_id = null, loai_xe_id = null, loai_xe_khac = null;
        const lx = dlg.querySelector('#hgLoaiXe').value;
        if (lx === 'khac') { loai_xe_khac = dlg.querySelector('#hgLoaiKhac').value.trim() || null; if (!loai_xe_khac) return err('Nhập loại xe khác (ghi rõ).'); }
        else loai_xe_id = lx || null;
        if (ct) { company_vehicle_id = dlg.querySelector('#hgCompanyVehicle').value || null; bien_so = companyVehicles.find(v => v.id === company_vehicle_id)?.bien_so ?? null; }
        else { nha_xe_id = dlg.querySelector('#hgNhaXe').value || null; bien_so = dlg.querySelector('#hgBienSo').value.trim() || null; }
        if ((loai_xe_id || loai_xe_khac) && !bien_so) return err('Nhập / chọn số xe.');

        saving = true;
        const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Đang lưu...';
        try {
          const { data: dup } = await supabase.from('hang_gui_xu_ly').select('id').eq('so_phieu', so_phieu).limit(1);
          if (dup?.length) throw new Error(`Số phiếu ${so_phieu} đã dùng cho một phiếu xuất trả khác.`);
          const phieu_id = crypto.randomUUID();
          const common = {
            project_id: curPid, loai: l, hanh_dong: hd, phieu_id, so_phieu,
            ngay: dlg.querySelector('#hgNgay').value || todayStr(), ghi_chu: dlg.querySelector('#hgNote').value.trim() || null,
            nguoi_giao: dlg.querySelector('#hgNguoiGiao').value.trim() || null, quan_ly_xuat: dlg.querySelector('#hgQuanLy').value.trim() || null,
            nha_xe_id, company_vehicle_id, loai_xe_id, loai_xe_khac, bien_so,
            transport_fee: parseFloat(dlg.querySelector('#hgFee').value) || null,
            created_by: profile.id, created_by_name: profile.full_name ?? profile.email ?? null,
          };
          const { data: xs, error } = await supabase.from('hang_gui_xu_ly').insert(lines.map(x => ({ ...common, category_id: x.cat, so_luong: x.qty }))).select('id');
          if (error) throw error;
          const firstId = (Array.isArray(xs) ? xs[0] : xs)?.id;
          for (const f of Array.from(dlg.querySelector('#hgFiles').files)) {
            const key = `hang-gui/${firstId}/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`;
            await putToWorker(key, f);
            const { error: fe } = await supabase.from('hang_gui_files').insert({ xu_ly_id: firstId, ten: f.name, r2_key: key, mime: f.type, size_bytes: f.size, uploaded_by: profile.id });
            if (fe) throw fe;
          }
          closeModal(); onDone();
        } catch (e) { saving = false; btn.disabled = false; btn.textContent = `Lưu phiếu ${act.toLowerCase()}`; err('Lỗi: ' + e.message); }
      });
    },
  });
}

// Bảng lịch sử xử lý (gom theo phiếu). withProject: thêm cột Dự án (màn Kho tạm).
export function historyTable(groups, { catOf, pname, canAct, withProject }) {
  const cols = 6 + (withProject ? 1 : 0) + (canAct ? 1 : 0);
  return `<table><thead><tr><th>Số phiếu</th><th>Ngày</th>${withProject ? '<th>Dự án</th>' : ''}<th>Việc</th><th>Chủng loại · SL</th><th class="hide-sm">Xe / ghi chú</th><th>Ảnh</th>${canAct ? '<th></th>' : ''}</tr></thead>
    <tbody>${groups.map(g => `<tr><td><b>${esc(g.so_phieu ?? '')}</b></td><td>${fmtDate(g.ngay)}</td>${withProject ? `<td>${esc(pname(g.project_id))}</td>` : ''}
      <td>${ACT_LABEL[g.hd]}</td>
      <td>${g.lines.map(x => `${esc(catOf.get(x.category_id)?.name ?? '?')} · <b>${fmtQty(x.so_luong)}</b>`).join('<br>')}</td>
      <td class="hide-sm">${[g.bien_so, g.nguoi_giao ? 'giao: ' + g.nguoi_giao : '', g.ghi_chu].filter(Boolean).map(esc).join(' · ')}</td>
      <td>${g.files.map(f => `<a href="#" data-view="${esc(f.r2_key)}" title="${esc(f.ten)}">📎</a>`).join(' ')}</td>
      ${canAct ? `<td><button class="btn secondary small" data-del="${g.key}">Xóa</button></td>` : ''}</tr>`).join('')
      || `<tr><td colspan="${cols}" class="empty-state">Chưa xử lý lần nào</td></tr>`}</tbody></table>`;
}

// Gắn sự kiện xem ảnh + xóa phiếu cho bảng lịch sử
export function bindHistory(container, groups, rerender) {
  container.querySelectorAll('[data-view]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); viewAttachment(a.dataset.view); }));
  container.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    const g = groups.find(x => String(x.key) === b.dataset.del);
    if (!g || !confirm('Xóa phiếu xuất trả này? Số lượng sẽ trả về "Còn".')) return;
    const { error } = await supabase.from('hang_gui_xu_ly').delete().in('id', g.ids);
    if (error) { alert('Lỗi: ' + error.message); return; }
    g.files.forEach(f => import('../core/attachments.js').then(m => m.deleteFromWorker(f.r2_key)));
    rerender();
  }));
}

export async function render(container, profile, isStale = () => false, opts = {}) {
  const pid = opts.projectId;
  container.innerHTML = '<div class="loading">Đang tải...</div>';
  let data;
  try { data = await loadHangGui(pid); }
  catch (err) {
    container.innerHTML = `<div class="error-box">Lỗi tải hàng gửi: ${esc(err.message)}${/hang_gui_xu_ly/.test(err.message) ? ' — chạy SQL 2026-12-17_hang-gui.sql trước.' : ''}</div>`;
    return;
  }
  if (isStale()) return;
  const canAct = CAN_ACT.includes(profile.role);
  const catOf = new Map(data.cats.map(c => [c.id, c]));
  const pname = (id) => data.projects.find(p => p.id === id)?.name ?? '?';
  const rerender = () => render(container, profile, isStale, opts);

  const tot = (l) => data.rows.filter(r => r.loai === l).reduce((s, r) => ({ gui: s.gui + r.gui, xl: s.xl + r.xl, con: s.con + r.con }), { gui: 0, xl: 0, con: 0 });
  const block = (l) => {
    const L = LOAI[l], t = tot(l);
    const rs = data.rows.filter(r => r.loai === l && (r.gui || r.xl))
      .sort((a, b) => (catOf.get(a.category_id)?.name ?? '').localeCompare(catOf.get(b.category_id)?.name ?? '', 'vi'));
    return `<div class="panel" style="margin-bottom:12px;">
      <div class="panel-head" style="flex-wrap:wrap;gap:8px;"><h3 style="margin:0;font-size:.95rem;">${L.title}</h3>
        <span style="font-size:.82rem;color:var(--ink-soft);">Còn ${fmtQty(t.con)} · Đã gửi ${fmtQty(t.gui)} · ${L.done} ${fmtQty(t.xl)}</span>
        ${canAct && t.con > 0 ? `<span style="display:flex;gap:6px;flex-wrap:wrap;width:100%;">${L.acts.map(a => `<button class="btn small" data-phieu="${a.k}">+ Phiếu ${a.label.toLowerCase()}</button>`).join('')}</span>` : ''}</div>
      <div class="panel-body" style="padding:0;"><table>
        <thead><tr><th>Chủng loại</th><th class="num">Đã gửi</th><th class="num">${L.done}</th><th class="num">Còn</th></tr></thead>
        <tbody>${rs.map(r => `<tr><td>${esc(catOf.get(r.category_id)?.name ?? '?')}</td>
          <td class="num">${fmtQty(r.gui)}</td><td class="num">${fmtQty(r.xl)}</td>
          <td class="num"><b style="${r.con < 0 ? 'color:var(--red-dark);' : ''}">${fmtQty(r.con)}</b></td></tr>`).join('')
          || '<tr><td colspan="4" class="empty-state">Chưa có hàng gửi</td></tr>'}</tbody></table></div></div>`;
  };

  const groups = groupEvents(data.events);
  container.innerHTML = `
    ${block('hu_hong')}${block('ngoai')}
    <div class="panel"><div class="panel-head"><h3 style="margin:0;font-size:.95rem;">Lịch sử xử lý</h3></div>
      <div class="panel-body" style="padding:0;">${historyTable(groups, { catOf, pname, canAct, withProject: false })}</div></div>`;

  bindHistory(container, groups, rerender);
  container.querySelectorAll('[data-phieu]').forEach(b => b.addEventListener('click', () =>
    openPhieuXuat({ hd: b.dataset.phieu, allRows: data.rows, cats: data.cats, projects: data.projects, pid, profile, onDone: rerender })));
}
