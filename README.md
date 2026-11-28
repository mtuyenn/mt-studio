# Marketing Studio (`C:\marketing-web`)

Tài liệu kỹ thuật tóm tắt cấu trúc mã nguồn và cách khởi chạy dự án trên máy local. *(Không chứa ràng buộc phạm vi — định hướng tính năng, giao diện, quy mô doanh nghiệp và công nghệ mở rộng hoàn toàn theo yêu cầu thực tế của chủ dự án).*

## Cấu trúc thư mục hiện có
- `src/main/frontend/` — Ứng dụng Web Next.js (App Router, TypeScript, Tailwind CSS) chạy tại `http://127.0.0.1:3000`.
- `src/main/backend/` — API Express + TypeScript (MVC: `routes`, `controllers`, `models`, `services`, `jobs`) chạy tại `http://127.0.0.1:4000`.
  - `src/services/agents/` — Tổ đội AI Agent (`FactExtractorAgent`, `CopywriterAgent`, `StoryboardAgent`, `QACriticAgent`) đang kết nối qua Antigravity CLI (`agy.exe`).
  - `src/services/voice.ts` & `src/shared/voices.ts` — Hỗ trợ nhiều giọng tiếng Việt (`VieNeu` chạy trên `.venv-voice`, `Edge Neural` và giọng Windows).
  - `src/services/integrations.ts` — Điểm kết nối Webhook sang `n8n` và API `Postiz`.
- `src/shared/` — Kiểu dữ liệu dùng chung (`types.ts`, `voices.ts`, `edit.ts`) và thao tác timeline.
- `storage/` — Thư mục lưu tệp tải lên (`uploads`), giọng đọc (`voice`), nhạc (`music`), mô hình giọng (`models`) và tệp xuất (`exports`).
- `docker-compose.yml` — Khai báo các dịch vụ Docker: `mysql` (cổng host `3307`), `n8n` (`5678`), `postiz` (`4200`).
- `workflows/` — Workflow mẫu cho `n8n`.
- `.agents/skills/` — Skill chính thức `remotion-best-practices` và tham khảo `vietnamese-marketing-motion`, nạp đầy đủ các tài liệu liên quan khi đạo diễn cảnh.

## Khởi chạy local (Windows)
```powershell
Set-Location C:\marketing-web
docker compose up -d mysql
npm.cmd --prefix src/main/backend run migrate
npm.cmd --prefix src/main/backend run dev
npm.cmd --prefix src/main/frontend run dev -- --hostname 127.0.0.1
```

Các dịch vụ bổ trợ (chạy khi cần):
```powershell
docker compose up -d n8n      # http://127.0.0.1:5678
docker compose up -d postiz   # http://127.0.0.1:4200
```

## Tạo và sửa video bằng n8n + Remotion

n8n điều phối `evidence → creative → qa → art → media → visual → render`. Chat-to-Edit đi `edit → visual → render`. Checkpoint nằm trong `jobs.state`; thử lại tiếp tục các bước chưa đạt. LLM hiện dùng `gemini-3.8-flash-high` qua Antigravity CLI; tài khoản hiện không liệt kê Flash XHigh.

Agent viết React/Remotion TSX từng cảnh. Preview và MP4 dùng cùng composition. Thời lượng, số từ, số cảnh và phong cách không bị ép theo kênh. Visual check xem khung hình mẫu thực tế; người vận hành vẫn có thể phát toàn bộ video để nghe và xem chuyển động.

Cài phần tự động hóa từ thư mục gốc:
```powershell
npm.cmd --prefix src/main/backend ci
npm.cmd --prefix src/main/backend run audio
npm.cmd --prefix src/main/backend run migrate
node scripts/setup-n8n.mjs --install
npm.cmd --prefix src/main/backend start
# Terminal khác
npm.cmd --prefix src/main/frontend run build
npm.cmd --prefix src/main/frontend start -- --hostname 127.0.0.1
```

Script setup tạo khóa nội bộ trong các file `.env`, nhập và publish workflow n8n. Không đưa `.env` vào gói giao khách. Nhạc Piano/Cello/Upbeat và SFX được tải từ Mixkit; nguồn, giấy phép và SHA-256 nằm trong `storage/music/catalog.json`. MP3 gốc không đóng trong ZIP như thư viện stock; chạy `npm run audio` trên host đích. Remotion có giấy phép riêng, xem [điều khoản của Remotion](https://www.remotion.dev/docs/license); có thể cấu hình `REMOTION_LICENSE_KEY` khi cần.

MySQL giữ bốn bảng nghiệp vụ `drafts`, `sources`, `jobs`, `skill`, cùng bảng kỹ thuật `schema_migrations`. Bản dựng hiện tại ở `drafts.output`; không có bảng lịch sử phiên bản hay hồ sơ thương hiệu riêng. Chưa tạo skill khách hàng mẫu; có thể thêm sau qua API và truyền `skillId` khi tạo draft.

Trước migration thu gọn database, dữ liệu được sao lưu vào `target/database-before-pipeline-*.json`. Video chưa đăng giữ khả năng sửa. Chỉ khi nhận biên nhận `published` thật mới dọn file không được draft/skill/job khác dùng. Xếp lịch không đồng nghĩa đã đăng. Luồng đăng cần gọi `POST /api/internal/drafts/:id/published` với header `X-Studio-Token` và `status=published`, `revision` (đúng mã bản dựng được gửi đăng), `platform`, `postId`, `url`, `publishedAt` từ xác nhận thực tế của nền tảng.

Kiểm tra luồng thật, có gọi model và xuất MP4: `npm.cmd --prefix src/main/backend test`. Kiểm tra mã bằng build backend, build và lint frontend.

Mỗi cảnh có checkpoint riêng; mặc định tối đa 3 lời gọi dựng cảnh song song (`AGY_SCENE_CONCURRENCY`, 1–6). Mỗi lời gọi Antigravity có timeout cấu hình; timeout không tự kích hoạt một vòng làm lại toàn bộ video. Thời gian vẫn phụ thuộc phản hồi model và độ phức tạp của cảnh.

## Một địa chỉ truy cập

Người dùng chỉ mở `http://127.0.0.1:3000`. Next.js chuyển tiếp `/api`, `/media` và `/studio` đến backend bằng `STUDIO_API_INTERNAL` phía server. Browser không gọi trực tiếp API 4000 hoặc n8n 5678. Các cổng tiến trình trong phần kiến trúc là kết nối nội bộ trên cùng host; khi triển khai chỉ đưa cổng web qua reverse proxy/domain.

Trang kết nối không dẫn người dùng vào màn tạo owner n8n nữa. Owner account thuộc phần quản trị workflow; workflow hiện được nhập/publish bằng script. Không tắt hoặc bỏ qua xác thực n8n.

Luồng mới gộp viết nội dung và chỉ đạo hình ảnh trong một lượt `creative`, có artDirection dùng chung cho các cảnh. Tư liệu chữ ngắn được giữ nguyên trích dẫn để kiểm tra xuất xứ, không cần một lượt model riêng chép lại. Nguồn dài hoặc hình ảnh vẫn được xử lý theo loại nguồn. Kiểm tra hình ảnh dùng khung rộng 360px, điểm từng cảnh và phiên bản tiêu chí `mobile-art-v2`; lỗi dấu/chữ chính không được xem là lỗi nhẹ. PASS của tiêu chí cũ không được tự tái dùng cho tiêu chí mới.
