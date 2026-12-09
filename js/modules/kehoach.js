// js/modules/kehoach.js
// "Kế hoạch tổng" mở trước (cho BGD), sắp theo Nhóm A-E. Tab "Cập nhật kế hoạch"
// dành cho Sale: chọn 1 dự án -> bảng lưới kiểu Excel, hiện ĐỦ mọi chủng loại
// (không chỉ cái đang có), có cột "Tổng dự án cần" (Sale hỏi công trình rồi
// điền vào) để biết đã cấp được bao nhiêu %, rồi mới lên kế hoạch nhập thêm/trả
// bớt theo từng mốc "Tháng X - 2 tuần đầu/sau".
import { supabase } from '../core/config.js';
import { fmtNum, todayStr, esc } from '../core/utils.js';
import { openModal, closeModal } from '../core/modal.js';

// Dùng ngày GIỜ ĐỊA PHƯƠNG (toISOString đổi sang UTC làm lùi 1 ngày ở Việt Nam → sai mốc 1–15 / 16–cuối tháng)
function isoDate(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

// 3 tháng tới, mỗi tháng chia 2 nửa (1-15 và 16-cuối tháng) — nhãn theo tháng
// cho dễ hình dung hơn số tuần ISO.
function monthHalfBuckets(numMonths = 3) {
  const today = new Date();
  const buckets = [];
  for (let m = 0; m < numMonths; m++) {
    const base = new Date(today.getFullYear(), today.getMonth() + m, 1);
    const year = base.getFullYear(), month = base.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    buckets.push({ start: isoDate(new Date(year, month, 1)), end: isoDate(new Date(year, month, 15)), label: `Tháng ${month + 1} — 2 tuần đầu` });
    buckets.push({ start: isoDate(new Date(year, month, 16)), end: isoDate(new Date(year, month, daysInMonth)), label: `Tháng ${month + 1} — 2 tuần sau` });
  }
  return buckets;
}

export async function render(container, profile, isStale = () => false) {
  container.innerHTML = `
    <div class="page-head">
      <div><h1>Kế hoạch</h1><div class="sub">Kế hoạch trả/nhập theo từng dự án — Sale trao đổi với công trình, cập nhật bất cứ lúc nào</div></div>
    </div>
    <div class="toolbar" style="border-bottom:1px solid var(--line); padding-bottom:14px;">
      <button class="btn small" id="subTongHop">Kế hoạch tổng (3 tháng tới)</button>
      <button class="btn secondary small" id="subCapNhat">Cập nhật kế hoạch</button>
    </div>
    <div id="sub-tonghop"></div>
    <div id="sub-capnhat" style="display:none;"></div>
  `;

  const today = todayStr();
  const buckets = monthHalfBuckets(3);
  const horizonEnd = buckets[buckets.length - 1].end;

  const [{ data: cats }, { data: groups }, { data: projects }, { data: summaryRows }, { data: arrivals }, { data: departures }, { data: forecastRows }, { data: needRows }] = await Promise.all([
    supabase.from('categories').select('*').order('group_id').order('sort_order'),
    supabase.from('groups').select('*').order('id'),
    supabase.from('projects').select('*, partners(name)').eq('status', 'active').order('name'),
    supabase.from('asset_summary_live').select('*'),
    supabase.from('transfer_notes').select('to_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('to_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today),
    supabase.from('transfer_notes').select('from_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('from_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today),
    supabase.from('equipment_forecasts').select('*'),
    supabase.from('project_equipment_needs').select('*'),
  ]);
  if (isStale()) return;
  const catList = cats ?? [], groupList = groups ?? [], projList = projects ?? [];
  let forecasts = forecastRows ?? [];
  let needs = needRows ?? [];

  const catById = (id) => catList.find(c => c.id === id);
  const projById = (id) => projList.find(p => p.id === id);

  const deployed = {};
  function addQty(projectId, categoryId, delta) {
    (deployed[projectId] ??= {})[categoryId] = (deployed[projectId]?.[categoryId] ?? 0) + delta;
  }
  (arrivals ?? []).forEach(n => n.transfer_note_items.forEach(it => addQty(n.to_location_id, it.category_id, Number(it.sl_thuc_nhan ?? it.sl_xuat))));
  (departures ?? []).forEach(n => n.transfer_note_items.forEach(it => addQty(n.from_location_id, it.category_id, -Number(it.sl_thuc_nhan ?? it.sl_xuat))));

  const khoQtyByCategory = (categoryId) => (summaryRows ?? [])
    .filter(r => r.category_id === categoryId && r.status === 'kho').reduce((s, r) => s + r.qty, 0);

  function forecastsFor(projectId, categoryId, planType) {
    return forecasts.filter(f => f.project_id === projectId && f.category_id === categoryId && f.plan_type === planType);
  }
  function bucketSum(projectId, categoryId, planType, bucket) {
    return forecastsFor(projectId, categoryId, planType)
      .filter(f => f.expected_date >= bucket.start && f.expected_date <= bucket.end)
      .reduce((s, f) => s + Number(f.qty), 0);
  }
  function needFor(projectId, categoryId) {
    return needs.find(n => n.project_id === projectId && n.category_id === categoryId);
  }

  // ================= TAB "KẾ HOẠCH TỔNG" — sắp theo Nhóm A-E =================
  let onlyShort = false;
  let viewMode = 'table';
  try { viewMode = localStorage.getItem('kh_view') === 'cards' ? 'cards' : 'table'; } catch { /* không có localStorage thì dùng bảng */ }
  function renderTongHopTab() {
    const el = container.querySelector('#sub-tonghop');

    const byCategory = {};
    forecasts.filter(f => f.expected_date <= horizonEnd).forEach(f => {
      (byCategory[f.category_id] ??= { cols: Array(buckets.length).fill(0) });
      const idx = buckets.findIndex(b => f.expected_date >= b.start && f.expected_date <= b.end);
      if (idx < 0) return;
      byCategory[f.category_id].cols[idx] += f.plan_type === 'tra' ? Number(f.qty) : -Number(f.qty);
    });

    const byGroup = {};
    catList.filter(c => byCategory[c.id]).forEach(c => {
      const kho = khoQtyByCategory(c.id);
      let running = kho;
      const ends = byCategory[c.id].cols.map(delta => { running += delta; return running; });
      const thieu = ends.some(v => v < 0);
      (byGroup[c.group_id] ??= []).push({ c, kho, deltas: byCategory[c.id].cols, ends, thieu });
    });
    Object.values(byGroup).forEach(list => list.sort((a, b) => a.c.sort_order - b.c.sort_order));

    const shortRows = [];
    const short = (b) => `T${b.start.slice(5, 7).replace(/^0/, '')} · ${+b.start.slice(8)}–${+b.end.slice(8)}`;
    const periodCell = (r, i) => {
      const d = r.deltas[i], end = r.ends[i];
      return `<td class="num kh-cell${end < 0 ? ' neg' : ''}">
        <div class="kh-d" style="${d < 0 ? 'color:var(--red-dark);' : d > 0 ? 'color:var(--green);' : ''}">${d !== 0 ? (d > 0 ? '+' : '') + fmtNum(d) : '&nbsp;'}</div>
        <div class="kh-b">${fmtNum(end)}</div></td>`;
    };
    let rowsHtml = '', cardsHtml = '';
    groupList.filter(g => byGroup[g.id]).forEach(g => {
      const list = byGroup[g.id].filter(r => !onlyShort || r.thieu);
      if (!list.length) return;
      rowsHtml += `<tr class="kh-group"><td colspan="${buckets.length + 3}">NHÓM ${g.id} — ${esc(g.name).toUpperCase()}</td></tr>`;
      cardsHtml += `<div class="kh-card-group">NHÓM ${g.id} — ${esc(g.name).toUpperCase()}</div>`;
      list.forEach(r => {
        if (r.thieu) shortRows.push(r);
        rowsHtml += `<tr id="kh-${r.c.id}" class="${r.thieu ? 'kh-short' : ''}">
          <td class="kh-name">${esc(r.c.name)} <span class="kh-unit">(${esc(r.c.unit)})</span></td>
          <td class="num"><b>${fmtNum(r.kho)}</b></td>
          ${buckets.map((b, i) => periodCell(r, i)).join('')}
          <td>${r.thieu ? '<span class="badge tre">Thiếu</span>' : '<span class="badge chinh">Ổn</span>'}</td>
        </tr>`;
        cardsHtml += `<div class="kh-card${r.thieu ? ' kh-short' : ''}" id="khc-${r.c.id}">
          <div class="kh-card-head"><b>${esc(r.c.name)}</b> <span class="kh-unit">(${esc(r.c.unit)})</span>${r.thieu ? ' <span class="badge tre">Thiếu</span>' : ''}</div>
          <div class="kh-card-kho">Tồn kho hiện tại: <b>${fmtNum(r.kho)}</b></div>
          <div class="kh-card-grid">${buckets.map((b, i) => `<div class="kh-card-cell${r.ends[i] < 0 ? ' neg' : ''}"><div class="kh-card-lbl">${short(b)}</div>
            <div class="kh-d" style="${r.deltas[i] < 0 ? 'color:var(--red-dark);' : r.deltas[i] > 0 ? 'color:var(--green);' : ''}">${r.deltas[i] !== 0 ? (r.deltas[i] > 0 ? '+' : '') + fmtNum(r.deltas[i]) : '&nbsp;'}</div>
            <div class="kh-b">${fmtNum(r.ends[i])}</div></div>`).join('')}</div>
        </div>`;
      });
    });
    const allShort = Object.values(byGroup).flat().filter(r => r.thieu);

    el.innerHTML = `
      ${allShort.length > 0
        ? `<div class="error-box">Có <b>${allShort.length}</b> chủng loại dự kiến KHÔNG ĐỦ hàng trong 3 tháng tới — cần đầu tư thêm hoặc thu hồi gấp:
            <div class="kh-chips">${allShort.map(r => `<a href="#" class="kh-chip" data-jump="${r.c.id}">${esc(r.c.name)}</a>`).join('')}</div></div>`
        : `<div class="note-box">Chưa có chủng loại nào cảnh báo thiếu trong 3 tháng tới, theo các kế hoạch đã khai báo hiện có.</div>`}
      <div class="toolbar">
        <button class="btn small${onlyShort ? ' secondary' : ''}" data-khfilter="all">Tất cả</button>
        <button class="btn small${onlyShort ? '' : ' secondary'}" data-khfilter="short">Chỉ thiếu hàng (${allShort.length})</button>
        <span class="kh-viewtoggle" style="margin-left:auto; display:inline-flex; gap:6px;">
          <button class="btn small${viewMode === 'table' ? '' : ' secondary'}" data-khview="table">▦ Bảng</button>
          <button class="btn small${viewMode === 'cards' ? '' : ' secondary'}" data-khview="cards">▤ Thẻ</button>
        </span>
      </div>
      <div class="panel kh-desktop"><div class="panel-body" style="padding:0; overflow-x:auto;">
        <table class="kh-table">
          <thead><tr>
            <th class="kh-name">Chủng loại</th><th class="num">Tồn kho</th>
            ${buckets.map(b => `<th class="num" title="${esc(b.label)}">${short(b)}</th>`).join('')}
            <th>Tình trạng</th>
          </tr></thead>
          <tbody>${rowsHtml || `<tr><td colspan="${buckets.length + 3}" class="empty-state" style="text-align:left;">${onlyShort ? 'Không có chủng loại nào thiếu hàng' : 'Chưa có kế hoạch nào được khai báo'}</td></tr>`}</tbody>
        </table>
      </div></div>
      <div class="kh-mobile">${cardsHtml || '<div class="empty-state">Không có dữ liệu</div>'}</div>
    `;
    el.classList.toggle('kh-mode-cards', viewMode === 'cards');
    el.querySelectorAll('[data-khview]').forEach(btn => btn.addEventListener('click', () => {
      viewMode = btn.dataset.khview;
      try { localStorage.setItem('kh_view', viewMode); } catch { /* bỏ qua */ }
      renderTongHopTab();
    }));
    el.querySelectorAll('[data-khfilter]').forEach(btn => btn.addEventListener('click', () => { onlyShort = btn.dataset.khfilter === 'short'; renderTongHopTab(); }));
    el.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      const id = a.dataset.jump;
      const target = [el.querySelector('#kh-' + id), el.querySelector('#khc-' + id)].find(n => n && n.offsetParent !== null);
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.add('kh-flash'); setTimeout(() => target.classList.remove('kh-flash'), 1600);
    }));
  }

  function renderCapNhatTab() { renderProjectList(); }

  function renderProjectList() {
    const el = container.querySelector('#sub-capnhat');

    const projectStats = projList.map(p => {
      const catsWithNeed = catList.filter(c => (needFor(p.id, c.id)?.total_needed_qty ?? 0) > 0 || (deployed[p.id]?.[c.id] ?? 0) > 0);
      const missing = catsWithNeed.filter(c => forecastsFor(p.id, c.id, 'tra').length === 0 && (deployed[p.id]?.[c.id] ?? 0) > 0).length;
      return { p, totalCats: catsWithNeed.length, missing };
    });

    el.innerHTML = `
      <div class="toolbar"><input type="text" id="plProjectFilter" placeholder="Lọc theo tên dự án..."></div>
      <div class="panel"><div class="panel-body" style="padding:0">
        <table id="plTable">
          <thead><tr><th>Dự án</th><th>Khách hàng</th><th class="num">Số hạng mục đang theo dõi</th><th>Kế hoạch trả</th></tr></thead>
          <tbody></tbody>
        </table>
      </div></div>
    `;

    function draw() {
      const text = el.querySelector('#plProjectFilter').value.trim().toLowerCase();
      const filtered = projectStats.filter(s => !text || s.p.name.toLowerCase().includes(text));
      el.querySelector('#plTable tbody').innerHTML = filtered.map(s => `<tr data-open-project="${s.p.id}" style="cursor:pointer;">
        <td><b class="cell-link">${esc(s.p.name)}</b></td>
        <td>${esc(s.p.partners?.name ?? '')}</td>
        <td class="num">${s.totalCats}</td>
        <td>${s.missing > 0 ? `<span class="badge tre">Thiếu ${s.missing} hạng mục chưa có kế hoạch</span>` : '<span class="badge chinh">Đầy đủ</span>'}</td>
      </tr>`).join('') || '<tr><td colspan="4" class="empty-state">Không có dự án nào khớp</td></tr>';

      el.querySelectorAll('[data-open-project]').forEach(tr =>
        tr.addEventListener('click', () => renderProjectGrid(tr.dataset.openProject)));
    }
    el.querySelector('#plProjectFilter').addEventListener('input', draw);
    draw();
  }

  function renderProjectGrid(projectId) {
    const el = container.querySelector('#sub-capnhat');
    const proj = projById(projectId);

    // Hiện ĐỦ mọi chủng loại trong hệ thống — không chỉ cái đang có tại dự án —
    // vì dự án có thể cần thêm loại chưa từng cấp.
    const byGroup = {};
    catList.forEach(cat => { (byGroup[cat.group_id] ??= []).push(cat); });
    Object.values(byGroup).forEach(list => list.sort((a, b) => a.sort_order - b.sort_order));

    function buildGrid() {
      let stt = 0;
      let bodyHtml = '';
      groupList.filter(g => byGroup[g.id]).forEach(g => {
        bodyHtml += `<tr style="background:var(--gray-tint); font-weight:700;"><td colspan="${5 + buckets.length * 2}">NHÓM ${g.id} — ${esc(g.name).toUpperCase()}</td></tr>`;
        byGroup[g.id].forEach(cat => {
          stt++;
          const qty = deployed[projectId]?.[cat.id] ?? 0;
          const need = needFor(projectId, cat.id)?.total_needed_qty ?? 0;
          const pct = need > 0 ? Math.round((qty / need) * 100) : null;

          const nhapCells = buckets.map(b => {
            const v = bucketSum(projectId, cat.id, 'nhap', b);
            return `<td><input type="number" class="grid-cell" data-project="${projectId}" data-category="${cat.id}" data-plantype="nhap" data-bstart="${b.start}" data-bend="${b.end}" value="${v || ''}" style="width:64px; padding:4px;"></td>`;
          }).join('');
          const traCells = buckets.map(b => {
            const v = bucketSum(projectId, cat.id, 'tra', b);
            return `<td><input type="number" class="grid-cell" data-project="${projectId}" data-category="${cat.id}" data-plantype="tra" data-bstart="${b.start}" data-bend="${b.end}" value="${v || ''}" style="width:64px; padding:4px;"></td>`;
          }).join('');

          bodyHtml += `<tr>
            <td>${stt}</td>
            <td>${esc(cat.name)} <button class="btn secondary small" data-quick-nhap="${cat.id}" title="Chia đều số lượng nhập thêm cho các mốc" style="margin-left:4px;">⚡ Nhập đều</button><button class="btn secondary small" data-quick-tra="${cat.id}" title="Chia đều số lượng trả về cho các mốc" style="margin-left:2px;">⚡ Trả đều</button></td>
            <td class="num">${need ? fmtNum(need) : '<span style="color:var(--ink-soft);">—</span>'}</td>
            <td class="num">${fmtNum(qty)} ${esc(cat.unit)}</td>
            <td class="num">${pct === null ? '—' : `<span style="${pct < 100 ? 'color:var(--red-dark);' : 'color:var(--green);'} font-weight:600;">${pct}%</span>`}</td>
            ${nhapCells}${traCells}
          </tr>`;
        });
      });
      return bodyHtml;
    }

    el.innerHTML = `
      <button class="btn secondary small" id="backToList" style="margin-bottom:12px;">← Quay lại danh sách dự án</button>
      <h2 style="margin-bottom:4px;">${esc(proj?.name ?? '')}</h2>
      <div class="sub" style="margin-bottom:14px;">${esc(proj?.partners?.name ?? '')} · Tổng dự án cần lấy từ Đơn hàng (<a href="#/duan?p=${projectId}&tab=donhang">sửa tại đó</a>), rồi lên kế hoạch nhập/trả cho phần còn thiếu hoặc dư</div>
      <div class="panel"><div class="panel-body" style="padding:0; overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th rowspan="2">STT</th><th rowspan="2" style="min-width:300px;">Hạng mục</th>
              <th rowspan="2">Tổng dự án cần</th><th rowspan="2">Tồn tại dự án</th><th rowspan="2">Đã cấp</th>
              <th colspan="${buckets.length}" style="text-align:center;">KẾ HOẠCH NHẬP THÊM</th>
              <th colspan="${buckets.length}" style="text-align:center;">KẾ HOẠCH TRẢ VỀ</th>
            </tr>
            <tr>${buckets.map(b => `<th class="num" style="font-size:.66rem;">${esc(b.label)}</th>`).join('')}${buckets.map(b => `<th class="num" style="font-size:.66rem;">${esc(b.label)}</th>`).join('')}</tr>
          </thead>
          <tbody>${buildGrid()}</tbody>
        </table>
      </div></div>
    `;

    el.querySelector('#backToList').addEventListener('click', renderProjectList);

    async function saveCell(input) {
      const { project, category, plantype, bstart, bend } = input.dataset;
      const qty = parseFloat(input.value);

      const toDelete = forecastsFor(project, category, plantype).filter(f => f.expected_date >= bstart && f.expected_date <= bend);
      if (toDelete.length) {
        await supabase.from('equipment_forecasts').delete().in('id', toDelete.map(f => f.id));
        forecasts = forecasts.filter(f => !toDelete.some(d => d.id === f.id));
      }
      if (!isNaN(qty) && qty > 0) {
        const { data: newRow, error } = await supabase.from('equipment_forecasts').insert({
          project_id: project, category_id: category, plan_type: plantype, qty, expected_date: bstart,
          created_by: profile.id, updated_by: profile.id,
        }).select().single();
        if (error) { alert('Lỗi lưu: ' + error.message); return; }
        forecasts.push(newRow);
      }
    }
    el.querySelectorAll('.grid-cell').forEach(input => input.addEventListener('change', () => saveCell(input)));

    function openQuickFillModal(categoryId, planType) {
      const cat = catById(categoryId);
      const bodyHtml = `
        <div class="field"><label>Tổng số lượng</label><input type="number" id="qfTotal" placeholder="VD: 5000"></div>
        <div class="field-row">
          <div class="field"><label>Từ ngày</label><input type="date" id="qfFrom" value="${todayStr()}"></div>
          <div class="field"><label>Đến ngày</label><input type="date" id="qfTo" value="${horizonEnd}"></div>
        </div>
        <div class="note-box">Số lượng sẽ được chia đều vào các mốc nằm trong khoảng ngày này (đè lên số đang có sẵn) — sau khi chia xong vẫn sửa tay từng ô lại được nếu không muốn chia đều tăm tắp.</div>
        <div id="qfError" class="error-box" style="display:none;"></div>
      `;
      const footerHtml = `<button class="btn secondary" id="qfCancel">Hủy</button><button class="btn" id="qfSubmit">Chia đều</button>`;
      const dialog = openModal({ title: `Chia đều — ${cat?.name ?? ''} (${planType === 'tra' ? 'Trả về' : 'Nhập thêm'})`, bodyHtml, footerHtml });

      dialog.querySelector('#qfCancel').addEventListener('click', closeModal);
      dialog.querySelector('#qfSubmit').addEventListener('click', async () => {
        const total = parseFloat(dialog.querySelector('#qfTotal').value);
        const from = dialog.querySelector('#qfFrom').value;
        const to = dialog.querySelector('#qfTo').value;
        const errBox = dialog.querySelector('#qfError');
        errBox.style.display = 'none';

        if (isNaN(total) || total <= 0) { errBox.textContent = 'Nhập tổng số lượng lớn hơn 0.'; errBox.style.display = 'block'; return; }
        const coveredBuckets = buckets.filter(b => b.start <= to && b.end >= from);
        if (coveredBuckets.length === 0) { errBox.textContent = 'Khoảng ngày này không rơi vào mốc nào — kiểm tra lại Từ ngày/Đến ngày.'; errBox.style.display = 'block'; return; }

        const per = Math.round(total / coveredBuckets.length);
        let remaining = total;
        for (let i = 0; i < coveredBuckets.length; i++) {
          const b = coveredBuckets[i];
          const qty = i === coveredBuckets.length - 1 ? remaining : per;
          remaining -= qty;

          const toDelete = forecastsFor(projectId, categoryId, planType).filter(f => f.expected_date >= b.start && f.expected_date <= b.end);
          if (toDelete.length) {
            await supabase.from('equipment_forecasts').delete().in('id', toDelete.map(f => f.id));
            forecasts = forecasts.filter(f => !toDelete.some(d => d.id === f.id));
          }
          if (qty > 0) {
            const { data: newRow, error } = await supabase.from('equipment_forecasts').insert({
              project_id: projectId, category_id: categoryId, plan_type: planType, qty, expected_date: b.start,
              created_by: profile.id, updated_by: profile.id,
            }).select().single();
            if (error) { errBox.textContent = 'Lỗi lưu: ' + error.message; errBox.style.display = 'block'; return; }
            forecasts.push(newRow);
          }
        }
        closeModal();
        renderProjectGrid(projectId);
      });
    }

    el.querySelectorAll('[data-quick-nhap]').forEach(btn => btn.addEventListener('click', () => openQuickFillModal(btn.dataset.quickNhap, 'nhap')));
    el.querySelectorAll('[data-quick-tra]').forEach(btn => btn.addEventListener('click', () => openQuickFillModal(btn.dataset.quickTra, 'tra')));
  }

  container.querySelector('#subTongHop').addEventListener('click', () => {
    container.querySelector('#sub-tonghop').style.display = 'block';
    container.querySelector('#sub-capnhat').style.display = 'none';
    renderTongHopTab();
  });
  container.querySelector('#subCapNhat').addEventListener('click', () => {
    container.querySelector('#sub-tonghop').style.display = 'none';
    container.querySelector('#sub-capnhat').style.display = 'block';
    renderCapNhatTab();
  });

  renderTongHopTab();
}
