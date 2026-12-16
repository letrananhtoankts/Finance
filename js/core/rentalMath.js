// js/core/rentalMath.js
// Tiền thuê của MỘT chủng loại trong kỳ, KHÔNG bao giờ âm theo tồn.
// Tồn của dự án có thể âm (dự án trả về nhiều hơn đã nhận = trả dư). Phần âm coi như
// gửi lại, tiền thuê = 0 chứ KHÔNG trừ tiền / hoàn tiền cho khách.
// Tính theo từng đoạn ngày: tiền = đơn giá × Σ ( max(tồn, 0) × số ngày của đoạn ).

function daysBetween(a, b) { return Math.floor((new Date(b) - new Date(a)) / 86400000); }

// events: [{ ngay, delta }] đã sắp xếp theo ngày, chỉ trong kỳ; tonDauKy: tồn trước ngày bắt đầu kỳ.
export function clampedRentalDays(events, tonDauKy, periodStart, periodEnd) {
  let bal = tonDauKy;
  let cursor = periodStart;
  let qtyDays = 0;        // Σ max(tồn,0) × số ngày
  for (const e of events) {
    const seg = daysBetween(cursor, e.ngay);
    if (seg > 0) qtyDays += Math.max(bal, 0) * seg;
    bal += e.delta;
    if (e.ngay > cursor) cursor = e.ngay;
  }
  qtyDays += Math.max(bal, 0) * (daysBetween(cursor, periodEnd) + 1);
  return qtyDays;
}
