-- Admin đặt lại mật khẩu tạm cho nhân viên; nhân viên đăng nhập xong bị yêu cầu tự đổi mật khẩu.
-- Chạy trong Supabase SQL Editor. An toàn chạy lại nhiều lần.

alter table profiles add column if not exists must_change_pw boolean not null default false;

-- Chỉ admin gọi được. Đặt mật khẩu tạm + bật cờ "phải đổi mật khẩu".
create or replace function admin_reset_password(p_user uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  if not is_admin() then raise exception 'Chỉ admin được đặt lại mật khẩu'; end if;
  if p_password is null or length(p_password) < 8 then raise exception 'Mật khẩu tạm tối thiểu 8 ký tự'; end if;
  update auth.users
     set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
   where id = p_user;
  if not found then raise exception 'Không tìm thấy người dùng'; end if;
  update profiles set must_change_pw = true where id = p_user;
end $$;

-- Người dùng tự đổi xong thì tắt cờ (chỉ tác động tài khoản của chính mình).
create or replace function clear_must_change_pw()
returns void
language sql
security definer
set search_path = public
as $$ update profiles set must_change_pw = false where id = auth.uid(); $$;

revoke all on function admin_reset_password(uuid, text) from public, anon;
grant execute on function admin_reset_password(uuid, text) to authenticated;
revoke all on function clear_must_change_pw() from public, anon;
grant execute on function clear_must_change_pw() to authenticated;
