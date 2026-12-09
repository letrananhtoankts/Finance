// js/modules/dashboard.js
import { supabase } from '../core/config.js';
import { fmtNum, fmtVND, todayStr, esc } from '../core/utils.js';
import { loadRevenue, mountRevenue, loadShortage, shortageHtml, loadTonnage, tonnageHtml, REVENUE_ROLES } from '../core/dashInsights.js';

export async function render(container, profile, isStale = () => false) {
  container.innerHTML = `
    <div class="page-head">
      <div><h1>Tổng quan</h1><div class="sub">Bức tranh nhanh về quy mô tài sản công ty đang có</div></div>
    </div>
    <div class="loading">Đang tải...</div>
  `;

  const today = todayStr();
  const [{ data: cats }, { data: summaryRows }, { data: arrivals }, { data: departures }] = await Promise.all([
    supabase.from('categories').select('*'),
    supabase.from('asset_summary_live').select('*'),
    supabase.from('transfer_notes').select('transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('to_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today),
    supabase.from('transfer_notes').select('transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('from_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today),
  ]);
  if (isStale()) return;
  const catList = cats ?? [];
  const canRevenue = REVENUE_ROLES.includes(profile.role);
  const khoOf = (id) => (summaryRows ?? []).filter(r => r.category_id === id && r.status === 'kho').reduce((s, r) => s + r.qty, 0);
  const [revenue, shortage, tonnage] = await Promise.all([
    canRevenue ? loadRevenue(today).catch(() => null) : null,
    loadShortage(today, catList, khoOf).catch(() => null),
    loadTonnage(today, catList, khoOf).catch(() => null),
  ]);
  if (isStale()) return;

  const deployedByCategory = {};
  (arrivals ?? []).forEach(n => n.transfer_note_items.forEach(it => {
    deployedByCategory[it.category_id] = (deployedByCategory[it.category_id] ?? 0) + Number(it.sl_thuc_nhan ?? it.sl_xuat);
  }));
  (departures ?? []).forEach(n => n.transfer_note_items.forEach(it => {
    deployedByCategory[it.category_id] = (deployedByCategory[it.category_id] ?? 0) - Number(it.sl_thuc_nhan ?? it.sl_xuat);
  }));

  const khoQtyByCategory = (categoryId) => (summaryRows ?? [])
    .filter(r => r.category_id === categoryId && r.status === 'kho').reduce((s, r) => s + r.qty, 0);

  let totalKhoValue = 0, totalDeployedValue = 0, khoTons = 0, deployedTons = 0;
  const perCategory = catList.map(c => {
    const khoQty = khoQtyByCategory(c.id);
    const deployedQty = Math.max(deployedByCategory[c.id] ?? 0, 0);
    const khoValue = khoQty * (c.ref_value ?? 0);
    const deployedValue = deployedQty * (c.ref_value ?? 0);
    totalKhoValue += khoValue;
    totalDeployedValue += deployedValue;
    khoTons += khoQty * Number(c.weight_kg ?? 0) / 1000;
    deployedTons += deployedQty * Number(c.weight_kg ?? 0) / 1000;
    return { cat: c, khoQty, deployedQty, khoValue, deployedValue };
  });

  const grandTotal = totalKhoValue + totalDeployedValue;
  const khoPct = grandTotal > 0 ? Math.round((totalKhoValue / grandTotal) * 100) : 0;
  const deployedPct = 100 - khoPct;
  const fmtTon = (t) => t.toLocaleString('vi-VN', { maximumFractionDigits: 0 });

  const top5Deployed = perCategory
    .filter(r => r.deployedValue > 0)
    .sort((a, b) => b.deployedValue - a.deployedValue)
    .slice(0, 5);

  container.querySelector('.page-head').insertAdjacentHTML('afterend', `
    <div class="stat-card" style="margin-bottom:22px; display:flex; align-items:center; gap:24px; flex-wrap:wrap;">
      <div style="width:130px; height:130px; border-radius:50%; flex-shrink:0; position:relative; margin:0 auto;
           background:conic-gradient(var(--red) 0% ${deployedPct}%, var(--gray-tint) ${deployedPct}% 100%);">
        <div style="position:absolute; inset:24px; background:var(--panel); border-radius:50%; display:flex; flex-direction:column; align-items:center; justify-content:center;">
          <b style="font-size:1.3rem;">${deployedPct}%</b><span style="font-size:.7rem; color:var(--ink-soft);">đang thuê</span>
        </div>
      </div>
      <div style="flex:1 1 260px; min-width:0;">
        <div class="lbl">Tổng giá trị tài sản sở hữu (tại kho + tại dự án)</div>
        <div class="val" style="font-size:2.1rem;">${fmtVND(grandTotal)}</div>
        <div style="font-size:1.25rem; font-weight:700; color:var(--ink-soft); margin-top:2px;">${fmtTon(khoTons + deployedTons)} tấn</div>
        <div style="margin-top:12px; font-size:.88rem; line-height:1.9;">
          <div><span style="display:inline-block; width:10px; height:10px; background:var(--red); border-radius:2px; margin-right:6px;"></span>Đang tại dự án (cho thuê): <b>${fmtVND(totalDeployedValue)}</b> · <b>${fmtTon(deployedTons)} tấn</b> · ${deployedPct}%</div>
          <div><span style="display:inline-block; width:10px; height:10px; background:var(--gray-tint); border:1px solid var(--line); border-radius:2px; margin-right:6px;"></span>Tại kho: <b>${fmtVND(totalKhoValue)}</b> · <b>${fmtTon(khoTons)} tấn</b> · ${khoPct}%</div>
        </div>
      </div>
    </div>

    ${revenue ? '<div class="panel" id="revCard" style="margin-bottom:22px;"></div>' : ''}
    ${tonnage ? tonnageHtml(tonnage) : ''}
    ${shortage ? shortageHtml(shortage) : ''}

    <div class="panel">
      <div class="panel-head"><h3>Top 5 chủng loại giá trị lớn nhất đang nằm ngoài công trình</h3></div>
      <div class="panel-body" style="padding:0">
        <table>
          <thead><tr><th>Chủng loại</th><th class="hide-sm">ĐVT</th><th class="num">SL tại dự án</th><th class="num">Giá trị</th></tr></thead>
          <tbody>${top5Deployed.map(r => `<tr>
            <td><b class="cell-link">${esc(r.cat.name)}</b></td>
            <td class="hide-sm">${esc(r.cat.unit)}</td>
            <td class="num">${fmtNum(r.deployedQty)}</td>
            <td class="num">${fmtVND(r.deployedValue)}</td>
          </tr>`).join('') || '<tr><td colspan="4" class="empty-state">Chưa có tài sản nào đang tại dự án</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `);
  if (revenue) mountRevenue(container.querySelector('#revCard'), revenue);
  container.querySelector('.loading')?.remove();
}
