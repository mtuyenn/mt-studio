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
npm.cmd --prefix src/main/backend start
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

Kiểm tra hồi quy: `npm.cmd --prefix src/main/backend test`. Bộ kiểm tra dùng phản hồi model và điều phối giả lập, nhưng chạy database, HTTP, Remotion và FFmpeg thật; không gọi Gemini. Cần MySQL, dependencies Python/media và API đang chạy để phục vụ font/tài nguyên. Luồng có gọi model thật chỉ chạy khi chủ động dùng `npm.cmd --prefix src/main/backend run test:live`. Kiểm tra mã bằng build backend và typecheck/lint frontend.

Khi sử dụng tool, chạy backend bằng `npm start`; `npm run dev` có watch chỉ dành cho phát triển khi không có video đang sản xuất. Sửa mã trong lúc watch đang chạy có thể ngắt công đoạn. Không chạy đồng thời nhiều backend trên cùng database.

Mỗi cảnh có checkpoint riêng; mặc định tối đa 3 lời gọi dựng cảnh song song (`AGY_SCENE_CONCURRENCY`, 1–6). Mỗi lời gọi Antigravity có timeout cấu hình; timeout không tự kích hoạt một vòng làm lại toàn bộ video. Thời gian vẫn phụ thuộc phản hồi model và độ phức tạp của cảnh.

## Một địa chỉ truy cập

Người dùng chỉ mở `http://127.0.0.1:3000`. Next.js chuyển tiếp `/api`, `/media` và `/studio` đến backend bằng `STUDIO_API_INTERNAL` phía server. Browser không gọi trực tiếp API 4000 hoặc n8n 5678. Các cổng tiến trình trong phần kiến trúc là kết nối nội bộ trên cùng host; khi triển khai chỉ đưa cổng web qua reverse proxy/domain.

Trang kết nối không dẫn người dùng vào màn tạo owner n8n nữa. Owner account thuộc phần quản trị workflow; workflow hiện được nhập/publish bằng script. Không tắt hoặc bỏ qua xác thực n8n.

Luồng mới gộp viết nội dung và chỉ đạo hình ảnh trong một lượt `creative`, có visualIdentity dùng chung cho các cảnh. Tư liệu chữ ngắn được giữ nguyên trích dẫn để kiểm tra xuất xứ, không cần một lượt model riêng chép lại. Nguồn dài hoặc hình ảnh vẫn được xử lý theo loại nguồn. Reviewer xem dữ kiện và chất lượng hình ảnh trong cùng một lời gọi; không có role đạo diễn mỹ thuật riêng. Lỗi nhìn thấy như chữ không đọc được, chồng lấn hoặc sai yêu cầu có thể chặn; sở thích trang trí và chi tiết chỉ do AI tự đề xuất không buộc sửa. Kiểm tra ảnh lấy mẫu không chứng minh được toàn bộ chuyển động.
# Voiced rough-cut review

Normal video generation keeps the n8n evidence → creative → QA → art → media → visual → render route. The backend checks a minimal Remotion still before evidence/model work, prepares narration for scene art, then encodes a voiced 360px rough cut with the **same Studio composition, scene code, timeline, fps and frame numbers** used for the 1080px final. Only render scale and encoding quality differ. Existing drafts retain their player and legacy timing behavior.

Frame-driven visual ranges are cached under `storage/exports/ranges` using the original full composition and absolute frame ranges. Keys include overlapping visual/text inputs, media bytes, font bytes, canvas metadata and global composition duration. Local outgoing changes can reuse an unaffected continuation without repaint or fresh video-frame rendering; the assembled MP4 is still decoded at the real adjacent boundary for review. Audio is mixed globally through Remotion PCM and encoded once to AAC, preserving ducking and avoiding audio gaps between chunks. Changed global duration/frame bounds invalidate reuse conservatively. Untracked environmental effects, dynamic assets and wall-clock animation disable range reuse. Cached ranges are retained for recovery; no eviction policy is implemented yet.

`src/shared/narration.ts` owns phrase resolution for scene text/motion and SFX. New scene components receive `resolveCue(phrase)` and `cueFrame(phrase, fallbackFrame)`, plus separate speech and scene durations. Vietnamese integer and slash/dot date expansion supports common readings; unsupported readings remain unresolved rather than claiming measured timing. Native provider boundaries, audio-aligned cues, verified coarse anchors and estimates carry distinct provenance and granularity. Uniform token spacing over a measured WAV is explicitly an estimate. A phrase inside a sentence anchor is also estimated, unless the entire verified anchor matches.

New local VieNeu narration synthesizes utterances separately at sentence/newline boundaries, joins their unchanged 48 kHz PCM with 150 ms gaps, and verifies every container's sample range/hash against the final WAV before emitting `verified-anchor` / `utterance` cues. The cue carries the final WAV hash and exact source sample range. The complete utterance must match; a date or word inside it remains estimated. These anchors include leading silence and do not claim acoustic word onset. Native provider positions are preserved. Existing cached WAVs remain reusable with their original estimates; existing drafts are not rewritten. Missing, mismatched or malformed construction evidence falls back to labeled estimates.

The installed offline Whisper cross-attention/DTW route was measured on real Vietnamese synthesis and the retained pilot WAV. Its candidate timings did not establish independently verified word boundaries. The supported local increment therefore uses exact synthesized utterance containers, without adding dependencies, an ASR service or a new worker. Scoped measurements and limits are in `storage/l4-voiced-pilot/timing` and the existing handback.

The visual stage probes the encoded MP4, decodes stills by zero-based frame number at scene starts/ends, interior points and cue windows, and supplies those stills, original source images/passages, intended transcript, cue provenance and media measurements to one independent reviewer. A required craftReview section and source findings are returned together. Each scene also has three ordered motion-strip windows of five decoded frames, plus individually attached phone-scale focal frames. The persisted packet lists actual sampled frames and uncertainties; sampled-frame review does not claim native full-video or audio inspection. Subjective findings stay advisory. A scene artist receives selected original images, its own failed frame and available actual neighbor frames through the wrapper that verifies successful image-read events.

The Director owns copy, story, ordering and scene count. Source and rough-cut creative repairs each have a persisted maximum of two rounds, each retaining findings, changes and recheck. Repaired narration rebuilds the affected cue map, SFX and downstream starts; unchanged voice is reused from its cache and unchanged scene code is retained. Changed outgoing states are rechecked with incoming boundary frames; neighboring art is repainted only when direction/evidence requires it. An `assembled` round resumes at candidate recheck, preserving its original change receipt. Transport/render failures resume valid checkpoints without allocating a new creative round.

Video chat-edit repairs apply a revision-scoped patch to the actual edited timeline. They cannot rebuild it from the old generation plan. Pending/directed proposals, factual checks, artist packets and cached reviews are bound to current plan/evidence inputs. Artist keys cover the full brief, other scenes, narration, instructions, selected original-image bytes and actual neighbor-frame bytes. Review receipts bind packet/image/frame files and encoded media hashes; mismatched results cannot be reused.

Legacy reserved rounds without these bindings enter explicit recovery. Earlier n8n authoring/media stages retain the cut and defer to review. Recovery archives the original round/cut, refreshes encoded-frame/source evidence and independently checks whether an existing proposal is still appropriate. Compatible proposals keep their reserved round number and receive fresh factual checking; incompatible proposals remain preserved but rejected. Retained-cut reviews are labeled as such and cannot authorize final export: final readiness requires a passing newly rendered candidate receipt. Existing proposal, change and recheck history is not silently replaced or retroactively signed.

Scene modules are compiled against the shared Reveal numeric contract and executed at scene boundaries, cue windows and interior frames before rough MP4 rendering. Sampled execution detects runtime failures without claiming every possible frame is covered. An attributed runtime failure is returned to Gemini for a minimal code patch. The backend persists the proposal before factual rechecking, resumes it after interruptions, and bounds scene repair proposals to two. Recovery binds source bytes, timeline, plan, user request, channel/voice settings and run ownership. Changed inputs require revalidation. Native Antigravity print timeouts receive one bounded transport retry; partial output is never accepted. Content-audit cache keys include their actual instructions and model, while scene-art checkpoints retain unchanged artwork when only content checking changes.

The current cut is playable through `/api/drafts/:id/rough-cut` and shown on unfinished drafts. Visual exhaustion retains that cut and findings with `review-needed`; the editor shows the retained timeline, collapses detailed findings and asks for a new edit instead of offering an exhausted retry loop. Legacy exhaustion is displayed through the same recovery flow. Final export requires a passing independent receipt matching current inputs **and the encoded rough-cut file hash**, including on retry. Export saves an unapproved revision atomically with job completion; revision approval remains separate. Downloading an already saved export validates its original receipt and file bytes without rerendering it against changed renderer code.

Repair artists run with the same bounded scene concurrency as initial art. In-flight tasks drain on failure, completed scene checkpoints survive, and timeline assembly waits for all required results. Passing source QA is reused for art-only changes when its exact consumed inputs still match. Visual style invalidation follows the selected identity fields; merely rewording its explanatory prose does not repaint every scene. Parallel progress retains the other active tasks instead of displaying completion while work continues.

Internal HTTP disconnects abort the associated model call and release step ownership. Dispatch failures or orphaned heartbeats receive one automatic checkpoint recovery; repeated interruption stops with a recoverable error. Startup does not blanket-requeue every running job. Stale recovery cannot replace a live lock owner, a fresh admission heartbeat or a newer run. These paths are exercised through isolated database tables and real local HTTP connections in `check-workflow-api.ts`.

Focused checks (from `src/main/backend`):

Source review also checks explicit inclusive dates from source passages and accounts for each numbered condition in recognized Vietnamese “đáp ứng đủ N điều kiện” lists. The reviewer must quote actual candidate wording and continuous source passages; rewritten or missing evidence leaves review unfinished. These narrow checks supplement original-source judgement; they do not certify legal completeness. Review and render receipts include code and consumed media identities, and late repair/export results are rejected after a run changes.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node --import tsx scripts/check-voiced-cut.ts
node --experimental-test-module-mocks --import tsx scripts/check-local-narration.ts
node --import tsx scripts/check-narration-evidence.ts
node --import tsx scripts/check-narration-frame.ts
node --experimental-test-module-mocks --import tsx scripts/check-rework.ts
node --experimental-test-module-mocks --import tsx scripts/check-repair-scope.ts
node --experimental-test-module-mocks --import tsx scripts/check-repair-dependencies.ts
node --experimental-test-module-mocks --import tsx scripts/check-legacy-recovery.ts
node --import tsx scripts/check-cut-parity.ts
node --import tsx scripts/check-held-pilot.ts
```

The rework checks use actual rendering, decoded MP4 frames and persistence; external model decisions are explicitly fixtures. The range check wraps the real renderer to record which video frame ranges it receives. The legacy check clones the saved pilot with an explicit source-ID mapping and never writes to the live pilot. Earlier v4 `check-rough-cut.ts` results and the real artist/reviewer run are retained as historical evidence; its unbound fixture receipts are not v5 cache credentials. `run-l4-pilot.mjs` submits exactly one labeled retained tax-image pilot through the supported multipart app entry; its submission guard prevents accidental duplicate pilots. `--recheck` compares the historical drafts against their captured pre-pilot state. Pilot commands, receipts, playback evidence and limitations are retained under `storage/l4-voiced-pilot`.

The L4 pilot is held for source correction. Leave its history intact. After an operator restarts the backend once the old draft lock drains, `node scripts/resume-l4-pilot.mjs` verifies that `/api/health` exposes `sourceGateVersion=source-constraints-v1` and `roughCutReviewVersion=voiced-cut-v5`; it refuses the stale process. Only then run `node scripts/resume-l4-pilot.mjs --retry` to use the existing retry endpoint for that same draft. No approval or publication is implied. `measure-l4-audio.py` reuses the retained L2 offline ASR for measurement only, and `measure-l4-cues.ts` compares those approximate acoustic times to the cue map; neither changes draft media or claims human listening.


## Pipeline nguồn và hình ảnh

Cài Python cùng dependencies trước khi chạy backend: `python -m pip install -r src/main/backend/requirements.txt`. PDF được giao nguyên bản cho Antigravity `read_file`, kể cả PDF scan. PDFium chỉ rasterize trang thành PNG để dùng làm tài sản hình ảnh; không trích chữ thay agent. Mỗi trang phải có bản đọc; lỗi nguồn bắt buộc dừng trước creative. Bản đọc được cache theo bytes PDF và hướng dẫn nguồn.

Creative lưu visualIdentity (chuyên môn, ý tưởng, chất liệu, ánh sáng, bố cục, bối cảnh và motif), đối chiếu tối đa tám video gần đây cùng kênh. Video tham chiếu tùy chọn ở `storage/references/videos`; phân tích khung hình được cache theo hash ở `storage/references/analysis`, không coi mẫu là nguồn dữ kiện hay bằng chứng toàn bộ chuyển động. Lựa chọn của người dùng ưu tiên hơn yêu cầu tạo khác biệt.

Nền là `Clip.backdrop`, tách khỏi TSX tiền cảnh; có thể dùng ảnh trang PDF gốc hoặc SVG trang trí riêng. Agent dùng `@studio/video` cho Reveal/Panel/Title. Kiểm tra chữ, số và khẳng định phát sinh trong mã cảnh chạy trước full-video render. Review cuối vẫn kiểm tra ảnh thực tế vì phân tích mã không chứng minh được mọi chữ tính động.

Tiến độ và thời gian từng phần nằm trong events và state.activity, gồm render, trích ảnh và chờ AI. Retry giữ các checkpoint còn hợp lệ; receipt lỗi thời được làm mới và đề xuất sửa được xét lại trước khi áp dụng. `POST /api/drafts/:id/regenerate` dựng lại từ nguồn và yêu cầu hiện có, lưu trạng thái cũ dưới `storage/roughcuts/<id>/history` trước khi xếp hàng. Không tự duyệt hoặc đăng.

Các phương pháp thiết kế được tham khảo từ [video-talkcraft](https://github.com/Vincentwei1021/video-talkcraft) (phân biệt diện mạo/chuyển động), [bang-motion](https://github.com/bangtutorial/bang-motion) (chọn giữa các concept, chất liệu và bối cảnh trước khi dựng), [make-awesome-video](https://github.com/NewTurn2017/make-awesome-video) (tham chiếu thành đặc tả và reviewer độc lập). Không chép code hoặc toolkit phi thương mại của video-talkcraft. Những bước duyệt thủ công của các repo được điều chỉnh thành các bước kiểm tra tự động cho luồng tạo video của backend này.

Kiểm tra bổ sung: `node --import tsx scripts/check-video-workflow.ts` trong backend; kiểm tra này dựng MP4 thật, đổi nền và kiểm tra cảnh không đổi được dùng lại.

Lỗi nhãn chữ trong TSX được sửa bằng ID nút literal: AI chỉ được xóa hoặc dùng lại chữ nguyên văn trong nội dung đã duyệt; backend giữ nguyên các phần còn lại rồi biên dịch và kiểm tra độc lập trước render. Trường hợp biểu thức phức tạp mới dùng search/replace khớp duy nhất, với TSX được đọc từ file riêng. Mã và kết quả audit được checkpoint cả khi bị từ chối; retry không bắt đầu lại bằng bản cảnh cũ. Bản đọc PDF cùng hash có thể dùng lại giữa các bản nháp, với source ID được gắn lại đúng bản hiện tại. Các kiểm tra tương ứng: `check-scene-correction.ts`, `check-source-cache.ts` (chạy với `--experimental-test-module-mocks --import tsx`) và `check-activity.ts` (chạy với `--import tsx`).

Các công đoạn kiểm tra cả checkpoint phụ thuộc trước khi đi tiếp: nguồn hoặc QA hết hiệu lực sẽ chặn trước khi render bản nháp. Văn bản nhập cùng PDF được tách thành dữ kiện người dùng cung cấp và yêu cầu sáng tạo, có cache phân loại riêng. Một kết quả creative mới mở chu kỳ sửa mới và chuyển lịch sử sửa của kịch bản trước vào `repairhistory`; retry cùng kịch bản giữ nguyên vòng sửa đang dùng. `check-native-constraints.ts` gọi Antigravity thật để kiểm tra việc bỏ sót điều kiện đi kèm một con số, không dùng phản hồi model giả lập.

QA nội dung nhận catalog các đoạn nguồn và câu thực tế. Model phân loại đúng một lần cho mỗi câu bằng ID; backend gắn nguyên văn nguồn/candidate vào coverage. Lời hướng dẫn hình ảnh và `plan.facts` không được tính là câu đã nói/hiển thị. Cách này tránh reviewer tự diễn đạt lại một câu sai thành câu đúng để tạo receipt, đồng thời bỏ dữ kiện và chỉ đạo kỹ thuật lặp lại khỏi đầu vào QA. `check-review-protocol.ts` kiểm tra ràng buộc này.

Phản hồi AI có bộ đọc JSON riêng: JSON hợp lệ giữ nguyên; escape literal không hợp lệ được mã hóa lại mà không thay dữ kiện/TSX. JSON bị cắt, khóa không có dấu nháy hoặc số bị hỏng không được suy đoán; lỗi định dạng/schema được yêu cầu trả lại tối đa một lần. `check-agent-json.ts` kiểm tra việc giữ nguyên bytes TSX và từ chối dữ liệu thiếu.

Trích ảnh dùng biểu thức chọn frame cân bằng trong file filter, tránh giới hạn độ sâu biểu thức và độ dài dòng lệnh Windows. `check-frame-selection.ts` kiểm tra FFmpeg thật lấy đủ 150 frame đúng số thứ tự. Bộ lấy mẫu giữ biên cảnh, mốc câu, lời gọi cue thật trong mã và SFX; không tạo hàng trăm ảnh chỉ vì TTS trả timing từng từ. Packet review tóm tắt các mốc từ và ghi rõ giới hạn quan sát. TypeScript nằm trong dependencies chạy thật vì backend cần AST TSX cả khi cài bỏ devDependencies.
