# Marketing Studio (`C:\marketing-web`)

Tài liệu kỹ thuật tóm tắt cấu trúc mã nguồn và cách khởi chạy dự án trên máy local. *(Không chứa ràng buộc phạm vi — định hướng tính năng, giao diện, quy mô doanh nghiệp và công nghệ mở rộng hoàn toàn theo yêu cầu thực tế của chủ dự án).*

## Cấu trúc thư mục hiện có
- `src/main/frontend/` — Ứng dụng Web Next.js (App Router, TypeScript, Tailwind CSS) chạy tại `http://127.0.0.1:3000`.
- `src/main/backend/` — API Express + TypeScript (MVC: `routes`, `controllers`, `models`, `services`, `jobs`) chạy tại `http://127.0.0.1:4000`.
  - `src/services/agents/` — Tổ đội AI Agent: Codex CLI (`gpt-6.1-sol`, high) lên ý tưởng/viết kịch bản; các vai trò đọc nguồn, dựng cảnh và QA dùng Antigravity CLI (`gemini-4-neon-high`).
  - `src/services/voice.ts` & `src/shared/voices.ts` — Hỗ trợ nhiều giọng tiếng Việt (`VieNeu` chạy trên `.venv-voice`, `Edge Neural` và giọng Windows).
  - `src/services/integrations.ts`, `buffer.ts`, `publishingAccounts.ts` — Đăng đa kênh qua Buffer, tài khoản theo hồ sơ, upload media và đối soát trạng thái.
- `src/shared/` — Kiểu dữ liệu dùng chung (`types.ts`, `voices.ts`, `edit.ts`) và thao tác timeline.
- `storage/` — Thư mục lưu tệp tải lên (`uploads`), giọng đọc (`voice`), nhạc (`music`), mô hình giọng (`models`) và tệp xuất (`exports`).
- `docker-compose.yml` — Khai báo các dịch vụ Docker: `mysql` (cổng host `3307`), `n8n` (`5678`).
- `workflows/` — Workflow mẫu cho `n8n`.
- `.agents/skills/` — Backend nạp chỉ dẫn tách khách hàng và kỹ thuật Remotion theo vai trò. `vietnamese-marketing-motion` là tài liệu tham khảo tùy chọn; không được nạp mặc định vào quy trình chung. Giữ các thư mục skill kỹ thuật và khách hàng khi triển khai backend.

## Khởi chạy local (Windows)

Cài `src/main/backend/requirements.txt` vào Python xử lý PDF và khung hình. Đặt `PYTHON` trong `src/main/backend/.env` tới đường dẫn đầy đủ của chính interpreter đó (xem bằng `python -c "import sys; print(sys.executable)"`), nhất là khi terminal đang kích hoạt môi trường giọng đọc. `LOCAL_VOICE_PYTHON` dành riêng cho VieNeu. Trước khi đọc nguồn/gọi model, workflow kiểm tra Pillow, pypdf, pypdfium2, FFmpeg và renderer; thiếu phụ thuộc sẽ dừng ngay với hướng dẫn cài vào đúng môi trường.

```powershell
Set-Location C:\marketing-web
python -m pip install -r src/main/backend/requirements.txt
docker compose up -d mysql
npm.cmd --prefix src/main/backend run migrate
npm.cmd --prefix src/main/backend start
npm.cmd --prefix src/main/frontend run dev -- --hostname 127.0.0.1
```

Các dịch vụ bổ trợ (chạy khi cần):
```powershell
docker compose up -d n8n      # http://127.0.0.1:5678
```

Đăng social dùng Buffer trên web, không cần chạy thêm container hoặc cổng trên máy. Mở **Tích hợp → Kết nối Buffer** trong Studio để thiết lập:

1. Tạo tài khoản [Buffer Free](https://buffer.com/signup), kết nối TikTok, Facebook Page, Threads, YouTube hoặc Instagram Creator/Business ở phía Buffer.
2. Mở [Settings → API](https://publish.buffer.com/settings/api), tạo API key có quyền đọc tài khoản/tổ chức, kênh, bài; tạo bài; và `assets:write` để tải MP4. Dán khóa vào Studio và bấm **Lưu kết nối**. Không gửi khóa qua chat hoặc đưa vào Git. Nhập trống giữ khóa đã lưu; API không trả khóa về trình duyệt.
3. Chọn hồ sơ khách hàng, bấm **Lấy tài khoản từ Buffer** rồi gắn từng kênh. Studio chặn Instagram cá nhân, Facebook Group/cá nhân, kênh ngắt/khóa/tạm dừng hoặc thiếu quyền lên lịch. Luồng này tự đăng video thông thường, chưa hỗ trợ giỏ hàng hoặc Shopee Video.
4. Trong video đã duyệt, chọn từng tài khoản, giờ Việt Nam UTC+7, caption, nhãn AI nếu hỗ trợ và thiết lập YouTube Shorts khi chọn YouTube. Bấm **Kiểm tra lịch**, đọc lại rồi xác nhận. Đổi nội dung hoặc giờ sẽ hủy xác nhận cũ.

Giữ `STUDIO_PUBLISHING_ENABLED=0` trong backend khi thiết lập/kiểm thử. Chỉ bật sau khi chủ hệ thống duyệt đăng thật và restart API. Khi tắt, Studio chặn cả upload MP4 lẫn tạo lịch. Chốt này không hủy lịch đã gửi sang Buffer hoặc ngăn thao tác trực tiếp trong Buffer.

Theo [tài liệu upload hiện tại của Buffer](https://developers.buffer.com/guides/hosting-media), API nhận file trực tiếp qua `https://uploads.buffer.com/uploads`; không cần công khai cổng Studio, tên miền hay kho video riêng. Studio upload một lần cho mỗi tổ chức Buffer trong lượt đăng, dùng lại asset ID cho các kênh cùng tổ chức. File tới 96 MiB gửi một lần; file lớn hơn chia phần 48 MiB qua tus, tối đa 1 GiB. Asset chưa gắn bài được Buffer tự dọn sau 7 ngày; media đã gắn được giữ theo chính sách Buffer. MP4, nguồn, lời đọc và workspace của Studio vẫn giữ nguyên. API Buffer hiện chỉ cho Studio gửi nhãn AI trên TikTok, chưa cho đặt riêng quyền riêng tư, Duet/Stitch/bình luận hay giỏ hàng; giao diện không hiển thị các tùy chọn giả này.

Buffer Free hiện giới hạn 3 kênh và 10 bài đang chờ mỗi kênh, không phải 10 bài/tháng. Xem [hạn mức chính thức](https://support.buffer.com/en-us/articles/how-many-posts-can-i-schedule-in-advance-Kmy2IEecqm). Sau khi Buffer xác nhận nhận đủ media và lịch, máy Studio có thể tắt; Buffer xử lý xuất bản. Thời điểm hiển thị công khai vẫn phụ thuộc xử lý/kiểm duyệt của mạng xã hội.

## Bot Telegram nhận đơn

Đặt `TELEGRAM_BOT_TOKEN` trong `src/main/backend/.env`, chạy migration rồi khởi động API. Bot dùng long polling ngay trong backend; không cần mở cổng nhận webhook, host web công khai hoặc VPS riêng cho bot. Máy chạy backend/MySQL phải bật và có Internet; việc sản xuất vẫn cần n8n và các phụ thuộc video như luồng hiện tại. Mỗi bot chỉ chạy một tiến trình polling. Webhook đang tồn tại sẽ được báo lỗi để chủ xử lý, không tự xóa kết nối cũ.

Mở [Đơn Telegram](http://127.0.0.1:3000/telegram) trên máy chủ. Đây là màn quản trị trong ứng dụng cục bộ, chưa có đăng nhập; không đưa giao diện/API này lên Internet công khai.

1. Khách mở bot, gửi `/start`. Chủ vào **Khách hàng → Cấp quyền** cho đúng ID. Tài khoản mới luôn phải chờ cấp quyền.
2. Khách chọn **Tạo yêu cầu video**. Bot hướng dẫn 4 bước: chọn nền tảng TikTok/Facebook/Threads → nhập nội dung theo mẫu (thương hiệu, mục tiêu, người xem, thông điệp, thông tin bắt buộc, lời kêu gọi hành động, độ dài/phong cách) → thêm ảnh/PDF hoặc bỏ qua → xem lại nền tảng, nội dung, danh sách tệp và **Gửi yêu cầu duyệt**. Có thể đổi nền tảng trước khi gửi, giữ nguyên nội dung/tư liệu. Không tự chọn TikTok; nền tảng khách chọn hiển thị tại màn duyệt và được truyền vào draft sản xuất. Hỗ trợ tối đa 10 tệp JPG/PNG/WEBP/PDF, 12 MiB/tệp. Chưa gọi AI ở bước nhận đơn. Migration 011 yêu cầu các đơn đang nhập chọn nền tảng, giữ nội dung/tư liệu; không thay đổi đơn đã gửi hoặc đã duyệt.
3. Chủ vào **Chờ duyệt**, xem nội dung/tư liệu, chọn tên kênh, nền tảng, giọng đọc, ghi chú và hồ sơ khách nếu có. Có thể gắn hồ sơ đã lưu riêng cho từng Telegram ID trong tab Khách hàng. Bấm **Duyệt & tạo video** mới tạo một job cho n8n; duyệt lặp lại không tạo thêm job.
4. Khách xem trạng thái qua **Đơn của tôi** hoặc `/orders`; bot báo khi video dựng xong và đang chờ Studio kiểm tra. Chủ mở bản nháp bằng trình chỉnh sửa hiện có, xem/xuất MP4 rồi bấm **Gửi MP4 cho khách** và xác nhận người nhận trong màn Đơn Telegram. Bản đầu vẫn do chủ gửi.
5. Video giao khách có nút **Duyệt video**, **Yêu cầu sửa**, **Tải MP4 gốc 1080p** và **Cần hỗ trợ**. Khách chọn sửa rồi gửi một mô tả đầy đủ bằng chữ; bot xếp hàng chỉnh bản dựng hiện tại, kiểm tra qua quy trình sản xuất và tự giao bản mới. Khách duyệt cập nhật cùng cờ duyệt của đúng phiên bản trong Studio để đăng social; dự án vẫn được giữ để sửa tiếp. Nút bản cũ không được áp dụng cho bản mới; sự kiện Telegram lặp không tạo thêm tác vụ. Bản cũ đã mất dữ liệu biên tập cần chủ kiểm tra khả năng khôi phục trước khi sửa tiếp.
6. Bot chỉ giao MP4 H.264 có cạnh ngắn từ 1080 pixel, tối đa 50 MB; không tự hạ độ phân giải để gửi. Mỗi bản giao được lưu nguyên vẹn, kiểm tra SHA-256 và có thể tải dưới dạng Tệp gốc. Nếu sản xuất hoặc gửi bản sửa lỗi, bot báo cần Studio kiểm tra, giữ bản đã giao và không tự gửi lại khi chưa xác định kết quả lần gửi trước.
7. **Cần hỗ trợ** nhận tin nhắn trao đổi riêng với Studio, không chạy sửa video. Chủ xem và **Trả lời khách** tại chi tiết đơn Telegram. Tư liệu thay thế trong lượt sửa hiện đi qua hỗ trợ; sửa tự động nhận yêu cầu bằng chữ và dùng tư liệu sẵn có của dự án.

Giao file trực tiếp giới hạn 50 MiB, không tự nén giảm chất lượng. MP4 được kiểm tra revision và hash, chụp thành bản gửi riêng; bấm lặp cùng revision đã giao không gửi thêm. Nếu mất kết nối sau khi bắt đầu upload hoặc khởi động lại trong lúc gửi, đơn chuyển **Cần xác nhận gửi**: kiểm tra chat, chọn **Khách đã nhận** hoặc chủ động xác nhận gửi lại. Khách cũng có nút **Đã nhận video** để xác nhận đúng đơn/bản giao. Không có retry upload tự động có thể gây gửi trùng. Nội dung và tư liệu của đơn được lưu lại trong MySQL/storage để Studio xem yêu cầu gốc.

Chạy kiểm tra bot riêng từ backend:

```powershell
node --experimental-test-module-mocks --import tsx scripts/check-telegram.ts
```

Kiểm tra dùng bảng MySQL tạm riêng, FFmpeg tạo MP4 H.264 1080p thật và HTTP Telegram giả lập trên localhost; kiểm tra quyền, duyệt đồng thời, sửa tự động, chống sự kiện lặp/nút bản cũ, tải đúng byte gốc, hỗ trợ, bản sửa lỗi và mất kết nối khi giao. Kết quả provider trong bài kiểm tra được giả lập; không gọi model, không gửi tài khoản Telegram thật. Cần thử một đơn qua bot thật để xác nhận trải nghiệm với Telegram và luồng sản xuất hiện tại.

## Tạo và sửa video bằng n8n + Remotion

MySQL local chạy với `--skip-log-bin`: không phát sinh binlog replication; log container giới hạn 3 tệp × 10 MB. Volume `studio_mysql` vẫn lưu dữ liệu bình thường. Nếu chuyển sang hệ thống có replication hoặc khôi phục theo thời điểm, cần cấu hình binlog và retention phù hợp cho hệ thống đó.

Bundle webpack Remotion dùng lại giữa các tiến trình tại `target/remotion-cache`, khóa theo mã renderer và package lock. Chỉ một tiến trình build tại một thời điểm; cache giữ bản hiện tại, một bản cũ và các bản đang được tiến trình sống sử dụng. Có thể đổi thư mục bằng `STUDIO_RENDER_CACHE_DIR` sang một thư mục cache riêng. Bộ `npm test` dùng workspace riêng cho bundle, biên nhận preflight và ảnh kiểm tra; có dấu chủ sở hữu/PID và tự dọn khi kết thúc kể cả khi test lỗi. Nếu bị tắt cưỡng bức, cơ chế thu hồi workspace mồ côi hiện có dọn bù sau thời gian an toàn, không đụng cache của tiến trình sống. `STUDIO_PREFLIGHT_CACHE_DIR` chỉ định cache preflight riêng khi chạy công cụ kiểm tra; mặc định của ứng dụng vẫn là `storage/runtime/preflight`. `STUDIO_PICTURE_CACHE_DIR` đặt cache ảnh riêng cho công cụ kiểm thử, giữ nguyên video mẫu và phân tích tham khảo trong kho thật. Đây là cache biên dịch và kiểm tra, không phải MP4, nguồn hay bản nháp trong `storage`.

n8n là nơi duy nhất điều phối sản xuất: tự lấy job đang chờ mỗi 3 giây, chia nguồn/cảnh cho từng agent, chạy các lô song song, xét kết quả QA, chọn agent sửa và giới hạn vòng sửa. Luồng tổng quát là `evidence → creative → qa → art → media → visual → render`; chỉnh sửa đi qua đề xuất, kiểm tra từng cảnh, lắp bản sửa, QA và xuất. Backend không còn worker chọn công đoạn hoặc vòng lặp tự gọi các agent kế tiếp. Checkpoint nằm trong `jobs.state`; n8n đọc trạng thái để tiếp tục phần chưa đạt. Các lời gọi ý tưởng, viết/sửa kịch bản và caption có vai trò `direction`, dùng Codex theo `STUDIO_DIRECTION_PROVIDER`. Đọc nguồn và QA dùng Antigravity (`AGY_MODEL`). Các lời gọi dựng/sửa mã cảnh, sửa lớp hình, sửa lỗi biên dịch và vá TSX có vai trò `scene`, đi qua `STUDIO_SCENE_PROVIDER`; cấu hình hiện tại chọn Antigravity.

Với checkpoint cũ thiếu binding, n8n giao riêng việc QA lại bản dựng (`repair.recovery-review`), đánh giá đề xuất (`repair.recovery-validate`), rồi chọn lưu hoặc loại đề xuất (`repair.recovery-commit` / `repair.recovery-reject`). Backend kiểm tra receipt và đầu vào hiện tại ở mỗi bước; bước lưu/loại không gọi model. Workflow xử lý lỗi đọc trạng thái execution rồi quyết định dừng hoặc đưa lại vào hàng chờ. Sau một execution bị crash, n8n cho phép tối đa hai lần tự phục hồi từ checkpoint; lỗi HTTP/tác vụ thông thường được ghi nhận để người dùng thử lại. Khi áp dụng quyết định kết thúc, backend thu hồi quyền ghi của execution cũ và hủy tác vụ còn chạy.

Backend vẫn kiểm tra schema, biên dịch và retry có giới hạn cho lỗi transport hoặc giao thức phản hồi trong một tác vụ. Quyết định chuyển công đoạn, gọi QA lại hay mở vòng sửa sản xuất thuộc n8n.

`npm test` có kiểm tra lifecycle bằng một server n8n Docker riêng, giữ lịch tự lấy job và workflow lỗi. Có thể chạy riêng trong backend bằng `node --experimental-test-module-mocks --import tsx scripts/check-workflow-api.ts --n8n-lifecycle`. Kiểm tra dùng MySQL, HTTP, Remotion/FFmpeg và SIGKILL/restart n8n thật; phản hồi Gemini là fixture, không đánh giá chất lượng sáng tạo của model. Container và bảng dữ liệu kiểm thử được dọn sau khi chạy.

`agentSkills.ts` ghép hợp đồng runtime trong `resources/skills/video-agents/` với các đoạn từ skill gốc repo: đạo diễn nhận hướng dẫn khách hàng, ý tưởng và thời lượng tham khảo; người dựng cảnh nhận hướng dẫn bàn giao, quy tắc Remotion và bố cục tiếng Việt; QA hình ảnh nhận bàn giao và khả năng đọc tiếng Việt. Agent trích nguồn không nhận hướng dẫn thiết kế. Brief khách hàng hiện tại ưu tiên hơn các mặc định sáng tạo; QA không biến ví dụ phong cách hay thời lượng tham khảo thành điều kiện chặn. Tệp không đổi được đọc từ cache trong bộ nhớ; sửa phần được sử dụng làm đổi prompt và khóa checkpoint tương ứng. Không có lượt AI mới để đọc hoặc tóm tắt skill.

Mỗi lời gọi qua Antigravity chạy `agy` trong một thư mục tạm `moc-agent-*`, với hướng dẫn, dữ liệu và bản sao tư liệu của đúng công đoạn. Hồ sơ khách hàng được backend chọn và chụp vào draft, rồi truyền qua `brief.channelProfile`, `brief.skill`, `brief.settings` cùng yêu cầu hiện tại; CLI không tự tìm hồ sơ trong repo. Dữ liệu ngắn nằm trực tiếp trong prompt, dữ liệu dài được chia tệp để CLI đọc. Backend kiểm tra JSON và việc đọc đủ tệp được giao, giữ kết quả trong bộ nhớ rồi gọi `rm` trong `finally` trước khi trả kết quả cho công đoạn lưu checkpoint. Checkpoint và tài nguyên video nằm ngoài thư mục tạm. Workspace có dấu chủ sở hữu của đúng ứng dụng. Khi kết thúc, backend thử xóa có retry; nếu còn khóa file hoặc bị tắt cưỡng bức, quét bù lúc nhàn thu hồi thư mục riêng đã mồ côi hơn một giờ, không đụng thư mục đang dùng hoặc của ứng dụng khác. Thao tác dọn này cũng không xóa lịch sử/cache riêng do CLI quản lý ở nơi khác.

Phân vai model: `STUDIO_DIRECTION_PROVIDER=codex`, `CODEX_DIRECTION_MODEL=gpt-6.1-sol`, `CODEX_DIRECTION_EFFORT=high` cho ý tưởng/kịch bản; `STUDIO_SCENE_PROVIDER=agy`, `AGY_MODEL=gemini-4-neon-high`, `AGY_FIXED_EFFORT=1` cho dựng cảnh và các vai trò còn lại. Cờ fixed giữ đúng Gemini high cả khi caller đề nghị medium/xhigh. Codex CLI phải cài và đăng nhập trước (`codex login status`); `CODEX_PATH` trỏ tới executable native, trên Windows là `codex.exe`, không dùng shim `.ps1`/`.cmd`. `CODEX_TIMEOUT_SECONDS=480` là deadline cho lượt Codex. Phân vai không đổi bộ skill chuyên môn theo hồ sơ. Cần restart API để nạp cấu hình mới; không thay bản dựng đã lưu hoặc tự gọi model dựng lại video cũ.

Codex chạy qua [CLI không tương tác](https://learn.chatgpt.com/docs/non-interactive-mode), nhận packet qua stdin, phiên ephemeral và sandbox read-only, không nạp cấu hình MCP/hook của người dùng. Ảnh được đính kèm trực tiếp; mã cảnh và tài liệu TSX/văn bản được backend chuyển nguyên vẹn trong packet UTF-8 qua stdin, không cần Codex chạy lệnh đọc file. Shell, unified exec và gọi agent phụ bị tắt. Sửa lớp/cảnh có phạm vi rõ chỉ gửi mã trong phạm vi đó. Yêu cầu toàn bản dựng vẫn nhận đầy đủ mã các cảnh được caller cung cấp để không đoán hoặc bỏ sót phạm vi; với Gemini, cơ chế đọc mã theo nhu cầu vẫn giữ nguyên. Kết quả nhắc tới mã ngữ cảnh không được cung cấp sẽ bị chặn. Backend vẫn kiểm tra schema, biên dịch và QA như trước. Có tiến độ model/PID, deadline và số token; timeout, hủy, quota hoặc JSON sai giữ checkpoint, không tự đổi về Gemini hay chạy lại Codex. Đổi model/mức suy luận dựng cảnh làm mất hiệu lực checkpoint dựng tương ứng; không làm mất QA nguồn chỉ vì đổi họa sĩ.

Kiểm tra adapter bằng `node --experimental-test-module-mocks --import tsx scripts/check-codex-scenes.ts`: child CLI giả lập; kiểm tra Codex viết kịch bản bằng Sol/high, Gemini Neon/high cho nguồn/QA/dựng cảnh, checkpoint riêng từng vai trò, truyền nguyên vẹn mã cảnh Unicode/phạm vi, thiếu ngữ cảnh, timeout/hủy, quota, schema sai, usage và dọn workspace. Không dùng kết quả giả lập làm bằng chứng về chất lượng sáng tạo của Codex.

Agent viết React/Remotion TSX từng cảnh. Preview và MP4 dùng cùng composition. Thời lượng, số từ, số cảnh và phong cách không bị ép theo kênh. Visual check xem khung hình mẫu thực tế; người vận hành vẫn có thể phát toàn bộ video để nghe và xem chuyển động.

n8n dùng image chính thức `docker.n8n.io/n8nio/n8n`, đóng gói từ dự án [n8n-io/n8n](https://github.com/n8n-io/n8n). Repo này chỉ viết workflow và tác vụ cho Studio. `workflows/video-controller.mjs` được nhúng vào node Code của workflow; Switch giao mỗi loại tác vụ sang node HTTP riêng. Backend cung cấp thao tác nguyên tử qua `/api/internal/jobs/:id/tasks/:task`, dùng lease và request ID để chặn execution cũ và tránh thực hiện lại cùng tác vụ. `queue.ts` chỉ cấp quyền xử lý dữ liệu khi n8n yêu cầu, không chạy lịch hay chọn bước. Workflow lỗi của n8n ghi lỗi về đúng execution; nút thử lại đưa job vào hàng chờ để n8n tiếp tục.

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

MySQL giữ bản hiện tại trong `drafts.output`, bản chụp dự án video trong `draft_revisions`, cùng dữ liệu nguồn/job/hồ sơ và các bảng khách hàng Telegram. `publication_attempts` giữ yêu cầu đăng trước khi gọi Buffer. Migration 016 thêm hai bảng bảo vệ này; migration 017 thêm mốc cập nhật/index cho đồng bộ thay đổi; migration 018 thêm index cho nhận job theo thứ tự tạo. Migration 019 thêm `publishing_accounts` gắn tài khoản với ID hồ sơ, thay khóa chống trùng bằng `(draft_id, revision, account_id)` và lưu riêng lịch, caption, media upload, mã bài và trạng thái từng kênh. Lịch cũ thiếu tài khoản được giữ để xem lịch sử, không tự gán sang hồ sơ. Không tự phục hồi nguồn đã mất của bản MP4-only cũ.

Duyệt trong Studio hoặc khách duyệt qua Telegram cùng xác nhận **đúng phiên bản MP4 được phép đăng social**. Backend dùng chung cờ `output.approved` và kiểm tra revision/MP4; Telegram giữ thêm dấu vết ai duyệt và lịch sử phản hồi. Duyệt, giao khách và xác nhận đăng không xóa dự án video: giữ nguồn, hồ sơ khách đã chụp, kịch bản, mã cảnh, timeline, lời đọc và dữ liệu kiểm tra để sửa tiếp. Sửa video đã duyệt tạo phiên bản mới chưa duyệt; MP4 đã giao và caption của revision cũ giữ nguyên. Bản đã đăng vẫn giữ dữ liệu dự án; thay đổi tiếp cần bản sửa riêng cho bài đã đăng. Chỉ thao tác xóa dự án mới thu hồi dữ liệu riêng, với kiểm tra tham chiếu dùng chung. Những bản cũ đã mang `output.finalized` do cơ chế trước đây vẫn tải/đăng được; thiếu nguồn/timeline thì không tự coi là sửa được. Luồng đăng nhận `POST /api/internal/drafts/:id/published` với header `X-Studio-Token` và `status=published`, `revision`, `platform`, `postId`, `url`, `publishedAt` từ xác nhận thực tế của nền tảng.

Kiểm tra hồi quy: `npm.cmd --prefix src/main/backend test`. Bộ kiểm tra dùng phản hồi model giả lập, chạy controller n8n được sinh và database, HTTP, Remotion, FFmpeg thật; không gọi Gemini. Cần MySQL, dependencies Python/media và API đang chạy để phục vụ font/tài nguyên. Kiểm tra giao diện bằng `node scripts/check-layer-recovery.mjs` và `node scripts/check-approval-ui.mjs` từ thư mục backend khi web/API đang chạy: dùng dự án giả lập riêng, chặn các request của fixture, không đọc hoặc sửa dự án người dùng. Ca kiểm tra gồm sửa đúng lớp, tải lại trang, timeout kết nối, kết nối lại, nhận lượt thử lại giữa hai lần lấy tiến độ và bảng sản xuất/danh sách khi mạng chậm. Luồng có gọi model thật chỉ chạy khi chủ động dùng `npm.cmd --prefix src/main/backend run test:live`. Chạy graph trong n8n Docker thật bằng `node --experimental-test-module-mocks --import tsx scripts/check-workflow-api.ts --n8n-engine` từ thư mục backend; phép thử dùng database n8n tạm và phản hồi model giả lập. Kiểm tra mã bằng build backend và typecheck/lint frontend.

Kiểm tra đồng bộ duyệt trên giao diện: khi web đang chạy ở cổng 3000, chạy `node scripts/check-approval-ui.mjs` từ thư mục backend. Kiểm tra dùng draft giả lập qua HTTP interception, xác nhận Studio nhận trạng thái duyệt bên ngoài, vẫn sửa được và giữ thay đổi chưa lưu; không ghi vào dự án/khách thật.

Khi sử dụng tool, chạy backend bằng `npm start`; `npm run dev` có watch chỉ dành cho phát triển khi không có video đang sản xuất. Sửa mã trong lúc watch đang chạy có thể ngắt công đoạn. Không chạy đồng thời nhiều backend trên cùng database.

Mỗi cảnh có checkpoint riêng; n8n phát từng lô tối đa 5 tác vụ cảnh đồng thời theo cấu hình `AGY_SCENE_CONCURRENCY` (1–6). Backend chỉ thực thi đúng một cảnh được giao trong mỗi tác vụ, không có nhóm worker dựng cảnh thứ hai. Mỗi lời gọi Antigravity có timeout cấu hình; timeout không tự kích hoạt một vòng làm lại toàn bộ video. Thời gian vẫn phụ thuộc phản hồi model và độ phức tạp của cảnh.

## Bảo vệ quản trị, phiên bản và đăng bài

Web/API chỉ bind loopback. Next proxy từ chối Host/Origin khác địa chỉ Studio và thêm khóa quản trị ở phía server; khóa riêng nằm trong `storage/runtime/admin.key`, được giới hạn quyền cho tài khoản hệ điều hành. API quản trị trực tiếp không có khóa trả 401. Các script vận hành dùng `scripts/studio-fetch.mjs`; route nội bộ n8n vẫn kiểm tra khóa riêng. Không đưa cấu hình local này lên Internet. API trạng thái kết nối không trả lại Buffer API Key; để trống ô khóa khi lưu sẽ giữ khóa đã có.

Preview và render dùng sandbox với origin tách biệt, CSP giới hạn nguồn script/tư liệu và trang chứa chặn chuyển iframe ra ngoài; trình duyệt render đi qua proxy chỉ cho phép tài nguyên Studio và đường giải mã video có nguồn được xác minh; mã cảnh không được đọc trang cha hoặc gọi API quản trị. Remotion dùng bộ nhớ riêng của trang thay cho browser Storage trong sandbox. Kiểm tra `node scripts/check-safety-ui.mjs` dùng một draft giả lập, thử truy cập trang cha/mạng, đối soát lịch và khôi phục phiên bản trên viewport 1440/390.

Lưu tay khóa draft và job trong cùng transaction. Trước khi thay bản hoặc xếp yêu cầu sửa/dựng lại, dự án video được chụp cùng timeline, nguồn, plan, state, hồ sơ và đường dẫn MP4. GC giữ các phụ thuộc của lịch sử. Mở **Lịch sử phiên bản dự án** để khôi phục thành một bản mới chưa duyệt; không ghi đè hay tự duyệt lại bản cũ. Đang có job hoặc lịch đăng thì chưa được đổi head.

MySQL đặt chỗ từng phiên bản/tài khoản trước khi gọi Buffer; bấm lặp hoặc đồng thời không tạo thêm bài. Tạo lịch dùng GraphQL `createPost`, `customScheduled`, `dueAt` UTC và `schedulingType: automatic`; không dùng nhắc đăng tay. Biên nhận phải khớp kênh, giờ, caption, asset và chế độ tự đăng. Lỗi xác định trước khi tạo bài hoặc `MutationError` rõ ràng cho thử lại riêng kênh đó. Mất phản hồi sau khi gửi, biên nhận sai hoặc restart giữa lần gửi chuyển **cần đối soát**, không tự gửi lại.

Studio kiểm tra theo lô các mã bài đã đến giờ đăng, tối đa mỗi 5 phút, không gọi lặp cho toàn bộ lịch tương lai để tiết kiệm hạn mức API Free. `sent` kèm URL HTTPS và chế độ `automatic` mới đánh dấu đã đăng; bản nháp/nhắc tay không được coi là lịch tự đăng. Đối soát thủ công đọc hết các trang liên quan trước khi cho phép xác nhận chưa tạo bài. Callback nội bộ cần khớp mã lượt đăng, revision, nền tảng và mã bài Buffer; biên nhận cũ không đánh dấu bản dựng mới đã đăng.

Migration 020 mở thêm nền tảng YouTube/Instagram và lưu tổ chức/loại tài khoản Buffer trên từng kênh. Dữ liệu sản xuất hiện hữu không bị chuyển sang cơ sở dữ liệu khác.

Kiểm thử từ backend: `node --experimental-test-module-mocks --import tsx scripts/check-multichannel-publishing.ts` dùng MySQL thật với bảng tách biệt và Buffer GraphQL/upload HTTP giả lập, chặn truy cập mạng ngoài. `node scripts/check-publishing-ui.mjs` kiểm tra UI 1440/390px với mọi thao tác ghi bị chặn và giả lập trong trình duyệt. Cả hai tự dọn fixture; không dùng chúng làm bằng chứng đã đăng lên TikTok thật.

## Backup và khôi phục

Khi máy nhàn, bảo trì tạo backup khi bản gần nhất quá 24 giờ; nếu hàng chờ liên tục, bộ nhận job dành một khoảng giữa hai job cho snapshot đến hạn; giữ mặc định 7 bản đã kiểm tra. `STUDIO_BACKUP_DIR` mặc định nằm trong thư mục MTStudio của tài khoản hệ điều hành, ngoài repo. Backup chứa snapshot MySQL nhất quán và tệp dự án; bỏ mô hình có thể tải lại, runtime/credential và cache ranges. Mỗi tệp có SHA-256; bản đang tạo không được coi là hoàn tất. Không xóa phiên bản dự án để giới hạn backup. Upload bị từ chối được thu hồi ngay; upload UUID không có tham chiếu quá 24 giờ được quét bù, có bảo vệ file đang nhận.

Bản local không bảo vệ khỏi hỏng ổ C:. Cấu hình `STUDIO_BACKUP_MIRROR_DIR` tới ổ ngoài/NAS, hoặc `STUDIO_BACKUP_REMOTE=telegram-vps` sau khi cập nhật gateway/relay. Bản VPS được nén và mã hóa AES-256-GCM bằng khóa dẫn xuất từ khóa ghép nối, truyền theo chunk có hash và xác minh trên VPS trước khi đánh dấu hoàn tất. VPS chỉ giữ 7 manifest backup gần nhất; namespace này tách khỏi MP4/tư liệu khách. Khi khôi phục trên máy mới cần khóa ghép nối gốc từ cấu hình gateway được bảo vệ; khóa không nằm trong backup. Không bật đồng thời hai đích sao lưu độc lập.

Nút sao lưu/API trả về `202` rồi cập nhật tiến độ; CLI chờ đến khi hoàn tất, hoặc dùng `--wait` để theo dõi lượt đang chạy. Chỉ khóa thay đổi dự án trong lúc chụp dữ liệu/nén; việc chuyển bản mã hóa lên VPS chạy nền và không giữ khóa dựng video.

Từ thư mục backend:
```powershell
node --import tsx scripts/backup.ts
node --import tsx scripts/backup.ts --wait
node --import tsx scripts/backup.ts --verify <thu_muc_backup>
node --import tsx scripts/backup.ts --download <backup-id> <thu_muc_moi>
node --import tsx scripts/restore-backup.ts <thu_muc_backup> studio_restore_kiemtra <storage_moi>
```
Lệnh restore chỉ nhận database tên `studio_restore_*` chưa tồn tại và thư mục mới, giữ nguyên production. Tài khoản MySQL cần quyền tạo database; dùng `RESTORE_MYSQL_USER` và `RESTORE_MYSQL_PASSWORD` cho tài khoản phục hồi có quyền đó. Khôi phục sửa đường dẫn storage tuyệt đối trong database/JSON metadata và giữ ID nguồn; cache/bằng chứng có hash phụ thuộc đường dẫn có thể cần dựng/kiểm tra lại; không tự đổi ứng dụng sang database phục hồi. Các bản cũ chỉ còn MP4 vẫn chỉ phục hồi được dữ liệu thực tế còn lưu.

Mặc định toàn máy nhận tối đa 1 job sản xuất (`STUDIO_JOB_CONCURRENCY=1`, cho phép 1–4), tối đa 3 lời gọi AI đang chạy (`STUDIO_AGENT_CONCURRENCY=3`, cho phép 1–12), ngoài hàng đợi render 1 lượt. `AGY_SCENE_CONCURRENCY` vẫn là mức song song trong từng job. Đồng bộ VPS dùng watermark/index, truy vấn gộp và chỉ gửi dữ liệu thay đổi theo lô 100; bộ nhớ chống gửi lặp có giới hạn.

## Một địa chỉ truy cập

Người dùng chỉ mở `http://127.0.0.1:3000`. Next.js chuyển tiếp `/api`, `/media` và `/studio` đến backend bằng `STUDIO_API_INTERNAL` phía server. Browser không gọi trực tiếp API 4000 hoặc n8n 5678. Các cổng tiến trình trong phần kiến trúc là kết nối nội bộ trên cùng host; khi triển khai chỉ đưa cổng web qua reverse proxy/domain.

Trang kết nối không dẫn người dùng vào màn tạo owner n8n nữa. Owner account thuộc phần quản trị workflow; workflow hiện được nhập/publish bằng script. Không tắt hoặc bỏ qua xác thực n8n.

Luồng mới gộp viết nội dung và chỉ đạo hình ảnh trong một lượt `creative`, có visualIdentity dùng chung cho các cảnh. Tư liệu chữ ngắn được giữ nguyên trích dẫn để kiểm tra xuất xứ, không cần một lượt model riêng chép lại. Nguồn dài hoặc hình ảnh vẫn được xử lý theo loại nguồn. Reviewer xem dữ kiện và chất lượng hình ảnh trong cùng một lời gọi; không có role đạo diễn mỹ thuật riêng. Lỗi nhìn thấy như chữ không đọc được, chồng lấn hoặc sai yêu cầu có thể chặn; sở thích trang trí và chi tiết chỉ do AI tự đề xuất không buộc sửa. Kiểm tra ảnh lấy mẫu không chứng minh được toàn bộ chuyển động.
# Voiced rough-cut review

Normal video generation keeps the n8n evidence → creative → QA → art → media → visual → render route. The backend checks a minimal Remotion still before evidence/model work, prepares narration for scene art, then encodes a voiced 360px rough cut with the **same Studio composition, scene code, timeline, fps and frame numbers** used for the 1080px final. Only render scale and encoding quality differ. Existing drafts retain their player and legacy timing behavior.

Frame-driven visual ranges use the original full composition and absolute frame ranges. Keys include overlapping visual/text inputs, media bytes, font bytes, canvas metadata and global composition duration. Local outgoing changes can reuse an unaffected continuation without repaint or fresh video-frame rendering; the assembled MP4 is still decoded at the real adjacent boundary for review. Audio is mixed globally through Remotion PCM and encoded once to AAC, preserving ducking and avoiding audio gaps between chunks. Changed global duration/frame bounds invalidate reuse conservatively. Untracked environmental effects, dynamic assets and wall-clock animation disable range reuse. Render caches for an existing production draft remain in its workspace for revisions. Approval never releases project inputs; only unreferenced artifacts or explicitly deleted projects are collected.

Dọn theo sự kiện: lưu bản mới thu hồi artefact cũ hết tham chiếu; xóa dự án và kết thúc test thu hồi tài nguyên riêng. Duyệt/giao/đăng video không phải thao tác lưu trữ hay xóa nguồn; workspace của dự án còn tồn tại được giữ để sửa theo phản hồi khách.

Quét bù lúc API khởi động và mỗi **30 phút**, chỉ khi không có job chạy/chờ, không còn worker/render đang hoạt động và CPU trung bình dưới 20% trong mẫu một giây. Kiểm tra lại trạng thái Studio sau mẫu CPU; máy bận thì bỏ qua lượt đó, chờ chu kỳ sau. Quét bù thu hồi file Remotion/rough mồ côi, cache dư trong `storage/exports/ranges`, thư mục xuất tạm bị ngắt và workspace UUID trong `storage/roughcuts` đã mất bản nháp lẫn mọi tham chiếu. Chỉ xét artefact không được database hoặc biên nhận đang dùng tham chiếu, đã không được sử dụng ít nhất một giờ. MP4 thành phẩm, bản giao khách và phụ thuộc của bản dựng còn dùng được giữ. Luồng này dùng một tiến trình API như cấu hình hiện tại. Các bài kiểm tra render tổng hợp có UUID và workspace riêng, tự xóa SQL/workspace trong `finally`, không ghi bản thử vào kho thành phẩm chung.

`npm run test:live` tự xóa bản nháp do chính nó tạo sau khi kiểm tra; truyền ID bản nháp có sẵn thì giữ bản đó. Các kiểm tra editor/replay/caption/single-origin nhận ID được truyền trực tiếp, không dùng file ID cũ trong `target`. Ảnh kiểm tra UI chỉ nằm trong thư mục tạm và được dọn. `check-qa-live.ts --live` không ghi báo cáo mặc định; dùng `--report <file>` hoặc `--resume <file>` khi chủ động cần lưu kết quả/tiếp tục lượt kiểm tra.

`src/shared/narration.ts` owns phrase resolution for scene text/motion and SFX. New scene components receive `resolveCue(phrase)` and `cueFrame(phrase, fallbackFrame)`, plus separate speech and scene durations. Vietnamese integer and slash/dot date expansion supports common readings; unsupported readings remain unresolved rather than claiming measured timing. Native provider boundaries, audio-aligned cues, verified coarse anchors and estimates carry distinct provenance and granularity. Uniform token spacing over a measured WAV is explicitly an estimate. A phrase inside a sentence anchor is also estimated, unless the entire verified anchor matches.

New local VieNeu narration synthesizes utterances separately at sentence/newline boundaries, joins their unchanged 48 kHz PCM with 150 ms gaps, and verifies every container's sample range/hash against the final WAV before emitting `verified-anchor` / `utterance` cues. The cue carries the final WAV hash and exact source sample range. The complete utterance must match; a date or word inside it remains estimated. These anchors include leading silence and do not claim acoustic word onset. Native provider positions are preserved. Existing cached WAVs remain reusable with their original estimates; existing drafts are not rewritten. Missing, mismatched or malformed construction evidence falls back to labeled estimates.


The visual stage probes the encoded MP4, decodes stills by zero-based frame number at scene starts/ends, interior points and cue windows, and supplies those stills, original source images/passages, intended transcript, cue provenance and media measurements to one independent reviewer. A required craftReview section and source findings are returned together. Each scene also has three ordered motion-strip windows of five decoded frames, plus individually attached phone-scale focal frames. The persisted packet lists actual sampled frames and uncertainties; sampled-frame review does not claim native full-video or audio inspection. Subjective findings stay advisory. A scene artist receives selected original images, its own failed frame and available actual neighbor frames through the wrapper that verifies successful image-read events.

The Director owns copy, story, ordering and scene count. Source and rough-cut creative repairs each have a persisted maximum of two rounds, each retaining findings, changes and recheck. Repaired narration rebuilds the affected cue map, SFX and downstream starts; unchanged voice is reused from its cache and unchanged scene code is retained. Changed outgoing states are rechecked with incoming boundary frames; neighboring art is repainted only when direction/evidence requires it. An `assembled` round resumes at candidate recheck, preserving its original change receipt. Transport/render failures resume valid checkpoints without allocating a new creative round.

Video chat-edit repairs apply a revision-scoped patch to the actual edited timeline. They cannot rebuild it from the old generation plan. Pending/directed proposals, factual checks, artist packets and cached reviews are bound to current plan/evidence inputs. Artist keys cover the full brief, other scenes, narration, instructions, selected original-image bytes and actual neighbor-frame bytes. Review receipts bind packet/image/frame files and encoded media hashes; mismatched results cannot be reused.

Legacy reserved rounds without these bindings enter explicit recovery. Earlier n8n authoring/media stages retain the cut and defer to review. Recovery archives the original round/cut, refreshes encoded-frame/source evidence and independently checks whether an existing proposal is still appropriate. Compatible proposals keep their reserved round number and receive fresh factual checking; incompatible proposals remain preserved but rejected. Retained-cut reviews are labeled as such and cannot authorize final export: final readiness requires a passing newly rendered candidate receipt. Existing proposal, change and recheck history is not silently replaced or retroactively signed.

Scene modules are compiled against the shared Reveal numeric contract and executed at scene boundaries, cue windows and interior frames before rough MP4 rendering. Sampled execution detects runtime failures without claiming every possible frame is covered. An attributed runtime failure is returned to Gemini for a minimal code patch. The backend persists the proposal before factual rechecking, resumes it after interruptions, and bounds scene repair proposals to two. Recovery binds source bytes, timeline, plan, user request, channel/voice settings and run ownership. Changed inputs require revalidation. Native Antigravity print timeouts receive one bounded transport retry; partial output is never accepted. Content-audit cache keys include their actual instructions and model, while scene-art checkpoints retain unchanged artwork when only content checking changes.

The current cut is playable through `/api/drafts/:id/rough-cut` and shown on unfinished drafts. Visual exhaustion retains that cut and findings with `review-needed`; the editor shows the retained timeline, collapses detailed findings and asks for a new edit instead of offering an exhausted retry loop. Legacy exhaustion is displayed through the same recovery flow. Final export requires a passing independent receipt matching current inputs **and the encoded rough-cut file hash**, including on retry. Export saves an unapproved revision atomically with job completion; revision approval remains separate. Downloading an already saved export validates its original receipt and file bytes without rerendering it against changed renderer code.

Repairs run with the same bounded scene concurrency as initial art. Local legibility, overlap and timing findings patch existing TSX in the named scenes and preserve the timeline and audio. They skip the director and full scene authoring. Factual repairs return changed copy or scene wording while retaining all art specifications. Passing source QA is reused when its exact consumed inputs match; JSON member order does not invalidate it. In-flight tasks drain on failure, and completed scene checkpoints survive. Parallel progress retains the other active tasks instead of displaying completion while work continues.

Sửa riêng lớp qua `POST /api/drafts/:id/layer-edit` nhận `requestId`, phiên bản, lớp được chọn và bản dựng/caption hiện tại, rồi trả `202`. n8n xử lý yêu cầu; đề xuất được lưu trước QA, kết quả và bản xem trước được giữ trong checkpoint của dự án khi mất kết nối. QA bị ngắt sẽ dùng lại đề xuất đã lưu, không gọi lại agent chỉnh sửa. Gửi lại cùng mã yêu cầu không tạo thêm lượt AI. Tải lại trang có thể mở bản sửa đã lưu; kết quả không tự áp dụng vào phiên bản mới hơn và vẫn cần bấm **Lưu bản dựng**. Tiến độ nêu rõ lớp, bước đề xuất, đối chiếu nội dung, biên dịch/xử lý âm thanh và lưu kết quả; phần trăm là mốc công đoạn.

Lớp TSX được biên dịch và chạy thử tại các khung hình mẫu trước khi trả kết quả thành công. Chỉ lớp được chọn được chạy thử, giữ thời lượng toàn bản dựng để các cảnh dùng `useVideoConfig()` không nhận ngữ cảnh sai. Mã không chạy được sẽ không ghi đè bản đã lưu.

Các yêu cầu đọc dữ liệu từ giao diện có hạn 10 giây, kết hợp với tín hiệu hủy khi rời trang. Hết hạn lấy tiến độ không hủy hoặc gửi lại yêu cầu sản xuất. Trang biên tập thử kết nối lại và so sánh cả `jobRun` của API trạng thái, nên vẫn nhận ra lượt thử lại đã chạy rồi lỗi giữa hai lần lấy dữ liệu, dù phiên bản và trạng thái cuối không đổi. Bảng sản xuất, danh sách bản nháp và đơn Telegram không chồng các lượt lấy dữ liệu khi mạng chậm.

Lưu bản dựng tạo phiên bản biên tập mới; file MP4 được xuất theo phiên bản đó khi bấm **Tải MP4**. Trong lúc chờ, giao diện đọc `GET /api/drafts/:id/export-status` để hiện vị trí hàng render, trạng thái đang dựng/nhận file và thời gian đã chờ; đọc tiến độ không tạo thêm lượt render hay AI. Tải file gắn `expectedRevision` để chặn lấy nhầm phiên bản sau một lần lưu khác. Lỗi xuất file trả lại quyền thao tác, không để nút tải khóa vô hạn. Kiểm tra giao diện tải bằng `node scripts/check-download-ui.mjs` (có thể đặt `STUDIO_TEST_WEB` tới web kiểm thử riêng).

Khung chỉnh sửa có **Chỉ sửa cảnh đang chọn** (`targetScenes` trong API chat-edit): chỉ mã của các cảnh này được gửi cho model; các cảnh khác chỉ cung cấp tóm tắt ngữ cảnh. Backend chặn thay đổi ngoài phạm vi, caption/nhạc/thứ tự hoặc thêm/xóa cảnh trong chế độ này. QA phát hiện lỗi ngoài phạm vi sẽ giữ bản cắt và yêu cầu một yêu cầu sửa rộng hơn, thay vì tự sửa lan hoặc lặp lại. Clip đã tách dùng **Sửa riêng lớp này** để chọn đúng ID. Nút **Dừng và giữ bản đang sửa** hủy lượt hiện tại, giữ checkpoint và không xóa MP4 đã lưu.

Agent chỉnh sửa nhận chỉ mục cảnh và lời đọc trước; TSX/SVG/cues nằm trong các tệp ngữ cảnh riêng của workspace, được mở theo nhu cầu trong cùng một lượt AI. Backend không chấp nhận thay đổi mã hoặc xóa cảnh khi agent chưa đọc đủ mọi phần mã tương ứng. Yêu cầu rộng vẫn truy cập được mọi cảnh, không tự suy đoán phạm vi từ cảnh đang chọn; sửa caption không buộc đọc mã toàn video. Không thêm agent chọn phạm vi hay lượt lập kế hoạch riêng.

QA dữ kiện của bản sửa có cache gắn với nguồn/tệp gốc, chính sách/model, hồ sơ, yêu cầu và nội dung thực tế. Bản vá hình ảnh không đổi lời/caption dùng lại kết quả còn hợp lệ; khi đổi câu chỉ giữ các claim có bằng chứng còn khớp, kiểm lại ngữ cảnh trong cảnh, hai cảnh kề và caption liên quan. Đổi nguồn, hồ sơ, yêu cầu, thứ tự cảnh, dấu kiểm chứng hoặc nhóm điều kiện thì mở rộng kiểm tra. Không kế thừa một cờ pass rời rạc.

Với yêu cầu có phạm vi cảnh rõ ràng, lượt kiểm hình đầu của lần sửa sau có thể kế thừa QA đạt trước đó: cần receipt, MP4/khung hình, timeline, caption, media và toàn bộ phụ thuộc reviewer/renderer/nguồn/hồ sơ còn khớp. Kiểm lại cảnh yêu cầu, cảnh thực sự đổi và hai phía chuyển cảnh; các vùng còn lại phải giữ nguyên range hoặc decoded pixels đã kiểm. Nhãn hiển thị mới cũng được dùng để lấy đúng nguồn bằng chứng. Yêu cầu rộng, thay đổi bố cục chung/thứ tự, nguồn/chính sách đổi, proof cũ thiếu/hỏng hoặc có verdict lỗi mới hơn sẽ dùng kiểm tra đầy đủ. Lưu bản dựng giữ baseline/cache có ràng buộc để lần sửa tiếp sử dụng; không biến QA cũ thiếu provenance thành proof mới. Lần đầu sau đổi cơ chế kiểm tra có thể cần QA đầy đủ để tạo baseline hợp lệ.

Worker gửi heartbeat mỗi 10 giây. Mất quyền sở hữu, lỗi ghi checkpoint hoặc hết hạn ghi 10 giây sẽ hủy tác vụ AI; watchdog dừng job thiếu heartbeat 90 giây, giữ checkpoint và chờ người dùng tiếp tục. Hạn `AGY_TIMEOUT_SECONDS` dùng chung cho các lần thử của một yêu cầu, gồm cả thời gian chờ suất chạy và chuẩn bị tư liệu, cộng tối đa 15 giây thu hồi tiến trình; lỗi JSON hoặc transport không cấp lại nguyên một hạn mới. Luồng stdout hỏng cũng đóng tiến trình con. Nhật ký hiển thị riêng tín hiệu từ Antigravity, số tệp/ảnh đã đọc và hạn còn lại; heartbeat của worker không được dùng làm bằng chứng AI đang tiến triển. Chi tiết và số liệu từng lần gọi vẫn được giữ trong phần mở rộng.

Dừng job được truyền xuống Remotion (video từng đoạn/toàn cảnh, phối âm, ảnh chạy thử) và FFmpeg ghép file/xử lý lớp âm thanh. Hàng render nhả lượt sau khi renderer thực sự kết thúc. Trên Windows, job có thể hủy dùng chế độ mã hóa sau khi chụp khung hình để tránh lỗi pipe `EPIPE` của encoder chạy song song khi hủy; các tab chụp khung hình vẫn chạy song song. `check-render-cancellation.ts` hủy hai render thật giữa chừng rồi kiểm tra lượt tiếp theo xuất đúng MP4, không dùng AI.

Sửa theo QA gửi các khung hình được trích dẫn trong lỗi, ngoài ảnh ngữ cảnh. Các mốc `khung`, `khung hình`, `khung mẫu`, `frame`, danh sách và khoảng đều được đọc; kiểm lại giữ cả điểm giữa khoảng, ưu tiên đúng cửa sổ lỗi. Khi người dùng sửa tiếp bản cắt đang giữ, yêu cầu giữ liên kết/hash MP4 tương ứng thay vì dùng ảnh của phiên bản đã lưu trước đó.

Khi QA chỉ ra một cảnh trong video đã chỉnh qua chat, backend chỉ gửi mã cảnh đó và khung hình liên quan để vá. Nếu lỗi nằm ở caption, bản sửa giữ nguyên MP4. Với video tạo mới, chỉnh lời hoặc thời lượng một cảnh giữ các clip còn lại và dời mốc bắt đầu theo chênh lệch thời lượng. Một cảnh dùng React state có thể giữ nguyên đoạn phim từ lần QA trước của bản nháp khi đầu vào và hash của đoạn phim đều khớp. Khi QA báo đồng thời lỗi dữ kiện, caption và hình ảnh, backend giữ phạm vi từng lỗi. Lượt kiểm lại nhận đoạn nguồn nguyên văn liên quan, khung đầu, giữa, cuối, các frame được QA nêu và một chuỗi chuyển động ngắn của cảnh cần kiểm. Caption có thể kiểm riêng với thời lượng thực của MP4. Các cảnh còn lại dùng kết quả trước nếu đầu vào và đoạn hình khớp. Khi một cảnh dịch vị trí, backend có thể so sánh các frame đã giải mã để xác nhận. Thay đổi bố cục toàn video, thứ tự cảnh hoặc phụ thuộc đã mất hiệu lực cần kiểm tra rộng hơn. Nếu lượt kiểm bị ngắt, lần thử lại tiếp tục với phạm vi đã lưu.

Nếu HTTP bị gọi lại, request ID và khóa tác vụ cho phép lấy lại kết quả đã lưu hoặc báo tác vụ vẫn đang chạy; n8n chờ và gọi lại cùng assignment. Backend không tự xếp một workflow thứ hai. Lỗi workflow được n8n ghi về execution đang sở hữu job. Dừng theo yêu cầu làm mất hiệu lực lease và hủy các tiến trình AI đang chạy. Thử lại tiếp tục qua n8n từ checkpoint hợp lệ. Kiểm tra controller và HTTP/MySQL/media dùng dữ liệu thử riêng; chế độ `--n8n-engine` chạy chính graph đã sinh trong một database n8n tạm, với phản hồi Gemini giả lập.

Kiểm tra quy trình bằng `npm --prefix src/main/backend test`. Bộ kiểm thử tự tạo dữ liệu mẫu, chạy HTTP, database và media thật với phản hồi model giả lập. Kết quả hồi quy được tạo độc lập với bản nháp khách hàng.

## Pipeline nguồn và hình ảnh

Cài Python cùng dependencies trước khi chạy backend: `python -m pip install -r src/main/backend/requirements.txt`. PDF được giao nguyên bản cho Antigravity `read_file`, kể cả PDF scan. PDFium chỉ rasterize trang thành PNG để dùng làm tài sản hình ảnh; không trích chữ thay agent. Mỗi trang phải có bản đọc; lỗi nguồn bắt buộc dừng trước creative. Bản đọc được cache theo bytes PDF và hướng dẫn nguồn.

Creative lưu visualIdentity (chuyên môn, ý tưởng, chất liệu, ánh sáng, bố cục, bối cảnh và motif), đối chiếu tối đa tám thiết kế gần đây của đúng kênh/hồ sơ. Nó dùng khung hình thực tế từ tối đa ba bản có ảnh còn lưu cùng với khung hình của bản đang sửa. Hồ sơ chọn tối đa 16 tên video ở `settings.referenceVideos` từ `storage/references/videos`; không chọn hồ sơ hoặc không khai báo danh sách thì không nạp mẫu nào. Tác vụ phân tích kiểm tra lại mẫu có thuộc hồ sơ của dự án. Phân tích cache theo hash ở `storage/references/analysis`; bảng tham chiếu giữ bốn thời điểm để đối chiếu hình. Phân tích mẫu đọc thêm chuỗi khung hình phần mở đầu và toàn bộ video, ghi câu hỏi, phần hé lộ, cầu nối và kết thúc vào `narrative`. Các mốc thời gian và phụ đề đọc từ ảnh có giới hạn lấy mẫu. Cache phiên bản cũ được phân tích lại khi mẫu được dùng. Mẫu chỉ cung cấp kỹ thuật thị giác; không sao chép thiết kế hoàn chỉnh.

### Skill sản xuất theo chuyên môn và vai trò

| Chủ đề | Cách chọn | Tài liệu agent đọc |
| --- | --- | --- |
| Thuật toán / LeetCode | Hồ sơ Khoa học & Thuật toán và dữ liệu chạy ví dụ đã lưu | [algorithm-video](src/main/backend/resources/skills/algorithm-video/SKILL.md) |
| Khoa học, cơ chế, nghiên cứu | Hồ sơ Khoa học & Thuật toán và đề bài được phân loại là giải thích nguyên lý | [science-video](src/main/backend/resources/skills/science-video/SKILL.md) |
| Marketing | Hồ sơ có `settings.productionSkills = "marketing"` | [marketing-video](src/main/backend/resources/skills/marketing-video/SKILL.md) |

Trong mỗi file, **direction** hướng dẫn đạo diễn và người viết lời. **scene** hướng dẫn họa sĩ chuyển động. **facts** hướng dẫn QA đối chiếu nguồn. **review** hướng dẫn QA xem hình đã dựng. Agent trích nguồn dùng hợp đồng đọc nguồn riêng. Các hồ sơ khác dùng chỉ dẫn khách hàng đã chọn và quy tắc kỹ thuật chung. Backend đọc mục tương ứng từ file khi tạo prompt. Sửa mục đó sẽ ảnh hưởng lần sản xuất tiếp theo dùng nó.

Hồ sơ giữ các lựa chọn của khách như ngôn ngữ, khán giả, giọng điệu và thư viện mẫu. Dự án chụp lại hồ sơ lúc tạo. Với hồ sơ giáo dục, `settings.referenceGroups.algorithm` và `settings.referenceGroups.science` chia các tệp đã chọn trong `referenceVideos` theo chủ đề. Danh sách mẫu hoạt động trong bước tham khảo và dựng cảnh. Hai mẫu hồ sơ nằm trong [customer-profiles](src/main/backend/resources/skills/customer-profiles).

Với hồ sơ bật `settings.algorithmTrace`, Studio chạy một ví dụ JavaScript trong QuickJS ở bước tập hợp dữ kiện. Có thể ghi đề bài bằng tiếng Việt hoặc đưa chương trình chính xác trong khối `trace-js` chứa JSON với `title`, `inputJson` và `code`. Thân hàm nhận `input`, gọi `emit(state)` khi có quyết định và trả về kết quả. Nguồn “Chạy thuật toán” lưu đầu vào, từng trạng thái, lệnh tracer, kết quả và mã đã chạy. Đạo diễn, họa sĩ và QA nhận cùng dữ liệu. Mảng và đồ thị dùng các API từ [tracers.js](https://github.com/algorithm-visualizer/tracers.js). Hiệu ứng đường tín hiệu dùng kỹ thuật của [Manim](https://github.com/ManimCommunity/manim) và [Motion Canvas](https://github.com/motion-canvas/motion-canvas).

Nền là `Clip.backdrop`, tách khỏi TSX tiền cảnh. Nền có thể dùng ảnh nguồn, SVG trang trí do Gemini tạo, hoặc hiển thị cả hai. Khi kết hợp, cường độ SVG có thể chỉnh độc lập với độ mờ và chuyển động của trang PDF. Agent dùng `@studio/video` cho Reveal/Panel/Title. Kiểm tra chữ, số và khẳng định phát sinh trong mã cảnh chạy trước khi render. Review cuối kiểm tra ảnh thực tế.

Tiến độ và thời gian từng phần nằm trong events và state.activity, gồm render, trích ảnh và chờ AI. Retry giữ các checkpoint còn hợp lệ; receipt lỗi thời được làm mới và đề xuất sửa được xét lại trước khi áp dụng. `POST /api/drafts/:id/regenerate` dựng lại từ nguồn và yêu cầu hiện có, lưu trạng thái cũ dưới `storage/roughcuts/<id>/history` trước khi xếp hàng. Không tự duyệt hoặc đăng.

Các phương pháp thiết kế được tham khảo từ [video-talkcraft](https://github.com/Vincentwei1021/video-talkcraft) (phân biệt diện mạo/chuyển động), [bang-motion](https://github.com/bangtutorial/bang-motion) (chọn giữa các concept, chất liệu và bối cảnh trước khi dựng), [make-awesome-video](https://github.com/NewTurn2017/make-awesome-video) (tham chiếu thành đặc tả và reviewer độc lập). Không chép code hoặc toolkit phi thương mại của video-talkcraft. Những bước duyệt thủ công của các repo được điều chỉnh thành các bước kiểm tra tự động cho luồng tạo video của backend này.

Kiểm tra bổ sung: `node --import tsx scripts/check-video-workflow.ts` trong backend; kiểm tra này dựng MP4 thật, đổi nền và kiểm tra cảnh không đổi được dùng lại.

Lỗi nhãn chữ trong TSX được sửa bằng ID nút literal: AI chỉ được xóa hoặc dùng lại chữ nguyên văn trong nội dung đã duyệt; backend giữ nguyên các phần còn lại rồi biên dịch và kiểm tra độc lập trước render. Trường hợp biểu thức phức tạp mới dùng search/replace khớp duy nhất, với TSX được đọc từ file riêng. Mã và kết quả audit được checkpoint cả khi bị từ chối; retry không bắt đầu lại bằng bản cảnh cũ. Bản đọc PDF cùng hash có thể dùng lại giữa các bản nháp, với source ID được gắn lại đúng bản hiện tại. Các kiểm tra tương ứng: `check-scene-correction.ts`, `check-source-cache.ts` (chạy với `--experimental-test-module-mocks --import tsx`) và `check-activity.ts` (chạy với `--import tsx`).

Các công đoạn kiểm tra cả checkpoint phụ thuộc trước khi đi tiếp: nguồn hoặc QA hết hiệu lực sẽ chặn trước khi render bản nháp. Văn bản nhập cùng PDF được tách thành dữ kiện người dùng cung cấp và yêu cầu sáng tạo, có cache phân loại riêng. Một kết quả creative mới mở chu kỳ sửa mới và chuyển lịch sử sửa của kịch bản trước vào `repairhistory`; retry cùng kịch bản giữ nguyên vòng sửa đang dùng. `check-native-constraints.ts` gọi Antigravity thật để kiểm tra việc bỏ sót điều kiện đi kèm một con số, không dùng phản hồi model giả lập.

QA nội dung nhận catalog các đoạn nguồn và câu thực tế. Model phân loại đúng một lần cho mỗi câu bằng ID; backend gắn nguyên văn nguồn/candidate vào coverage. Lời hướng dẫn hình ảnh và `plan.facts` không được tính là câu đã nói/hiển thị. Cách này tránh reviewer tự diễn đạt lại một câu sai thành câu đúng để tạo receipt, đồng thời bỏ dữ kiện và chỉ đạo kỹ thuật lặp lại khỏi đầu vào QA. `check-review-protocol.ts` kiểm tra ràng buộc này.

Phản hồi AI có bộ đọc JSON riêng: JSON hợp lệ giữ nguyên; escape literal không hợp lệ được mã hóa lại mà không thay dữ kiện/TSX. JSON bị cắt, khóa không có dấu nháy hoặc số bị hỏng không được suy đoán; lỗi định dạng/schema được yêu cầu trả lại tối đa một lần. `check-agent-json.ts` kiểm tra việc giữ nguyên bytes TSX và từ chối dữ liệu thiếu.

Trích ảnh dùng biểu thức chọn frame cân bằng trong file filter, tránh giới hạn độ sâu biểu thức và độ dài dòng lệnh Windows. `check-frame-selection.ts` kiểm tra FFmpeg thật lấy đủ 150 frame đúng số thứ tự. Bộ lấy mẫu giữ biên cảnh, mốc câu, lời gọi cue thật trong mã và SFX; không tạo hàng trăm ảnh chỉ vì TTS trả timing từng từ. Packet review tóm tắt các mốc từ và ghi rõ giới hạn quan sát. TypeScript nằm trong dependencies chạy thật vì backend cần AST TSX cả khi cài bỏ devDependencies.

QA chữ dùng phân tích cục bộ cho nội dung tĩnh đã được chứng minh. Chuỗi CSS hoặc biến không hiển thị được loại khỏi các claim, biểu thức chưa xác định vẫn gửi đúng mã cảnh cho Gemini ở mức high. QA nguồn và QA hình vẫn giữ cấu hình độc lập của chúng.

QA hình trả bằng chứng đọc cho từng nhãn đã duyệt. Mặc định nhãn cần tối thiểu một giây, nhãn dài được tính khoảng bốn từ cách nhau bằng khoảng trắng mỗi giây. Backend kiểm tra số frame, cảnh và độ dài khoảng đọc từ bằng chứng cung cấp. Thiếu bằng chứng tạo lỗi timing tại đúng cảnh. Gói kiểm có các mốc trước cuối cảnh để phát hiện nhãn xuất hiện muộn. Ảnh focus được ghép PNG giữ nguyên điểm ảnh.

Dự án đã duyệt giữ thông tin khách/kênh, visualIdentity, artDirection, nguồn và timeline để chỉnh sửa và đối chiếu phong cách. Với bản cũ đã bị thu gọn, `output.finalized.design` chỉ là thông tin chống lặp tối thiểu còn lại, không thay thế dự án gốc. Video cũ mất định danh chỉ được gán lại kênh khi có bằng chứng xác nhận.

## QA trên điện thoại và xóa bản nháp

Receipt `phone-delivery-v6` có đánh giá phần mở đầu bằng frame thực tế trong ba giây đầu. Trường `hookReview` đánh giá độ rõ ràng theo hồ sơ/yêu cầu đã chọn: một đề bài hoặc câu hỏi khoa học rõ ràng có thể đạt, không bắt buộc hook bán hàng. Thiếu kết luận hoặc chỉ ra frame chưa quan sát thì không được qua. Đây vẫn là đánh giá nội dung của Gemini; không phải phép đo tỷ lệ giữ chân hay bằng chứng thuật toán chạy đúng.

QA lấy các frame đã giải mã từ MP4 ở kích thước điện thoại 360 px. Nhãn bắt buộc mà OCR nhận diện có chiều cao nét chữ dưới 18 px trong khoảng đọc sẽ bị chặn. Cảnh có toàn bộ mẫu ổn định quá tối (p95 dưới 48/255 và dưới 3% vùng nội dung đạt 72/255) cũng bị chặn. Nền tối vẫn được phép nếu chủ thể và chữ rõ. Reviewer nhận cả ảnh điện thoại lẫn số đo; OCR không nhận được chữ vẫn cần đánh giá trực quan, không được coi là bằng chứng chữ đã đạt. Chỉ lấy mẫu lại các cảnh thay đổi khi sửa cục bộ. Receipt cũ cần QA lại khi tiếp tục sản xuất; MP4 đã lưu không tự bị sửa.

Nút **Xóa bản nháp** có ở danh sách và trình biên tập, gồm bản đang chạy và bản đã duyệt nhưng chưa đăng. Hộp xác nhận lấy revision mới; `DELETE /api/drafts/:id` nhận `{expectedRevision: number | null}`. Backend dừng worker, đợi worker kết thúc, dọn workspace/lịch sử dựng, nguồn, lời đọc, bản xuất và dữ liệu SQL riêng của bản nháp. Tài nguyên còn được bản khác dùng được giữ. Bản đang đăng/đã đăng bị chặn; nếu một bản khác đang sản xuất thì cần đợi hoàn tất để tránh xóa tài nguyên dùng chung.

Lịch sử execution liên quan được dọn theo đúng UUID và quan hệ error execution trong SQLite của container n8n cục bộ đã ghim phiên bản. Cần n8n hoạt động để dọn phần này. Nếu file đang bị khóa hoặc n8n chưa sẵn sàng, backend giữ manifest dọn dở, trả lỗi và cho bấm Xóa lại; chỉ báo thành công sau khi hoàn tất. Xóa không gọi agent và không thay đổi quyền điều phối của n8n.

Kiểm tra: `node --experimental-test-module-mocks --import tsx scripts/check-delete-draft.ts`, `node --import tsx scripts/check-phone-quality.ts`; sau khi khởi động web và API, chạy `node --import tsx scripts/check-delete-ui.ts` để thử luồng xóa fixture qua web thật ở 1440/390 px, hủy bằng Escape và phục hồi sau lỗi. Không dùng các fixture model để khẳng định chất lượng hook ngoài thực tế.

## Quản lý khách và bàn giao Telegram

Chạy migration bằng `npm --prefix src/main/backend run migrate` trước khi dùng các màn quản lý mới. Trong **Đơn Telegram**, tìm theo mã đơn, tên khách, tài khoản hoặc nội dung; kết hợp khách hàng, khoảng ngày theo giờ Việt Nam và các trạng thái sản xuất hiện có. Kết quả được lọc, đếm và phân trang tại database.

**Hồ sơ khách hàng** cho phép tạo/sửa hướng dẫn thương hiệu, giọng đọc, thông tin liên hệ và cách phát âm cho từng tài khoản Telegram đã liên hệ bot. Kho riêng nhận logo, ảnh JPG/PNG/WEBP và PDF, tối đa 12 MB mỗi tệp; có thể lưu lại tư liệu từ đơn cũ. Khi duyệt đơn mới, chọn rõ các tư liệu muốn dùng. Hồ sơ mới áp dụng lúc duyệt đơn; bản nháp đã tạo giữ snapshot trước đó. Sửa hồ sơ đang được nhiều khách dùng sẽ tạo hồ sơ riêng cho khách được chọn.

Chi tiết đơn có **Lịch sử MP4 & phản hồi**: xem/tải từng bản, thời điểm giao, bản khách đã duyệt, yêu cầu sửa và hỗ trợ. MP4 và caption được giữ theo đúng revision. Nút **MP4 + caption (.ZIP)** đóng gói kết quả đã có, không gọi model hoặc render lại. Bản cũ chỉ phục hồi được những thông tin còn lưu; nếu thiếu caption của revision cũ, tải riêng MP4 thay vì ghép caption mới vào.

Kiểm tra các phần này: `node --experimental-test-module-mocks --import tsx scripts/check-telegram.ts` trong backend. Kiểm tra dùng MySQL/FFmpeg thật và dữ liệu riêng, giả lập HTTP Telegram và kết quả model; có kiểm tra hai job giữ lease đồng thời, không phải đo tải tạo nhiều video thật.

## Điều phối sản xuất trên máy cục bộ

Mở **Điều phối sản xuất** (`/production`) để xem video mới và các lượt sửa: trạng thái job hiện có, công đoạn, tiến độ, khách/đơn Telegram, lượt đang render và vị trí chờ render. Bảng tự cập nhật mỗi 3 giây, có tìm kiếm, lọc trạng thái, phân trang và liên kết mở dự án. Dừng/tiếp tục dùng nguyên các API hiện có, kể cả điều kiện giữ checkpoint và chặn lượt sửa cần xem lại.

Mọi lần dựng MP4 qua `exportVersion` dùng chung một hàng FIFO, tối đa **1 video render trong tiến trình API**. Bản kiểm tra, bản cuối và video sửa đều dùng giới hạn này; lấy file đã lưu hoặc sao chép bản đã kiểm tra không render lại. Hàng render giữ ngữ cảnh riêng của từng job. Hủy lượt đang chờ bỏ nó khỏi hàng; hủy lượt đang dựng chỉ nhường chỗ sau khi renderer thực sự kết thúc. Trước khi dựng, backend kiểm tra run/dispatch của đơn vẫn còn hiệu lực.

Không thêm giới hạn AI, đổi thứ tự n8n, hướng dẫn agent, quy tắc QA hay logic sửa video. Chạy một tiến trình API trên máy dựng hiện tại; hàng render này không phải khóa phân tán cho nhiều tiến trình/replica. Vị trí hàng phản ánh các yêu cầu đang sống trong API; dữ liệu công việc và checkpoint vẫn theo cơ chế hiện có.

Kiểm tra: `node --import tsx scripts/check-render-coordinator.ts` (FIFO, hủy, lỗi và ngữ cảnh khách), `node --experimental-test-module-mocks --import tsx scripts/check-production-board.ts` (MySQL riêng), `node --import tsx scripts/check-cut-parity.ts` (hai lượt xuất MP4 thật được gọi đồng thời, giữ nguyên frame và âm thanh).
