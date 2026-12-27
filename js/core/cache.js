// js/core/cache.js
// Nhớ tạm kết quả tải nặng (danh sách phiếu...) trong 30 giây để chuyển tab / mở lại trang không tải lại,
// và các nơi cùng cần một dữ liệu thì chỉ tải 1 lần. Mọi thao tác GHI (thêm / sửa / xóa / gọi hàm) tự xóa bộ nhớ này,
// nên người đang thao tác luôn thấy số mới ngay. Người khác sửa thì tối đa 30 giây sau mới thấy (hoặc bấm F5).

const TTL = 30000;
const store = new Map();   // key -> { t, p }

export function memo(key, loader, ttl = TTL) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = loader().catch((e) => { if (store.get(key)?.p === p) store.delete(key); throw e; });
  store.set(key, { t: Date.now(), p });
  return p;
}

export function clearCache() { store.clear(); }
