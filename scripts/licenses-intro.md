# Thành phần bên thứ ba của Mộc Studio

Danh mục áp dụng cho mã hiện tại và bản cài Windows x64. Chạy `node scripts/licenses.mjs` sau `npm ci` để đối chiếu lockfile, phần cài thực tế và thông báo trong các bundle. Mang theo [thông báo tác quyền](THIRD_PARTY_NOTICES.txt) khi giao phần mềm. Giữ LICENSE/NOTICE đi kèm nếu phân phối riêng bất kỳ thành phần nào.

| Thành phần | Quyền sử dụng và phạm vi |
|---|---|
| [Remotion 4.0.547](https://www.remotion.dev/docs/license) | Renderer, bundler và Player dùng giấy phép Remotion riêng như LICENSE.md trong các gói. Được chủ dự án chọn thay bộ dựng cũ; không gán nhãn MIT cho các gói có giấy phép Remotion. Kiểm tra chính sách giấy phép hiện tại vẫn báo riêng các gói này để được rà soát rõ ràng. |
| [Mixkit](https://mixkit.co/license/) | Nhạc và SFX được tải cục bộ để phối vào video hoàn chỉnh, không đóng các MP3 gốc thành thư viện stock trong gói backend. Nguồn và giấy phép từng tệp ở storage/music/catalog.json. |
| [HyperFrames](https://github.com/heygen-com/hyperframes/tree/230e5cd5a64ef9ec250105edf1c3df27ac98b0c8) | Apache-2.0. Nguồn lịch sử còn trong repo; không dùng cho preview hoặc render hiện tại. |
| [React Timeline Editor](https://github.com/xzdarcy/react-timeline-editor) | Widget MIT, timeline-engine ISC theo manifest từng gói. Lưu LICENSE upstream cho widget. |
| [Playwright](https://github.com/microsoft/playwright) | Apache-2.0. Gọi trình duyệt đã cài để chụp PNG/frame. Các thành phần nhúng và văn bản giấy phép được liệt kê bên dưới. |
| [pypdf](https://github.com/py-pdf/pypdf) | BSD-3-Clause, 6.17.0. Cài gói cơ bản, đọc PDF có lớp chữ. |
| [edge-tts 7.3.1](https://github.com/rany2/edge-tts/blob/master/LICENSE) | GNU LGPL v3. Client Python tùy chọn do quản trị viên cài trên máy chủ để gọi giọng Edge trực tuyến. Gói ZIP backend chỉ chứa adapter. Dịch vụ tổng hợp giọng của Microsoft có điều khoản riêng. |
| [FFmpeg](https://ffmpeg.org/legal.html) | FFmpeg LGPL cài ngoài dùng cho phân tích nguồn và chuyển đổi giọng đọc. Remotion renderer dùng binary của các gói @remotion; xem LICENSE/NOTICE của gói tương ứng. Không gán điều khoản của binary ngoài cho binary đi kèm Remotion. |
| [MySQL Community Server](https://www.mysql.com/about/legal/licensing/oem/) | GPL, dịch vụ Docker riêng do khách hàng tải. mysql2 dùng trong ứng dụng có giấy phép MIT. Việc bán kèm hoặc phân phối lại image cần đánh giá theo điều khoản Oracle. |
| [Antigravity CLI](https://antigravity.google/) | Dịch vụ và binary bên ngoài, đăng nhập bằng tài khoản được cấp quyền. Nhà cung cấp quyết định điều khoản dịch vụ, hạn mức và quyền truy cập model. |
| Chrome, Windows Speech/OCR, Media Foundation, Docker Desktop, Node.js và Python | Prerequisite do người vận hành cài. Chrome, Windows và Docker Desktop có điều khoản nhà cung cấp. Node.js MIT kèm notices tích hợp, Python PSF. |
| Ảnh minh họa và âm thanh | Ảnh mẫu cũ do script/AI tạo. Nhạc Piano/Cello/Upbeat và SFX hiện tải từ Mixkit, nguồn và giấy phép nằm trong storage/music/catalog.json. Tư liệu của người dùng giữ quyền của chủ sở hữu. |

Frontend giữ Next.js theo quyết định của chủ dự án. Bản Windows bỏ phụ thuộc tùy chọn bằng cấu hình npm, cài tường minh SWC, Oxide, Lightning CSS và resolver Windows. Sharp và libvips còn được khai báo tùy chọn trong lockfile upstream. Các binary này vắng mặt trong bản cài kiểm thử. `images.unoptimized` được bật.

Danh mục ghi nhận giấy phép phần mềm. Quyền dùng tài khoản AI thương mại, nội dung đầu vào, codec và điều khoản khi bán lại dịch vụ cần đối chiếu riêng. Các binary cài ngoài và toàn bộ mã nguồn các hệ điều hành nằm ngoài phạm vi kiểm kê npm.

### Font và ảnh mẫu của Frame Studio

| Tài sản | Giấy phép / xuất xứ |
|---|---|
| [Be Vietnam Pro](https://github.com/google/fonts/tree/main/ofl/bevietnampro) | SIL Open Font License 1.1 |
| [Plus Jakarta Sans](https://github.com/google/fonts/tree/main/ofl/plusjakartasans) | SIL Open Font License 1.1 |
| [Playfair Display](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | SIL Open Font License 1.1 |
| [Montserrat](https://github.com/google/fonts/tree/main/ofl/montserrat) | SIL Open Font License 1.1 |

Các font gốc cùng thông báo OFL nằm trong `src/main/frontend/public/studio-fonts`. Bốn ảnh minh họa resort, kiến trúc, đồ uống và phòng khám được tạo riêng bằng ImageGen cho thư viện mẫu. Chúng không phải ảnh trên hai kênh tham khảo.

Ba thẻ biểu đồ kinh tế được vẽ trong dự án từ [thông cáo tình hình giá năm 2024 của Tổng cục Thống kê](https://www.nso.gov.vn/du-lieu-va-so-lieu-thong-ke/2025/01/thong-cao-bao-chi-ve-tinh-hinh-gia-thang-muoi-hai-quy-iv-va-nam-2024/).


## Giọng Việt chạy trên máy

VieNeu v3 Turbo cùng bộ preset và MOSS Audio Tokenizer Nano ONNX công bố Apache-2.0. Trọng số tải theo revision trong scripts/prepare-local-voices.py. Môi trường .venv-voice chỉ cài các thành phần dùng cho preset CPU. Âm thanh ghi bằng wave của Python. Danh mục của bản cài Windows nằm dưới đây, toàn văn thông báo giữ trong docs/licenses/local-voices.txt.

| Gói | Phiên bản | Giấy phép công bố |
|---|---|---|
| anyio | 4.16.0 | MIT |
| click | 8.5.1 | BSD-3-Clause |
| colorama | 0.4.6 | BSD-3-Clause |
| filelock | 4.3.1 | MIT |
| flatbuffers | 25.12.19 | Apache 2.0 |
| fsspec | 2026.9.0 | BSD-3-Clause |
| h11 | 0.16.0 | MIT |
| hf-xet | 1.8.0 | Apache-2.0 |
| httpcore2 | 2.16.2 | BSD-3-Clause |
| httpx2 | 2.16.2 | BSD-3-Clause |
| huggingface_hub | 2.4.0 | Apache-2.0 |
| idna | 3.20 | BSD-3-Clause |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 |
| onnxruntime | 1.32.0 | MIT License |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause |
| protobuf | 7.36.2 | 3-Clause BSD License |
| PyYAML | 6.0.4 | MIT |
| sea-g2p | 0.10.0 | Apache-2.0 |
| tokenizers | 0.23.3 | Apache-2.0 |
| tqdm | 4.70.1 | MPL-2.0 AND MIT |
| truststore | 0.10.5 | MIT |
| typing_extensions | 4.16.0 | PSF-2.0 |
| vieneu | 3.8.5 | Apache-2.0 |
