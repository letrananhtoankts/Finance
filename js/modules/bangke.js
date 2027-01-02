// js/modules/bangke.js
import { enhanceSelect } from '../core/searchSelect.js';
import { supabase } from '../core/config.js';
import { openModal, closeModal } from '../core/modal.js';
import { fmtVND, fmtNum, fmtDate, todayStr, addDaysStr, esc } from '../core/utils.js';
import { computeStatement, saveStatement, closeStatement, findClosedStatement, findOpenStatement, loadBillingState, nextPeriod, getAdjustmentsFor, markAdjustmentsApplied, createAdjustment } from '../core/billing.js';
import { putToWorker, deleteFromWorker, viewAttachment } from '../core/attachments.js';

function sourceTypeLabel(type) {
  if (type === 'ton_dau_ky') return 'TỒN ĐẦU KỲ';
  if (type === 'giam_trong_ky') return 'Phát sinh giảm';
  if (type === 'tra_du') return 'Trả dư — không hoàn tiền';
  return 'Phát sinh tăng';
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if (window.XLSX) { resolve(window.XLSX); return; }
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) { existing.addEventListener('load', () => resolve(window.XLSX)); return; }
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve(window.XLSX);
    script.onerror = () => reject(new Error('Không tải được thư viện xuất Excel — kiểm tra kết nối mạng.'));
    document.head.appendChild(script);
  });
}

export async function render(container, profile, isStale = () => false, opts = {}) {
  container.innerHTML = `
    <div class="page-head">
      <div><h1>Bill</h1><div class="sub">Thuê định kỳ — tính theo ngày ký thật, sắp theo nhóm hàng A-E</div></div>
      ${['admin', 'ke_toan'].includes(profile.role) ? '<button class="btn" id="btnNewAdjustment">+ Tạo dòng điều chỉnh</button>' : ''}
    </div>
    <div class="toolbar" style="border-bottom:1px solid var(--line); padding-bottom:14px;">
      <button class="btn small" id="subTao">Tạo bill</button>
      <button class="btn secondary small" id="subLichsu">Lịch sử</button>
    </div>
    <div id="sub-tao">
      <div class="toolbar">
        <input type="text" id="bkPartnerInput" list="bkPartnerList" placeholder="Gõ để tìm khách hàng...">
        <datalist id="bkPartnerList"></datalist>
        <input type="text" id="bkProjectInput" list="bkProjectList" placeholder="Gõ để tìm dự án...">
        <datalist id="bkProjectList"></datalist>
        <span style="font-size:.8rem;color:var(--ink-soft);">Từ ngày</span><input type="date" id="bkFrom">
        <span style="font-size:.8rem;color:var(--ink-soft);">Đến ngày</span><input type="date" id="bkTo">
        <button class="btn small" id="bkCalc">Tính bill</button>
      </div>
      <div id="bkState"></div>
      <div id="bkOutput"><div class="empty-state">${opts.projectId ? 'Chọn khoảng ngày rồi bấm “Tính bill”.' : 'Chọn khách hàng, dự án và khoảng ngày rồi bấm “Tính bill”.'}</div></div>
    </div>
    <div id="sub-lichsu" style="display:none;">
      <div class="panel"><div class="panel-body" style="padding:0"><table id="bkHistoryTable"></table></div></div>
    </div>
  `;

  const [{ data: c }, { data: p }, { data: g }, { data: cv }, { data: ci }, { data: pt }] = await Promise.all([
    supabase.from('categories').select('*').order('group_id').order('sort_order'),
    supabase.from('projects').select('*, partners(*)').eq('status', 'active').order('name'),
    supabase.from('groups').select('*').order('id'),
    supabase.from('company_vehicles').select('*, vehicle_types(name)'),
    supabase.from('company_info').select('*').limit(1).maybeSingle(),
    supabase.from('partners').select('*').order('name'),
  ]);
  if (isStale()) return;
  const categories = c ?? [], projects = p ?? [], groups = g ?? [], companyVehicles = cv ?? [], companyInfo = ci ?? {}, partnerList = pt ?? [];

  let selectedPartnerId = '', selectedProjectId = '';

  container.querySelector('#bkPartnerList').innerHTML =
    partnerList.map(pt => `<option value="${esc(pt.name)}"></option>`).join('');

  // Mặc định gợi ý TOÀN BỘ dự án — chọn khách hàng chỉ để lọc bớt cho gọn, không bắt buộc.
  function refreshBkProjectOptions() {
    const list = selectedPartnerId ? projects.filter(pr => pr.partner_id === selectedPartnerId) : projects;
    container.querySelector('#bkProjectList').innerHTML = list.map(pr => `<option value="${esc(pr.name)}"></option>`).join('');
  }
  refreshBkProjectOptions();

  container.querySelector('#bkPartnerInput').addEventListener('input', (e) => {
    const match = partnerList.find(pt => pt.name === e.target.value);
    selectedPartnerId = match ? match.id : '';
    refreshBkProjectOptions();
  });

  container.querySelector('#bkProjectInput').addEventListener('input', (e) => {
    const match = projects.find(pr => pr.name === e.target.value);
    selectedProjectId = match ? match.id : '';
    // Gõ thẳng dự án mà chưa chọn khách hàng -> tự điền lại đúng khách hàng cho khớp.
    if (match && !selectedPartnerId) {
      selectedPartnerId = match.partner_id;
      container.querySelector('#bkPartnerInput').value = match.partners?.name ?? '';
    }
    applyBillingState();
  });

  if (opts.projectId) {
    const pr = projects.find(x => x.id === opts.projectId);
    if (pr) {
      selectedProjectId = pr.id; selectedPartnerId = pr.partner_id;
      container.querySelector('#bkProjectInput').value = pr.name;
      container.querySelector('#bkPartnerInput').value = pr.partners?.name ?? '';
      container.querySelector('#bkPartnerInput').style.display = 'none';
      container.querySelector('#bkProjectInput').style.display = 'none';
    }
  }
  container.querySelector('#bkFrom').value = addDaysStr(todayStr(), -30);
  container.querySelector('#bkTo').value = todayStr();

  // Chọn dự án → tự điền kỳ: đang có bản nháp / chờ ký thì mở đúng kỳ đó; không thì kỳ kế tiếp nối sau bill đã chốt gần nhất.
  async function applyBillingState() {
    const box = container.querySelector('#bkState');
    box.innerHTML = '';
    if (!selectedProjectId) return;
    const pid = selectedProjectId;
    const st = await loadBillingState(pid);
    if (pid !== selectedProjectId) return;
    const F = container.querySelector('#bkFrom'), T = container.querySelector('#bkTo');
    if (st.open) {
      F.value = st.open.billing_periods.period_start; T.value = st.open.billing_periods.period_end;
      box.innerHTML = `<div class="info-box">Đang có bill ${st.open.status === 'cho_ky' ? '<b>chờ khách ký</b>' : '<b>nháp</b>'} kỳ ${fmtDate(F.value)} → ${fmtDate(T.value)}. Bấm “Tính bill” để mở / tính lại.</div>`;
    } else if (st.lastClosed) {
      const nx = nextPeriod(st.lastClosed.billing_periods.period_end);
      F.value = nx.from; T.value = nx.to;
      box.innerHTML = `<div class="info-box">Kỳ gần nhất đã chốt: ${fmtDate(st.lastClosed.billing_periods.period_start)} → ${fmtDate(st.lastClosed.billing_periods.period_end)}. Đã tự điền kỳ kế tiếp (sửa được nếu cần).</div>`;
    } else {
      box.innerHTML = '<div class="info-box">Dự án này chưa có bill nào được chốt — chọn kỳ đầu tiên và nhập “Lũy kế đến hết kỳ trước” (nếu có).</div>';
    }
  }
  if (opts.projectId && selectedProjectId) applyBillingState();

  const catById = (id) => categories.find(c => c.id === id);
  const catName = (id) => catById(id)?.name ?? '(?)';
  const vehicleLabel = (t) => {
    if (t?.label) return t.label;   // nhãn "số xe — loại xe" đã lưu cùng bill
    const v = companyVehicles.find(x => x.id === t?.company_vehicle_id);
    return v ? `${esc(v.vehicle_types?.name ?? 'chưa rõ loại')} — ${esc(v.bien_so)}` : '(xe đã xóa)';
  };

  function renderHierarchicalRentalRows(lines) {
    if (lines.length === 0) return '<tr><td colspan="9" class="empty-state">Không có phiếu chính thức nào trong khoảng thời gian này</td></tr>';

    const byCategory = {};
    lines.forEach(l => { (byCategory[l.category_id] ??= []).push(l); });

    const byGroup = {};
    Object.keys(byCategory).forEach(catId => {
      const cat = catById(catId);
      const groupId = cat?.group_id ?? '?';
      (byGroup[groupId] ??= []).push(catId);
    });
    Object.values(byGroup).forEach(catIds => catIds.sort((a, b) => (catById(a)?.sort_order ?? 999) - (catById(b)?.sort_order ?? 999)));

    let stt = 0;
    let html = '';
    groups.filter(g => byGroup[g.id]).forEach(g => {
      const catIds = byGroup[g.id];
      const groupTotal = catIds.reduce((s, catId) => s + byCategory[catId].reduce((s2, l) => s2 + l.thanh_tien, 0), 0);

      html += `<tr style="background:var(--gray-tint); font-weight:700;">
        <td colspan="7">NHÓM ${g.id} — ${esc(g.name).toUpperCase()}</td>
        <td class="num" colspan="2">${fmtVND(groupTotal)}</td>
      </tr>`;

      catIds.forEach(catId => {
        const cat = catById(catId);
        const catLines = byCategory[catId].sort((a, b) => a.ngay.localeCompare(b.ngay));
        const catTotalQty = catLines.reduce((s, l) => s + l.so_luong, 0);
        const catTotalTien = catLines.reduce((s, l) => s + l.thanh_tien, 0);
        stt++;

        html += `<tr style="font-weight:600; color:var(--red-dark);">
          <td>${stt}</td><td></td><td>${esc(cat?.name ?? '(?)')}</td><td>${esc(cat?.unit ?? '')}</td>
          <td></td><td class="num">${fmtNum(catTotalQty)}</td><td></td>
          <td class="num">${fmtVND(catTotalTien)}</td><td></td>
        </tr>`;

        catLines.forEach(l => {
          const isGiam = l.source_type === 'giam_trong_ky';
          html += `<tr${isGiam ? ' style="color:var(--red-dark);"' : ''}>
            <td></td><td>${fmtDate(l.ngay)}</td><td style="padding-left:20px;">${sourceTypeLabel(l.source_type)}</td>
            <td></td><td class="num">${fmtNum(l.so_ngay)}</td><td class="num">${fmtNum(l.so_luong)}</td>
            <td class="num">${fmtVND(l.don_gia)}</td><td class="num">${fmtVND(l.thanh_tien)}</td>
            <td>${l.note_code ? esc(l.note_code) : '—'}</td>
          </tr>`;
        });
      });
    });
    return html;
  }

  function renderTransportRows(transportItems) {
    if (!transportItems || transportItems.length === 0) return ''; // không có xe công ty nào chạy trong kỳ -> không hiện Nhóm F
    let grandTotal = 0;
    let rows = '';
    transportItems.forEach(t => {
      grandTotal += t.thanhTien;
      rows += `<tr style="font-weight:600; color:var(--red-dark);">
        <td>${esc(vehicleLabel(t))}</td>
        <td class="num">${fmtNum(t.soChuyen)}</td><td></td>
        <td class="num">${fmtVND(t.thanhTien)}</td><td></td>
      </tr>`;
      (t.trips ?? []).slice().sort((a, b) => a.ngay.localeCompare(b.ngay)).forEach(trip => {
        rows += `<tr>
          <td style="padding-left:20px;">${fmtDate(trip.ngay)} — Chuyến vận chuyển</td>
          <td></td><td class="num">${fmtVND(trip.fee)}</td>
          <td class="num">${fmtVND(trip.fee)}</td><td>${esc(trip.code)}</td>
        </tr>`;
      });
    });

    return `
      <div style="font-weight:700; margin-top:16px; background:var(--gray-tint); padding:8px 12px;">NHÓM F — VẬN CHUYỂN</div>
      <table style="margin-top:0;">
        <thead><tr><th>Xe / Diễn giải</th><th class="num">Số chuyến</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th><th>Phiếu GN</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td colspan="3">Tổng vận chuyển</td><td class="num">${fmtVND(grandTotal)}</td><td></td></tr></tfoot>
      </table>`;
  }

  // ================= XUẤT EXCEL — đúng bố cục bill mẫu thật =================
  async function exportToExcel(project, computed, vatRate, adjustmentAmount, adjustmentNote, from, to, luyKeTruoc = null) {
    let XLSX;
    try { XLSX = await loadScriptOnce('https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js'); }
    catch (e) { alert(e.message); return; }

    const partner = project.partners ?? {};
    const rentalSubtotal = computed.rentalSubtotal;
    const transportSubtotal = computed.transportSubtotal ?? 0;
    const tongPhatSinh = rentalSubtotal + transportSubtotal + (adjustmentAmount ?? 0);
    const vatAmount = tongPhatSinh * (vatRate / 100);
    const total = tongPhatSinh + vatAmount;

    // Gom theo chủng loại, RỒI gom theo nhóm A-E — đúng cách sắp xếp bên trang web
    const byCategory = {};
    computed.lines.forEach(l => { (byCategory[l.category_id] ??= []).push(l); });
    const byGroupExport = {};
    Object.keys(byCategory).forEach(catId => {
      const groupId = catById(catId)?.group_id ?? '?';
      (byGroupExport[groupId] ??= []).push(catId);
    });
    Object.values(byGroupExport).forEach(ids => ids.sort((a, b) => (catById(a)?.sort_order ?? 999) - (catById(b)?.sort_order ?? 999)));

    const rows = [];
    const styledCells = []; // {ref, style}
    let r = 1; // theo dõi số dòng hiện tại (1-based) để merge/style đúng vị trí

    function pushRow(arr) { rows.push(arr); r++; }
    function styleCell(row, col, style) { styledCells.push({ ref: XLSX.utils.encode_cell({ r: row - 1, c: col }), style }); }

    const boldRed = { font: { bold: true, color: { rgb: 'C00000' } } };
    const bold = { font: { bold: true } };
    const grayFill = { fill: { fgColor: { rgb: 'F2F2F2' } }, font: { bold: true } };
    const centerBold14 = { font: { bold: true, sz: 14 }, alignment: { horizontal: 'center' } };
    const italic = { font: { italic: true } };
    const rightBold = { font: { bold: true }, alignment: { horizontal: 'right' } };
    const rightBoldRed = { font: { bold: true, color: { rgb: 'C00000' } }, alignment: { horizontal: 'right' } };

    pushRow(['BÊN CHO THUÊ:', '', '', '', '', 'BÊN THUÊ:', '', '', '', '']);
    styleCell(1, 0, bold); styleCell(1, 5, bold);
    pushRow([companyInfo.name ?? 'CÔNG TY TNHH GIẢI PHÁP THI CÔNG TRƯỜNG THỊNH', '', '', '', '', partner.name ?? '', '', '', '', '']);
    styleCell(2, 0, bold); styleCell(2, 5, bold);
    pushRow([`Địa chỉ: ${companyInfo.address ?? '19 Đường số 3, Khu nhà ở Hưng Phú, KP1, P.Tam Phú, TP Thủ Đức, TP.HCM'}`, '', '', '', '', `Địa chỉ: ${partner.address ?? ''}`, '', '', '', '']);
    pushRow([`MST: ${companyInfo.mst ?? '0317171798'}   ĐT: ${companyInfo.phone ?? '0937 261 862'}`, '', '', '', '', `MST: ${partner.mst ?? ''}`, '', '', '', '']);
    pushRow(['', '', '', '', '', '', '', '', '', '']);
    pushRow(['BẢNG TÍNH TIỀN THUÊ THIẾT BỊ', '', '', '', '', '', '', '', '', '']);
    styleCell(6, 0, centerBold14);
    pushRow([`Công trình: ${project.name}`, '', '', '', '', '', '', '', '', '']);
    styleCell(7, 0, { font: { bold: true }, alignment: { horizontal: 'center' } });
    // Dòng hợp đồng nằm ngay dưới tên công trình
    // Ưu tiên số hợp đồng của dự án; dự án không có thì dùng HĐ nguyên tắc của khách; không có gì -> để trống dòng.
    const hdLine = project.hop_dong_so
      ? `Hợp đồng thuê thiết bị xây dựng số: ${project.hop_dong_so}`
      : (partner.hop_dong_so
        ? `Hợp đồng nguyên tắc thuê thiết bị xây dựng số: ${partner.hop_dong_so}${partner.hop_dong_ngay ? ', ký ngày ' + fmtDate(partner.hop_dong_ngay) : ''}`
        : '');
    pushRow([hdLine, '', '', '', '', '', '', '', '', '']);
    styleCell(8, 0, { alignment: { horizontal: 'center' } });
    pushRow([`Từ ngày: ${fmtDate(from)}      Đến ngày: ${fmtDate(to)}`, '', '', '', '', '', '', '', '', '']);
    styleCell(9, 0, { font: { italic: true }, alignment: { horizontal: 'center' } });
    pushRow(['', '', '', '', '', '', '', '', '', '']);

    const headerRowIdx = r;
    pushRow(['STT', 'Ngày tháng', 'Diễn giải trong kỳ', 'ĐVT', 'Số ngày thuê', 'Số lượng', 'Đơn giá', 'Thành tiền', 'Phiếu GN', 'Nơi X-N']);
    for (let col = 0; col < 10; col++) styleCell(headerRowIdx, col, grayFill);

    let stt = 0;
    groups.filter(g => byGroupExport[g.id]).forEach(g => {
      const catIds = byGroupExport[g.id];
      const groupTotal = catIds.reduce((s, catId) => s + byCategory[catId].reduce((s2, l) => s2 + l.thanh_tien, 0), 0);

      const groupRowIdx = r;
      pushRow([`NHÓM ${g.id} — ${g.name.toUpperCase()}`, '', '', '', '', '', '', groupTotal, '', '']);
      for (let col = 0; col < 10; col++) styleCell(groupRowIdx, col, grayFill);

      catIds.forEach(catId => {
        const cat = catById(catId);
        const catLines = byCategory[catId].sort((a, b) => a.ngay.localeCompare(b.ngay));
        const catTotalQty = catLines.reduce((s, l) => s + l.so_luong, 0);
        const catTotalTien = catLines.reduce((s, l) => s + l.thanh_tien, 0);
        stt++;

        const summaryRowIdx = r;
        pushRow([stt, '', cat?.name ?? '(?)', cat?.unit ?? '', '', catTotalQty, '', catTotalTien, 'CK', '']);
        for (let col = 0; col < 10; col++) styleCell(summaryRowIdx, col, boldRed);

        catLines.forEach(l => {
          const isTonDauKy = l.source_type === 'ton_dau_ky';
          pushRow(['', fmtDate(l.ngay), sourceTypeLabel(l.source_type), '', l.so_ngay, l.so_luong, l.don_gia, l.thanh_tien, l.note_code ?? '', isTonDauKy ? 'ĐK' : (project.code ?? '')]);
        });
      });
    });

    if (computed.transportItems && computed.transportItems.length > 0) {
      pushRow(['', '', '', '', '', '', '', '', '', '']);
      const tHeaderIdx = r;
      pushRow(['NHÓM F — VẬN CHUYỂN', '', '', '', '', '', '', '', '', '']);
      styleCell(tHeaderIdx, 0, grayFill);
      computed.transportItems.forEach(t => {
        const summaryRowIdx = r;
        pushRow(['', '', vehicleLabel(t), '', '', t.soChuyen, '', t.thanhTien, '', '']);
        for (let col = 0; col < 10; col++) styleCell(summaryRowIdx, col, boldRed);
        (t.trips ?? []).forEach(trip => {
          pushRow(['', fmtDate(trip.ngay), 'Chuyến vận chuyển', '', '', 1, trip.fee, trip.fee, trip.code, '']);
        });
      });
    }

    pushRow(['', '', '', '', '', '', '', '', '', '']);
    if (adjustmentAmount) {
      pushRow(['', '', `Điều chỉnh${adjustmentNote ? ' — ' + adjustmentNote : ''}`, '', '', '', '', adjustmentAmount, '', '']);
    }
    const totalRowIdx = r;
    pushRow(['', '', '', '', 'TỔNG PHÁT SINH TRONG KỲ', '', '', tongPhatSinh, '', '']);
    styleCell(totalRowIdx, 4, rightBold); styleCell(totalRowIdx, 7, rightBold);
    const vatRowIdx = r;
    pushRow(['', '', '', '', `THUẾ VAT (${vatRate}%)`, '', '', vatAmount, '', '']);
    styleCell(vatRowIdx, 4, rightBold); styleCell(vatRowIdx, 7, rightBold);
    const grandRowIdx = r;
    pushRow(['', '', '', '', 'TỔNG THANH TOÁN', '', '', total, '', '']);
    styleCell(grandRowIdx, 4, rightBoldRed); styleCell(grandRowIdx, 7, rightBoldRed);
    let luyKeRows = [];
    if (luyKeTruoc !== null) {
      pushRow(['', '', '', '', '', '', '', '', '', '']);
      const r1 = r; pushRow(['', '', '', '', 'LŨY KẾ ĐẾN HẾT KỲ TRƯỚC (chưa VAT)', '', '', luyKeTruoc, '', '']);
      const r2 = r; pushRow(['', '', '', '', 'LŨY KẾ ĐẾN HẾT KỲ NÀY (chưa VAT)', '', '', luyKeTruoc + tongPhatSinh, '', '']);
      [r1, r2].forEach(x => { styleCell(x, 4, rightBold); styleCell(x, 7, rightBold); });
      luyKeRows = [r1, r2];
    }

    pushRow(['', '', '', '', '', '', '', '', '', '']);
    pushRow(['', '', '', '', '', '', '', '', '', '']);
    const signRowIdx = r;
    pushRow(['BÊN CHO THUÊ', '', '', '', '', 'BÊN THUÊ', '', '', '', '']);
    styleCell(signRowIdx, 0, { font: { bold: true }, alignment: { horizontal: 'center' } });
    styleCell(signRowIdx, 5, { font: { bold: true }, alignment: { horizontal: 'center' } });
    pushRow(['(Ký, ghi rõ họ tên)', '', '', '', '', '(Ký, ghi rõ họ tên)', '', '', '', '']);
    styleCell(signRowIdx + 1, 0, { font: { italic: true }, alignment: { horizontal: 'center' } });
    styleCell(signRowIdx + 1, 5, { font: { italic: true }, alignment: { horizontal: 'center' } });
    for (let i = 0; i < 6; i++) pushRow(['', '', '', '', '', '', '', '', '', '']); // chừa chỗ ký tay khi in

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!rows'] = []; ws['!rows'][signRowIdx + 1] = { hpt: 20 }; for (let i = 0; i < 6; i++) ws['!rows'][signRowIdx + 2 + i] = { hpt: 24 };
    ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 26 }, { wch: 7 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 14 }, { wch: 10 }];
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }, { s: { r: 0, c: 5 }, e: { r: 0, c: 9 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } }, { s: { r: 1, c: 5 }, e: { r: 1, c: 9 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } }, { s: { r: 2, c: 5 }, e: { r: 2, c: 9 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 3 } }, { s: { r: 3, c: 5 }, e: { r: 3, c: 9 } },
      { s: { r: 5, c: 0 }, e: { r: 5, c: 9 } }, { s: { r: 6, c: 0 }, e: { r: 6, c: 9 } },
      { s: { r: 7, c: 0 }, e: { r: 7, c: 9 } }, { s: { r: 8, c: 0 }, e: { r: 8, c: 9 } },
      { s: { r: totalRowIdx - 1, c: 4 }, e: { r: totalRowIdx - 1, c: 6 } },
      { s: { r: vatRowIdx - 1, c: 4 }, e: { r: vatRowIdx - 1, c: 6 } },
      { s: { r: grandRowIdx - 1, c: 4 }, e: { r: grandRowIdx - 1, c: 6 } },
      ...luyKeRows.map(x => ({ s: { r: x - 1, c: 4 }, e: { r: x - 1, c: 6 } })),
      { s: { r: signRowIdx - 1, c: 0 }, e: { r: signRowIdx - 1, c: 3 } }, { s: { r: signRowIdx - 1, c: 5 }, e: { r: signRowIdx - 1, c: 9 } },
      { s: { r: signRowIdx, c: 0 }, e: { r: signRowIdx, c: 3 } }, { s: { r: signRowIdx, c: 5 }, e: { r: signRowIdx, c: 9 } },
    ];
    styledCells.forEach(({ ref, style }) => { if (ws[ref]) ws[ref].s = style; });

    // Áp định dạng số có dấu phân cách hàng nghìn cho mọi ô số liệu — Excel sẽ tự
    // hiện đúng dấu chấm/phẩy theo cấu hình hệ thống của máy đang mở file.
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = range.s.c; C <= range.e.c; C++) {
        const ref = XLSX.utils.encode_cell({ r: R, c: C });
        const cell = ws[ref];
        if (cell && typeof cell.v === 'number') {
          cell.s = { ...(cell.s || {}), numFmt: '#,##0' };
        }
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BangKe');
    const fileName = `BangKe_${project.name.replace(/[^a-zA-Z0-9]/g, '')}_${from}_${to}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }

  function openNewAdjustmentModal() {
    const bodyHtml = `
      <div class="info-box">Dòng này sẽ tự động được gom vào lần tính bill KẾ TIẾP của đúng dự án được chọn — không đụng vào bill cũ đã chốt.</div>
      <div class="field"><label>Dự án</label><select id="jaProject">${projects.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(p.partners?.name ?? '')})</option>`).join('')}</select></div>
      <div class="field"><label>Lý do</label><input type="text" id="jaReason" placeholder="VD: Chứng từ điều chuyển nội bộ về trễ từ dự án X"></div>
      <div class="field"><label>Số tiền (nhập số âm nếu là khoản giảm trừ)</label><input type="number" id="jaAmount" placeholder="VD: 2500000 hoặc -2500000"></div>
    `;
    const footerHtml = `<button class="btn secondary" id="jaCancel">Hủy</button><button class="btn" id="jaSubmit">Tạo dòng điều chỉnh</button>`;
    const dialog = openModal({ title: 'Tạo dòng điều chỉnh', bodyHtml, footerHtml });
    enhanceSelect(dialog.querySelector('#jaProject'), { placeholder: 'Gõ số hoặc tên dự án…' });

    dialog.querySelector('#jaCancel').addEventListener('click', closeModal);
    dialog.querySelector('#jaSubmit').addEventListener('click', async () => {
      const projectId = dialog.querySelector('#jaProject').value;
      const reason = dialog.querySelector('#jaReason').value.trim();
      const amount = parseFloat(dialog.querySelector('#jaAmount').value);
      if (!reason || isNaN(amount) || amount === 0) { alert('Nhập đủ lý do và số tiền khác 0.'); return; }

      try {
        await createAdjustment(projectId, reason, amount, profile.id);
        closeModal();
        alert('Đã tạo dòng điều chỉnh — sẽ tự động gom vào lần tính bill kế tiếp của dự án này.');
      } catch (e) { alert('Lỗi tạo dòng điều chỉnh: ' + e.message); }
    });
  }
  container.querySelector('#btnNewAdjustment')?.addEventListener('click', openNewAdjustmentModal);

  const STATUS_BADGE = {
    draft: '<span class="badge tam">Nháp</span>',
    cho_ky: '<span class="badge tre">Chờ khách ký</span>',
    closed: '<span class="badge chinh">Đã chốt</span>',
  };
  const daysSince = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  const fmtSize = (b) => !b ? '' : b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

  // Khối "File bill đã ký" của 1 bản đã lưu — bắt buộc có ≥ 1 file mới chốt được.
  async function mountSignedFiles(el, statement, onChange) {
    async function draw() {
      const { data } = await supabase.from('billing_statement_files').select('*').eq('statement_id', statement.id).order('uploaded_at');
      const rows = data ?? [];
      el.dataset.count = rows.length;
      el.innerHTML = `
        <div style="font-weight:600; margin:14px 0 6px;">File bill đã ký xác nhận (${rows.length})</div>
        ${rows.length ? `<table><tbody>${rows.map(r => `<tr>
          <td><a href="#" class="cell-link" data-view="${esc(r.r2_key)}"><b>${esc(r.ten)}</b></a>
            <div style="font-size:.76rem;color:var(--ink-soft);">${[fmtSize(r.size_bytes), fmtDate(r.uploaded_at), r.uploaded_by_name ? esc(r.uploaded_by_name) : ''].filter(Boolean).join(' · ')}</div></td>
          <td class="num"><button class="btn secondary small" data-del="${r.id}">Xóa</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty-state" style="padding:10px;">Chưa có file — đính kèm ảnh chụp / scan bill khách đã ký để chốt.</div>'}
        <label class="btn small secondary" style="cursor:pointer;margin-top:8px;">+ Tải file bill đã ký<input type="file" id="bkFileIn" multiple accept=".pdf,image/*" style="display:none;"></label>
        <span id="bkFileMsg" style="font-size:.82rem;margin-left:8px;"></span>`;
      el.querySelectorAll('[data-view]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); viewAttachment(a.dataset.view); }));
      el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
        const r = rows.find(x => x.id === b.dataset.del);
        if (!confirm(`Xóa file "${r.ten}"?`)) return;
        const { error } = await supabase.from('billing_statement_files').delete().eq('id', r.id);
        if (error) { alert('Lỗi xóa: ' + error.message); return; }
        deleteFromWorker(r.r2_key); await draw(); onChange?.();
      }));
      el.querySelector('#bkFileIn').addEventListener('change', async (ev) => {
        const msg = el.querySelector('#bkFileMsg');
        for (const f of Array.from(ev.target.files)) {
          if (f.size > 30 * 1048576) { msg.style.color = 'var(--red-dark)'; msg.textContent = `"${f.name}" quá 30 MB — bỏ qua.`; continue; }
          try {
            msg.style.color = 'var(--ink-soft)'; msg.textContent = `Đang tải ${f.name}...`;
            const key = `documents/bill_ky/${statement.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${f.name.replace(/[^\w.\-]/g, '_')}`;
            await putToWorker(key, f);
            const { error } = await supabase.from('billing_statement_files').insert({
              statement_id: statement.id, ten: f.name, r2_key: key, mime: f.type || null, size_bytes: f.size,
              uploaded_by: profile.id, uploaded_by_name: profile.full_name ?? profile.email ?? null,
            });
            if (error) throw error;
          } catch (err) { msg.style.color = 'var(--red-dark)'; msg.textContent = 'Lỗi tải ' + f.name + ': ' + err.message; return; }
        }
        await draw(); onChange?.();
      });
    }
    await draw();
  }

  async function calc() {
    const projectId = selectedProjectId;
    if (!projectId) { alert('Chọn đúng khách hàng và dự án từ danh sách gợi ý (gõ và bấm chọn, không tự gõ tên lạ).'); return; }
    const from = container.querySelector('#bkFrom').value;
    const to = container.querySelector('#bkTo').value;
    if (!from || !to || from > to) { alert('Khoảng ngày không hợp lệ.'); return; }

    const output = container.querySelector('#bkOutput');
    output.innerHTML = '<div class="loading">Đang tính...</div>';

    const already = await findClosedStatement(projectId, from, to);
    if (already) {
      output.innerHTML = `<div class="error-box">Kỳ này đã CHỐT trước đó (${fmtDate(already.closed_at)}) — không tính/chốt lại được. Nếu phát hiện sai lệch, dùng "Tạo dòng điều chỉnh" cho kỳ hiện tại đang mở thay thế.</div>`;
      return;
    }

    let computed, existing, st;
    try {
      [computed, existing, st] = await Promise.all([computeStatement(projectId, from, to), findOpenStatement(projectId, from, to), loadBillingState(projectId)]);
    } catch (e) { output.innerHTML = `<div class="error-box">Lỗi tính bill: ${esc(e.message)}</div>`; return; }

    // Kỳ không được chồng lên kỳ đã chốt của dự án (database cũng chặn)
    const lc = st.lastClosed;
    if (lc && from <= lc.billing_periods.period_end) {
      output.innerHTML = `<div class="error-box">Kỳ này chồng lên kỳ đã chốt ${fmtDate(lc.billing_periods.period_start)} → ${fmtDate(lc.billing_periods.period_end)}. Kỳ kế tiếp phải bắt đầu từ ${fmtDate(nextPeriod(lc.billing_periods.period_end).from)}.</div>`;
      return;
    }

    const linked = await getAdjustmentsFor(projectId, existing?.id ?? null);
    const linkedSum = linked.reduce((sum, a) => sum + Number(a.amount), 0);
    const project = projects.find(p => p.id === projectId);
    const vatRate = 10;
    const luyKeInherited = lc ? Number(lc.luy_ke_sau) : null;      // có bill chốt trước → thừa hưởng; chưa có → nhập tay
    const luyKeInit = luyKeInherited ?? Number(existing?.luy_ke_truoc ?? 0);
    const manualAdjInit = existing ? Number(existing.adjustment_amount) - linkedSum : 0;
    const manualNoteInit = existing?.adjustment_note
      ? existing.adjustment_note.split('; ').filter(n => !linked.some(a => a.reason === n)).join('; ') : '';

    const rentalRows = renderHierarchicalRentalRows(computed.lines);
    const transportHtml = renderTransportRows(computed.transportItems);
    const pendingRows = linked.map(a => `<tr>
      <td>${fmtDate(a.created_at)}</td><td colspan="6">${esc(a.reason)}</td><td class="num">${fmtVND(a.amount)}</td>
    </tr>`).join('');

    const openBanner = existing ? `<div class="info-box" style="margin-bottom:10px;">
      Bản đã lưu: ${STATUS_BADGE[existing.status]} · tổng thanh toán <b>${fmtVND(existing.total)}</b> · lưu ${fmtDate(existing.created_at)}
      ${existing.issued_at ? ` · xuất cho khách ${fmtDate(existing.issued_at)} (${daysSince(existing.issued_at)} ngày trước)` : ''}
      <span id="bkDiff"></span></div>` : '';

    output.innerHTML = `
      <div class="panel"><div class="panel-body">
        ${openBanner}
        <h2 style="text-align:center;">BẢNG KÊ GIÁ TRỊ — THUÊ ĐỊNH KỲ</h2>
        <div style="text-align:center; font-weight:600; margin:8px 0 14px;">Dự án: ${esc(project?.name ?? '')} · Từ ${fmtDate(from)} đến ${fmtDate(to)}</div>
        <table><thead><tr><th style="width:34px;">STT</th><th>Ngày ký</th><th>Diễn giải / Chủng loại</th><th>ĐVT</th><th class="num">Số ngày</th><th class="num">SL</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th><th>Phiếu GN</th></tr></thead>
          <tbody>${rentalRows}</tbody></table>
        ${transportHtml}
        ${linked.length ? `
        <div style="font-weight:600; margin-top:14px; color:var(--red-dark);">Điều chỉnh gom từ trước (tự động áp dụng vào kỳ này)</div>
        <table><tbody>${pendingRows}</tbody></table>` : ''}

        <div class="field" style="margin-top:16px;">
          <label>Điều chỉnh thêm ngay bây giờ (giảm giá, hoàn tiền... nhập số âm nếu giảm trừ) — để trống nếu không có</label>
          <div class="field-row">
            <input type="text" id="bkAdjNote" placeholder="Lý do điều chỉnh" value="${esc(manualNoteInit)}">
            <input type="number" id="bkAdjAmount" placeholder="Số tiền (VD: -500000)" value="${manualAdjInit || ''}">
          </div>
        </div>
        <div class="field">
          <label>Lũy kế đến hết kỳ trước (chưa VAT)${luyKeInherited !== null ? ' — lấy từ bill đã chốt trước, không sửa' : ' — bill đầu tiên của dự án: nhập tay (để 0 nếu chưa có)'}</label>
          <input type="number" id="bkLuyKe" value="${luyKeInit}" ${luyKeInherited !== null ? 'readonly' : ''}>
        </div>

        <table style="margin-top:10px;" id="bkTotalsTable"></table>
        <div id="bkFiles"></div>

        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:14px;">
          <button class="btn secondary" id="bkExportExcel">Xuất Excel</button>
          <button class="btn secondary" id="bkSaveDraft">${existing ? (existing.status === 'cho_ky' ? 'Đưa về nháp (tính lại)' : 'Cập nhật bản nháp (tính lại)') : 'Lưu nháp'}</button>
          <button class="btn secondary" id="bkIssue">${existing?.status === 'cho_ky' ? 'Cập nhật bản chờ ký (tính lại)' : 'Đã xuất cho khách — chờ ký'}</button>
          ${existing ? '<button class="btn" id="bkClose">Chốt bản đã ký</button>' : ''}
        </div>
        ${existing ? '' : '<div style="margin-top:8px;font-size:.82rem;color:var(--ink-soft);">Lưu nháp trước; khách ký xong thì quay lại tải file bill đã ký lên và chốt.</div>'}
      </div></div>`;

    const adjInputs = () => ({
      amount: parseFloat(container.querySelector('#bkAdjAmount').value) || 0,
      note: container.querySelector('#bkAdjNote').value.trim(),
      luyKe: parseFloat(container.querySelector('#bkLuyKe').value) || 0,
    });
    function renderTotals() {
      const { amount: adjAmount, luyKe } = adjInputs();
      const tongPhatSinh = computed.rentalSubtotal + computed.transportSubtotal + linkedSum + adjAmount;
      const vat = tongPhatSinh * (vatRate / 100);
      const total = tongPhatSinh + vat;
      const row = (label, val, strong) => `<tr><td style="border:none;${strong ? '' : 'width:70%'}"></td><td style="border:none;${strong ? 'font-weight:700;color:var(--red-dark);' : ''}">${label}</td><td class="num" style="border:none;${strong ? 'font-weight:700;color:var(--red-dark);' : ''}">${fmtVND(val)}</td></tr>`;
      container.querySelector('#bkTotalsTable').innerHTML = `
        ${row('Tiền thuê', computed.rentalSubtotal)}
        ${computed.transportSubtotal ? row('Vận chuyển', computed.transportSubtotal) : ''}
        ${linkedSum ? row('Điều chỉnh gom từ trước', linkedSum) : ''}
        ${adjAmount ? row('Điều chỉnh thêm ngay', adjAmount) : ''}
        ${row(`VAT (${vatRate}%)`, vat)}
        ${row('Tổng thanh toán', total, true)}
        ${row('Lũy kế đến hết kỳ trước (chưa VAT)', luyKe)}
        ${row('Lũy kế đến hết kỳ này (chưa VAT)', luyKe + tongPhatSinh)}`;
      const diff = container.querySelector('#bkDiff');
      if (diff && existing) {
        const d = total - Number(existing.total);
        diff.innerHTML = Math.abs(d) > 0.5 ? ` · <b style="color:var(--red-dark);">số liệu hiện tại khác bản đã lưu ${d > 0 ? '+' : ''}${fmtVND(d)} — phiếu đã thay đổi, cần cập nhật và xuất lại cho khách</b>` : ' · số liệu hiện tại trùng bản đã lưu';
      }
    }
    renderTotals();
    ['#bkAdjAmount', '#bkLuyKe'].forEach(id => container.querySelector(id).addEventListener('input', renderTotals));

    container.querySelector('#bkExportExcel').addEventListener('click', () => {
      const { amount, note, luyKe } = adjInputs();
      exportToExcel(project, computed, vatRate, (linkedSum + amount) || null, note || null, from, to, luyKe);
    });

    async function doSave(status) {
      try {
        const { amount: adjAmountManual, note: adjNoteManual, luyKe } = adjInputs();
        const combinedAmount = linkedSum + adjAmountManual;
        const noteParts = linked.map(a => a.reason);
        if (adjNoteManual) noteParts.push(adjNoteManual);
        const adjustment = combinedAmount !== 0 || noteParts.length ? { note: noteParts.join('; ') || null, amount: combinedAmount } : null;

        let { data: period } = await supabase.from('billing_periods')
          .select('*').eq('partner_id', project.partner_id).eq('period_start', from).eq('period_end', to).maybeSingle();
        if (!period) {
          const { data: newPeriod, error } = await supabase.from('billing_periods')
            .insert({ partner_id: project.partner_id, period_start: from, period_end: to }).select().single();
          if (error) throw error;
          period = newPeriod;
        }
        const statement = await saveStatement(period.id, projectId, computed, { vatRate, adjustment, status, luyKeTruoc: luyKe, existingId: existing?.id ?? null });
        const toMark = linked.filter(a => !a.applied).map(a => a.id);
        if (toMark.length) await markAdjustmentsApplied(toMark, statement.id);
        alert(status === 'cho_ky' ? 'Đã lưu — bill ở trạng thái CHỜ KHÁCH KÝ (nhắc sale sau 3 ngày nếu chưa chốt).' : 'Đã lưu bản nháp.');
        await calc(); loadHistory();
      } catch (e) { alert('Lỗi lưu bill: ' + e.message); }
    }
    container.querySelector('#bkSaveDraft').addEventListener('click', () => doSave('draft'));
    container.querySelector('#bkIssue').addEventListener('click', () => doSave('cho_ky'));

    if (existing) {
      const filesEl = container.querySelector('#bkFiles');
      await mountSignedFiles(filesEl, existing);
      container.querySelector('#bkClose').addEventListener('click', async () => {
        if (!Number(filesEl.dataset.count)) { alert('Cần tải file bill đã ký xác nhận (ảnh / PDF) lên trước khi chốt.'); return; }
        const cur = container.querySelector('#bkDiff')?.textContent ?? '';
        const drift = /khác bản đã lưu/.test(cur) ? '\n\nLƯU Ý: số liệu hiện tại đã khác bản đã lưu. Chốt sẽ giữ đúng BẢN ĐÃ LƯU (bản khách đã ký); phần chênh lệch xử lý sau bằng dòng điều chỉnh.' : '';
        if (!confirm('Chốt = bản đã lưu này đã được khách hàng ký xác nhận và xuất hóa đơn — không sửa / tính lại được nữa. Chắc chắn chốt?' + drift)) return;
        try {
          await closeStatement(existing.id);
          alert('Đã chốt kỳ — mọi sai lệch sau này xử lý bằng dòng điều chỉnh.');
          await applyBillingState(); container.querySelector('#bkOutput').innerHTML = '<div class="empty-state" style="padding:24px;text-align:center;color:#6b7280">Đã chốt. Kỳ kế tiếp đã được điền sẵn — bấm “Tính bill” để làm bill kỳ mới.</div>'; loadHistory();
        } catch (e) { alert('Không chốt được: ' + e.message); }
      });
    }
  }

  async function loadHistory() {
    const { data, error } = await supabase.from('billing_statements')
      .select('*, projects(name), billing_periods(period_start, period_end)').order('created_at', { ascending: false }).limit(50);
    if (isStale()) return;
    const table = container.querySelector('#bkHistoryTable');
    if (error) { table.innerHTML = `<tr><td class="error-box">${error.message}</td></tr>`; return; }

    const rows = (data ?? []).map(s => `<tr data-open-stmt="${s.id}" style="cursor:pointer;">
      <td><b class="cell-link">${esc(s.projects?.name ?? '(?)')}</b></td>
      <td style="white-space:nowrap;">${fmtDate(s.billing_periods?.period_start)} → ${fmtDate(s.billing_periods?.period_end)}</td>
      <td class="num">${fmtVND(s.tong_phat_sinh)}</td><td class="num">${fmtVND(s.vat_amount)}</td><td class="num">${fmtVND(s.total)}</td><td class="num">${fmtVND(s.luy_ke_sau)}</td>
      <td style="white-space:nowrap;">${STATUS_BADGE[s.status] ?? s.status}${s.status !== 'closed' ? ` <span style="font-size:.76rem;color:var(--ink-soft);">${daysSince(s.issued_at ?? s.created_at)} ngày</span>` : ''}</td>
      <td><span class="badge ${s.cong_no_status === 'da_thu' ? 'chinh' : s.cong_no_status === 'qua_han' ? 'tre' : 'tam'}">${s.cong_no_status.replace('_', ' ')}</span></td>
      <td>${fmtDate(s.created_at)}</td>
    </tr>`).join('');

    table.innerHTML = `<thead><tr><th>Dự án</th><th>Kỳ</th><th class="num">Tổng phát sinh</th><th class="num">VAT</th><th class="num">Tổng thanh toán</th><th class="num">Lũy kế</th><th>Trạng thái</th><th>Công nợ</th><th>Ngày tạo</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="9" class="empty-state">Chưa có bill nào được lưu</td></tr>'}</tbody>`;

    table.querySelectorAll('[data-open-stmt]').forEach(tr => {
      tr.addEventListener('click', () => openStatementDetail((data ?? []).find(s => s.id === tr.dataset.openStmt)));
    });
  }

  async function openStatementDetail(statement) {
    const { data: lines, error } = await supabase.from('billing_statement_lines')
      .select('*').eq('statement_id', statement.id).order('ngay');
    if (error) { alert('Lỗi tải chi tiết: ' + error.message); return; }

    const rows = renderHierarchicalRentalRows(lines ?? []);
    const transportHtml = renderTransportRows(statement.transport_detail);

    const bodyHtml = `
      <div style="margin-bottom:10px;">${STATUS_BADGE[statement.status] ?? ''}</div>
      <table><thead><tr><th style="width:34px;">STT</th><th>Ngày ký</th><th>Diễn giải / Chủng loại</th><th>ĐVT</th><th class="num">Số ngày</th><th class="num">SL</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th><th>Phiếu GN</th></tr></thead>
        <tbody>${rows}</tbody></table>
      ${transportHtml}
      <table style="margin-top:10px;">
        <tr><td style="border:none;width:70%"></td><td style="border:none;">Tiền thuê</td><td class="num" style="border:none;">${fmtVND(statement.rental_subtotal)}</td></tr>
        ${statement.transport_subtotal ? `<tr><td style="border:none;"></td><td style="border:none;">Vận chuyển</td><td class="num" style="border:none;">${fmtVND(statement.transport_subtotal)}</td></tr>` : ''}
        ${statement.adjustment_amount ? `<tr><td style="border:none;"></td><td style="border:none;">Điều chỉnh${statement.adjustment_note ? ' — ' + esc(statement.adjustment_note) : ''}</td><td class="num" style="border:none;">${fmtVND(statement.adjustment_amount)}</td></tr>` : ''}
        <tr><td style="border:none;"></td><td style="border:none;">VAT (${statement.vat_rate}%)</td><td class="num" style="border:none;">${fmtVND(statement.vat_amount)}</td></tr>
        <tr><td style="border:none;"></td><td style="border:none;font-weight:700;color:var(--red-dark);">Tổng thanh toán</td><td class="num" style="border:none;font-weight:700;color:var(--red-dark);">${fmtVND(statement.total)}</td></tr>
        <tr><td style="border:none;"></td><td style="border:none;">Lũy kế đến hết kỳ trước (chưa VAT)</td><td class="num" style="border:none;">${fmtVND(statement.luy_ke_truoc)}</td></tr>
        <tr><td style="border:none;"></td><td style="border:none;">Lũy kế đến hết kỳ này (chưa VAT)</td><td class="num" style="border:none;">${fmtVND(statement.luy_ke_sau)}</td></tr>
      </table>
    `;
    const footerHtml = `${statement.status !== 'closed' ? '<button class="btn" id="bkOpenStmt">Mở để xử lý / chốt</button>' : ''}<button class="btn secondary" id="bkExportExcelSaved">Xuất Excel</button>`;
    const dialog = openModal({ title: `Bill — ${statement.projects?.name ?? '(?)'}`, bodyHtml, footerHtml, wide: true });

    dialog.querySelector('#bkOpenStmt')?.addEventListener('click', () => {
      closeModal();
      const pr = projects.find(x => x.id === statement.project_id);
      if (!pr) return;
      selectedProjectId = pr.id; selectedPartnerId = pr.partner_id;
      container.querySelector('#bkProjectInput').value = pr.name;
      container.querySelector('#bkPartnerInput').value = pr.partners?.name ?? '';
      container.querySelector('#bkFrom').value = statement.billing_periods.period_start;
      container.querySelector('#bkTo').value = statement.billing_periods.period_end;
      container.querySelector('#subTao').click();
      calc();
    });
    dialog.querySelector('#bkExportExcelSaved').addEventListener('click', () => {
      const project = projects.find(p => p.id === statement.project_id) ?? { name: statement.projects?.name ?? 'DuAn', partners: {} };
      const computedLike = {
        lines: lines ?? [],
        transportItems: statement.transport_detail ?? [],
        rentalSubtotal: statement.rental_subtotal,
        transportSubtotal: statement.transport_subtotal,
      };
      exportToExcel(project, computedLike, statement.vat_rate, statement.adjustment_amount, statement.adjustment_note,
        statement.billing_periods?.period_start ?? todayStr(), statement.billing_periods?.period_end ?? todayStr(), Number(statement.luy_ke_truoc) || 0);
    });
  }

  container.querySelector('#subTao').addEventListener('click', () => {
    container.querySelector('#sub-tao').style.display = 'block';
    container.querySelector('#sub-lichsu').style.display = 'none';
  });
  container.querySelector('#subLichsu').addEventListener('click', () => {
    container.querySelector('#sub-tao').style.display = 'none';
    container.querySelector('#sub-lichsu').style.display = 'block';
    loadHistory();
  });
  container.querySelector('#bkCalc').addEventListener('click', calc);
}
