MT STUDIO — TELEGRAM CLOUD INTAKE (Node.js 24)

Gói này CHỈ nhận đơn, giữ tư liệu, phản hồi và bản MP4 đã giao.
Máy Studio vẫn dùng MySQL hiện tại để quản lý hồ sơ, duyệt đơn, tạo và sửa video.
Không cần cài npm dependencies, Antigravity, Remotion hoặc FFmpeg trên VPS.

1. Tải toàn bộ gói lên /root/mt-studio-bot (có cả .env). Không gửi gói có .env cho khách.
2. Trong terminal VPS:
   cd /root/mt-studio-bot
   chmod 700 run.sh
   chmod 600 .env
   mkdir -p logs data
   nohup ./run.sh >logs/supervisor.log 2>&1 < /dev/null &
   tail -n 20 logs/gateway.log
   Nếu thiếu flock: apt-get install -y util-linux
3. Cổng SSH dùng chung của Nodaroo không hỗ trợ chuyển tiếp TCP (ssh -L)
   và bắt buộc dùng PTY. Tệp ssh-relay.mjs phải nằm cùng gateway.mjs trên VPS.
   Backend Studio tự mở kết nối qua shell SSH có PTY, không cần giữ PowerShell.
   Cầu nối dùng Node hiện có, không cần IP riêng; giữ nguyên bộ nhận đơn.
   Tệp được mã hóa thành các dòng an toàn khi đi qua PTY rồi giải mã đúng byte gốc.
   Cầu nối không tự gửi lại lệnh nếu mất kết nối khi đang gửi MP4.
4. Từ C:\marketing-web, chạy:
   powershell -NoProfile -File scripts\connect-telegram-cloud.ps1
   Script chỉ thêm hai biến kết nối vào backend/.env, không in bí mật.
   Sau đó chạy migration và khởi động lại backend MỘT LẦN.
   Backend phải dừng poll cũ trước khi gateway được kích hoạt.
5. Gateway đợi lần kết nối đầu tiên để nhận danh sách khách, đơn, offset và tư liệu cũ.
   Khi đã ghép nối, chỉ VPS gọi Telegram getUpdates. Máy Studio chỉ đồng bộ.
   Người mới có link bot được gửi yêu cầu ngay, không cần duyệt tài khoản.
   Studio vẫn duyệt từng đơn trước khi bắt đầu sản xuất video.
6. Mở trang Đơn Telegram, bấm “Lấy đơn từ Telegram”. Nếu chưa lưu kết nối,
   nhập mật khẩu VPS và chọn “Nhớ kết nối trên máy này”. Mật khẩu được mã hóa
   bằng Windows CurrentUser DPAPI trong %LOCALAPPDATA%/MTStudio, không ghi vào mã nguồn.
   Lần sau bật Studio, backend tự kết nối lại; nút Lấy đơn cập nhật đơn ngay.
   Tắt máy Studio để thử: khách vẫn tạo/gửi đơn trên bot; chưa được duyệt/tạo video.
   Bật máy: bật MySQL + n8n + backend theo cách đang dùng rồi mở Đơn Telegram.
   Đơn mới và tư liệu xuất hiện ở /telegram để Studio duyệt.

Giữ nguyên thư mục data, .env và MySQL trên máy Studio. Không xóa data khi cập nhật gói.
Gateway chỉ lắng nghe loopback 127.0.0.1:4411 và yêu cầu khóa ghép nối qua SSH.
MP4 tải về là đúng tệp gốc đã xuất, kiểm SHA-256; không nén/hạ độ phân giải.
Lần gửi mất phản hồi được giữ “chưa xác định”, KHÔNG tự gửi lại. Xem chat khách trước.
VPS thiếu dung lượng/không kết nối được Telegram sẽ báo ở trạng thái bot; không bỏ đơn.

Tự khởi động:
run.sh + supervisor giữ bot chạy khi đóng terminal và tự chạy lại nếu Node bị lỗi.
Docker VPS này không có systemd (PID1=sh). Để tự chạy sau khi container/VPS reboot,
phải cấu hình startup command của nhà cung cấp: /root/mt-studio-bot/run.sh
Nếu nhà cung cấp không hỗ trợ startup command thì phải chạy lại lệnh nohup sau reboot.
Không thể khẳng định 24/24 qua reboot chỉ bằng nohup hoặc pm2 save.

Chi phí:
Bot Telegram thông thường không cần thuê bao riêng. Gói này dùng địa chỉ SSH chung,
không cần mua IPv4/IPv6 riêng. Phí/quyền duy trì container/credits do Nodaroo quyết định.
Không cam kết gói miễn phí tồn tại vĩnh viễn hoặc uptime của nhà cung cấp.
Gọi AI và dựng video vẫn dùng tài khoản/tài nguyên hiện tại trên máy Studio.

Sao lưu dự án (gateway/relay phiên bản mới):
Các route /backups và /backup-chunks qua cùng cầu nối đã xác thực.
Chỉ lưu archive đã mã hóa, kiểm tra hash từng chunk trước khi commit manifest.
Giữ 7 backup hoàn tất; thư mục data/backups tách khỏi dữ liệu khách/MP4.
Phải giữ an toàn .env chứa khóa ghép nối để giải mã khi khôi phục trên máy mới.
