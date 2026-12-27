// js/core/fetchAll.js
// Supabase chỉ trả tối đa ~1000 dòng mỗi truy vấn (không báo lỗi). Hàm này tải theo từng trang
// cho tới khi hết, để tồn kho / bill / doanh thu không bị cụt số liệu khi dữ liệu lớn dần.
//
// Dùng: const { data, error } = await fetchAll(() => supabase.from('x').select('...').eq(...));
// Truyền vào HÀM tạo truy vấn (mỗi trang cần một truy vấn mới). Tự thêm order('id') làm khóa phụ để phân trang ổn định.

const PAGE = 1000;

export async function fetchAll(makeQuery) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await makeQuery().order('id', { ascending: true }).range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return { data: out, error: null };
}
