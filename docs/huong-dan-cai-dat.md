# Hướng dẫn cài Softe cho máy tính (bản 1.8.2)

Tải ở **softe.ai/download**. Chọn đúng file cho máy của bạn:

| Máy | File | Yêu cầu |
|---|---|---|
| Windows | `Softe-Setup-1.8.2.exe` | Windows 10 trở lên, 64-bit |
| Mac | `Softe-1.8.2-mac.dmg` | macOS 11 trở lên, chip Apple hoặc Intel |

## Cài trên Windows (file .exe)

1. Mở file `Softe-Setup-1.8.2.exe` vừa tải (thường nằm trong thư mục **Downloads**).
2. Nếu Windows hiện **"Windows protected your PC"**: bấm **More info** (Thông tin thêm), rồi bấm **Run anyway** (Vẫn chạy). Bản này chưa có chữ ký số nên máy hỏi một lần.
3. Làm theo màn hình cài đặt: chọn thư mục (hoặc để mặc định), bấm **Install**.
4. Xong, mở **Softe** từ Start Menu hoặc biểu tượng trên màn hình, rồi đăng nhập.

## Cài trên Mac (file .dmg)

1. Mở file `Softe-1.8.2-mac.dmg` vừa tải. Một cửa sổ hiện ra.
2. **Kéo biểu tượng Softe vào thư mục Applications** trong cửa sổ đó.
3. Mở Softe từ **Applications** (hoặc Launchpad).
4. Lần đầu, nếu Mac báo không mở được: nhấn **chuột phải** (hoặc giữ Control và bấm) vào Softe, chọn **Mở**, rồi bấm **Mở** lần nữa. Chỉ cần làm một lần.
5. Nếu vẫn bị chặn: vào **Cài đặt hệ thống > Quyền riêng tư & Bảo mật**, kéo xuống mục Bảo mật, bấm **Vẫn mở** cạnh tên Softe.

## Dùng camera và micro

- **Micro:** dùng khi bấm nút nói chuyện. Lần đầu máy sẽ hỏi quyền, chọn **Cho phép**.
- **Camera:** chỉ dùng ở trang xác minh danh tính (Tài khoản > Xác minh danh tính). Mac: Cài đặt hệ thống > Quyền riêng tư & Bảo mật > Camera, bật Softe. Windows: Cài đặt > Quyền riêng tư > Camera, cho phép ứng dụng trên máy tính.

## Cập nhật và gỡ cài đặt

- **Cập nhật:** Softe tự hỏi khi có bản mới. Có thể kiểm tra tay: menu **Trợ giúp > Kiểm tra cập nhật**.
- **Gỡ trên Windows:** Cài đặt > Ứng dụng > Softe > Gỡ cài đặt.
- **Gỡ trên Mac:** kéo Softe từ Applications vào Thùng rác.
- Tài khoản và dữ liệu của bạn nằm trên softe.ai nên không mất khi gỡ.

## Kiểm tra file tải về (không bắt buộc)

Trang softe.ai/download hiện mã **SHA-256** của từng file. Muốn chắc file không hỏng, so mã đó với mã máy tính ra:

- Windows (PowerShell): `Get-FileHash .\Softe-Setup-1.8.2.exe`
- Mac (Terminal): `shasum -a 256 ~/Downloads/Softe-1.8.2-mac.dmg`

## Gặp lỗi?

Gửi yêu cầu ở trang Hỗ trợ trên softe.ai, hoặc email support@softe.ai, kèm tên hệ điều hành và ảnh chụp màn hình.
