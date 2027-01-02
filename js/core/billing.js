// js/core/billing.js
// Tính bill thuê định kỳ. Theo dõi cả lúc tài sản ĐẾN dự án và lúc RỜI dự án
// (dù về kho hay sang thẳng dự án khác) - tự động ngừng cộng tiền từ ngày rời đi.
// Mỗi dòng phát sinh/giảm đều giữ lại đúng mã phiếu (PGN) liên quan để đối chiếu.
// Vận chuyển: gộp theo LOẠI XE (xe của công ty) - số chuyến + tổng phí mỗi loại.

// Vận chuyển: chỉ tính phiếu dùng XE CÔNG TY (company_vehicle_id có giá trị) — gộp
// theo từng xe cụ thể (biển số), không phải theo loại xe chung chung. Xe thuê ngoài
// không đưa vào đây vì đó là chi phí bên thuê tự trả trực tiếp cho nhà xe, không
// phải chi phí công ty bỏ ra.

import { supabase } from './config.js';
import { daysBetween } from './utils.js';
import { clampedRentalDays } from './rentalMath.js';
import { loadHaoHutDeductions } from './stockFlow.js';
import { fetchAll } from './fetchAll.js';

export async function computeStatement(projectId, periodStart, periodEnd) {
  const periodDays = daysBetween(periodStart, periodEnd) + 1;

  // Cách tính bill 2 cấp: cấp 1 = khách hàng (chuẩn), cấp 2 = dự án (để trống = theo khách hàng).
  // Có tính tiền thuê NGÀY CẤP (giao) / NGÀY TRẢ hay không. "eff" = ngày bắt đầu / kết thúc tính tiền thực tế.
  const { data: pj } = await supabase.from('projects').select('*, partners(*)').eq('id', projectId).maybeSingle();
  const tinhCap = pj?.tinh_ngay_cap ?? pj?.partners?.tinh_ngay_cap ?? true, tinhTra = pj?.tinh_ngay_tra ?? pj?.partners?.tinh_ngay_tra ?? true;
  const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

  const { data: arrivals, error: arrErr } = await fetchAll(() => supabase
    .from('transfer_notes')
    .select('id, ngay_ky, code, transport_fee, company_vehicle_id, bien_so, loai_xe_id, loai_xe_khac, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan, qty_tra_lai)')
    .eq('to_location_type', 'du_an').eq('to_location_id', projectId)
    .eq('status', 'chinh_thuc').lte('ngay_ky', periodEnd));
  if (arrErr) throw arrErr;

  const { data: departures, error: depErr } = await fetchAll(() => supabase
    .from('transfer_notes')
    .select('id, ngay_ky, code, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan, qty_tra_lai)')
    .eq('from_location_type', 'du_an').eq('from_location_id', projectId)
    .eq('status', 'chinh_thuc').lte('ngay_ky', periodEnd));
  if (depErr) throw depErr;

  // Hao hụt khách đã đồng ý: trừ số lượng từ ngày hiệu lực (ngừng tính thuê phần hàng này), không có phí vận chuyển.
  const haoHut = await loadHaoHutDeductions(projectId, periodEnd);

  const events = {};
  for (const note of haoHut) {
    for (const item of note.transfer_note_items) {
      (events[item.category_id] ??= []).push({ ngay: note.ngay_ky, eff: note.ngay_ky, delta: -item.sl_thuc_nhan, code: note.code });
    }
  }
  for (const note of arrivals ?? []) {
    for (const item of note.transfer_note_items) {
      const qty = item.sl_thuc_nhan ?? item.sl_xuat;
      if (!qty) continue;
      (events[item.category_id] ??= []).push({ ngay: note.ngay_ky, eff: tinhCap ? note.ngay_ky : addDay(note.ngay_ky, 1), delta: qty, code: note.code });
    }
  }
  for (const note of departures ?? []) {
    for (const item of note.transfer_note_items) {
      // Hàng "không phải của Trường Thịnh" trả về kho chưa từng được tính là hàng TT tại dự án → không trừ tồn.
      const qty = (item.sl_thuc_nhan ?? item.sl_xuat) - (Number(item.qty_tra_lai) || 0);
      if (!qty) continue;
      (events[item.category_id] ??= []).push({ ngay: note.ngay_ky, eff: tinhTra ? addDay(note.ngay_ky, 1) : note.ngay_ky, delta: -qty, code: note.code });
    }
  }

  const lines = [];
  let rentalSubtotal = 0;

  for (const [categoryId, evts] of Object.entries(events)) {
    evts.sort((a, b) => a.eff.localeCompare(b.eff));

    const { data: rate } = await supabase.rpc('fn_lookup_rate', {
      p_project_id: projectId, p_category_id: categoryId, p_date: periodEnd,
    });
    const dailyRate = rate ?? 0;

    let tonDauKy = 0;
    for (const e of evts) { if (e.eff < periodStart) tonDauKy += e.delta; }

    if (tonDauKy !== 0) {
      const amount = tonDauKy * periodDays * dailyRate;
      lines.push({ category_id: categoryId, source_type: 'ton_dau_ky', ngay: periodStart,
        so_ngay: periodDays, so_luong: tonDauKy, don_gia: dailyRate, thanh_tien: amount, note_code: null });
      rentalSubtotal += amount;
    }

    const inPeriod = evts.filter(e => e.eff >= periodStart && e.eff <= periodEnd);
    for (const e of inPeriod) {
      const soNgay = daysBetween(e.eff, periodEnd) + 1;
      const amount = e.delta * soNgay * dailyRate;
      lines.push({
        category_id: categoryId,
        source_type: e.delta > 0 ? 'phat_sinh_thue' : 'giam_trong_ky',
        ngay: e.ngay, so_ngay: soNgay, so_luong: e.delta, don_gia: dailyRate, thanh_tien: amount,
        note_code: e.code,
      });
      rentalSubtotal += amount;
    }

    // Dự án trả dư (tồn âm): không hoàn tiền thuê. Tiền thuê thật = đơn giá × Σ max(tồn,0) × ngày.
    // Phần chênh so với tổng các dòng ở trên được ghi thành 1 dòng riêng để bill vẫn đối chiếu được.
    const linear = lines.filter(l => l.category_id === categoryId).reduce((s, l) => s + l.thanh_tien, 0);
    const real = dailyRate * clampedRentalDays(inPeriod.map(e => ({ ngay: e.eff, delta: e.delta })), tonDauKy, periodStart, periodEnd);
    const diff = real - linear;
    if (Math.abs(diff) > 0.5) {
      lines.push({ category_id: categoryId, source_type: 'tra_du', ngay: periodEnd,
        so_ngay: 0, so_luong: 0, don_gia: dailyRate, thanh_tien: diff, note_code: null });
      rentalSubtotal += diff;
    }
  }

  // Vận chuyển — mọi phiếu có phí vận chuyển (xe Trường Thịnh hoặc xe thuê ngoài), gộp theo
  // TỪNG XE (số xe + loại xe): số chuyến + tổng phí mỗi xe, GIỮ LẠI chi tiết từng chuyến
  // (ngày, mã PGN, phí) và NHÃN "số xe — loại xe" để in ra chứng minh được với khách hàng.
  const [{ data: vtypes }, { data: cvs }] = await Promise.all([
    supabase.from('vehicle_types').select('id, name'),
    supabase.from('company_vehicles').select('id, bien_so, vehicle_types(name)'),
  ]);
  const vtName = Object.fromEntries((vtypes ?? []).map(v => [v.id, v.name]));
  const cvById = Object.fromEntries((cvs ?? []).map(v => [v.id, v]));
  const transportByVehicle = {};
  (arrivals ?? [])
    .filter(n => n.transport_fee && n.ngay_ky >= periodStart && n.ngay_ky <= periodEnd)
    .forEach(n => {
      const cv = n.company_vehicle_id ? cvById[n.company_vehicle_id] : null;
      const plate = cv?.bien_so ?? n.bien_so ?? 'chưa rõ số xe';
      const type = n.loai_xe_khac ?? vtName[n.loai_xe_id] ?? cv?.vehicle_types?.name ?? 'chưa rõ loại';
      const key = `${plate}|${type}`;
      if (!transportByVehicle[key]) transportByVehicle[key] = { company_vehicle_id: n.company_vehicle_id ?? null, label: `${type} — ${plate}`, soChuyen: 0, thanhTien: 0, trips: [] };
      transportByVehicle[key].soChuyen += 1;
      transportByVehicle[key].thanhTien += Number(n.transport_fee);
      transportByVehicle[key].trips.push({ ngay: n.ngay_ky, code: n.code, fee: Number(n.transport_fee) });
    });
  const transportItems = Object.values(transportByVehicle);
  const transportSubtotal = transportItems.reduce((s, t) => s + t.thanhTien, 0);

  return { periodStart, periodEnd, periodDays, lines, rentalSubtotal, transportItems, transportSubtotal };
}

export async function saveStatement(billingPeriodId, projectId, computed, vatRate = 10, adjustment = null, close = false) {
  const adjustmentAmount = adjustment?.amount ?? 0;
  const tongPhatSinh = computed.rentalSubtotal + computed.transportSubtotal + adjustmentAmount;
  const vatAmount = tongPhatSinh * (vatRate / 100);
  const total = tongPhatSinh + vatAmount;

  const { data: statement, error } = await supabase.from('billing_statements').insert({
    billing_period_id: billingPeriodId,
    project_id: projectId,
    rental_subtotal: computed.rentalSubtotal,
    transport_subtotal: computed.transportSubtotal,
    transport_detail: computed.transportItems,
    adjustment_note: adjustment?.note ?? null,
    adjustment_amount: adjustmentAmount,
    tong_phat_sinh: tongPhatSinh,
    vat_rate: vatRate,
    vat_amount: vatAmount,
    total,
    status: close ? 'closed' : 'draft',
    closed_at: close ? new Date().toISOString() : null,
  }).select().single();
  if (error) throw error;

  const linesWithStatementId = computed.lines.map(l => ({ ...l, statement_id: statement.id }));
  const { error: linesError } = await supabase.from('billing_statement_lines').insert(linesWithStatementId);
  if (linesError) throw linesError;

  return statement;
}

export async function findClosedStatement(projectId, periodStart, periodEnd) {
  const { data } = await supabase.from('billing_statements')
    .select('*, billing_periods!inner(period_start, period_end)')
    .eq('project_id', projectId).eq('status', 'closed')
    .eq('billing_periods.period_start', periodStart).eq('billing_periods.period_end', periodEnd)
    .maybeSingle();
  return data ?? null;
}

export async function getPendingAdjustments(projectId) {
  const { data, error } = await supabase.from('billing_adjustments')
    .select('*').eq('project_id', projectId).eq('applied', false).order('created_at');
  if (error) throw error;
  return data ?? [];
}

export async function markAdjustmentsApplied(adjustmentIds, statementId) {
  if (adjustmentIds.length === 0) return;
  const { error } = await supabase.from('billing_adjustments')
    .update({ applied: true, statement_id: statementId })
    .in('id', adjustmentIds);
  if (error) throw error;
}

export async function createAdjustment(projectId, reason, amount, createdBy) {
  const { error } = await supabase.from('billing_adjustments').insert({
    project_id: projectId, reason, amount, created_by: createdBy, applied: false,
  });
  if (error) throw error;
}
