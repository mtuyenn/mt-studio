# Thành phần bên thứ ba của Mộc Studio

Danh mục áp dụng cho mã hiện tại và bản cài Windows x64. Chạy `node scripts/licenses.mjs` sau `npm ci` để đối chiếu lockfile, phần cài thực tế và thông báo trong các bundle. Mang theo [thông báo tác quyền](THIRD_PARTY_NOTICES.txt) khi giao phần mềm. Giữ LICENSE/NOTICE đi kèm nếu phân phối riêng bất kỳ thành phần nào.

| Thành phần | Quyền sử dụng và phạm vi |
|---|---|
| [Remotion 4.0.547](https://www.remotion.dev/docs/license) | Renderer, bundler và Player dùng giấy phép Remotion riêng như LICENSE.md trong các gói. Được chủ dự án chọn thay bộ dựng cũ; không gán nhãn MIT cho các gói có giấy phép Remotion. Danh mục ghi riêng giấy phép và văn bản đi kèm các gói này. |
| [Mixkit](https://mixkit.co/license/) | Nhạc và SFX được tải cục bộ để phối vào video hoàn chỉnh, không đóng các MP3 gốc thành thư viện stock trong gói backend. Nguồn và giấy phép từng tệp ở storage/music/catalog.json. |
| [React Timeline Editor](https://github.com/xzdarcy/react-timeline-editor) | Widget MIT, timeline-engine ISC theo manifest từng gói. Lưu LICENSE upstream cho widget. |
| [Playwright](https://github.com/microsoft/playwright) | Apache-2.0. Gọi trình duyệt đã cài để chụp PNG/frame. Các thành phần nhúng và văn bản giấy phép được liệt kê bên dưới. |
| [pypdf](https://github.com/py-pdf/pypdf) | BSD-3-Clause, 6.17.0. Cài gói cơ bản, đọc PDF có lớp chữ. |
| [edge-tts 7.3.1](https://github.com/rany2/edge-tts/blob/master/LICENSE) | GNU LGPL v3. Client Python tùy chọn do quản trị viên cài trên máy chủ để gọi giọng Edge trực tuyến. Mã backend gọi qua adapter. Dịch vụ tổng hợp giọng của Microsoft có điều khoản riêng. |
| [FFmpeg](https://ffmpeg.org/legal.html) | FFmpeg LGPL cài ngoài dùng cho phân tích nguồn và chuyển đổi giọng đọc. Remotion renderer dùng binary của các gói @remotion; xem LICENSE/NOTICE của gói tương ứng. Không gán điều khoản của binary ngoài cho binary đi kèm Remotion. |
| [MySQL Community Server](https://www.mysql.com/about/legal/licensing/oem/) | GPL, dịch vụ Docker riêng do khách hàng tải. mysql2 dùng trong ứng dụng có giấy phép MIT. Việc bán kèm hoặc phân phối lại image cần đánh giá theo điều khoản Oracle. |
| [Antigravity CLI](https://antigravity.google/) | Dịch vụ và binary bên ngoài, đăng nhập bằng tài khoản được cấp quyền. Nhà cung cấp quyết định điều khoản dịch vụ, hạn mức và quyền truy cập model. |
| Chrome, Windows Speech/OCR, Media Foundation, Docker Desktop, Node.js và Python | Prerequisite do người vận hành cài. Chrome, Windows và Docker Desktop có điều khoản nhà cung cấp. Node.js MIT kèm notices tích hợp, Python PSF. |
| Tư liệu và âm thanh | Nhạc Piano/Cello/Upbeat và SFX tải từ Mixkit, nguồn và giấy phép nằm trong storage/music/catalog.json. Tư liệu của người dùng giữ quyền của chủ sở hữu. |

Frontend giữ Next.js theo quyết định của chủ dự án. Bản Windows bỏ phụ thuộc tùy chọn bằng cấu hình npm, cài tường minh SWC, Oxide, Lightning CSS và resolver Windows. Sharp và libvips còn được khai báo tùy chọn trong lockfile upstream. Các binary này vắng mặt trong bản cài kiểm thử. `images.unoptimized` được bật.

Danh mục ghi nhận giấy phép phần mềm. Quyền dùng tài khoản AI thương mại, nội dung đầu vào, codec và điều khoản khi bán lại dịch vụ cần đối chiếu riêng. Các binary cài ngoài và toàn bộ mã nguồn các hệ điều hành nằm ngoài phạm vi kiểm kê npm.

### Font của Studio

| Tài sản | Giấy phép / xuất xứ |
|---|---|
| [Be Vietnam Pro](https://github.com/google/fonts/tree/main/ofl/bevietnampro) | SIL Open Font License 1.1 |
| [Plus Jakarta Sans](https://github.com/google/fonts/tree/main/ofl/plusjakartasans) | SIL Open Font License 1.1 |
| [Playfair Display](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | SIL Open Font License 1.1 |
| [Montserrat](https://github.com/google/fonts/tree/main/ofl/montserrat) | SIL Open Font License 1.1 |

Các font gốc cùng thông báo OFL nằm trong `src/main/frontend/public/studio-fonts`.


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


## Giấy phép khác có mặt trong bản cài

- @isaacs/nonrecursive-glob-match — BlueOak-1.0.0
- @remotion/bundler — SEE LICENSE IN LICENSE.md
- @remotion/compositor-win32-x64-msvc — SEE LICENSE IN LICENSE.md
- @remotion/effects — SEE LICENSE IN LICENSE.md
- @remotion/media — SEE LICENSE IN LICENSE.md
- @remotion/player — SEE LICENSE IN LICENSE.md
- @remotion/renderer — SEE LICENSE IN LICENSE.md
- @remotion/sdk — SEE LICENSE IN LICENSE.md
- @remotion/studio-protocol — SEE LICENSE IN LICENSE.md
- @remotion/transitions — SEE LICENSE IN LICENSE.md
- @remotion/web-renderer — SEE LICENSE IN LICENSE.md
- argparse — Python-2.0
- caniuse-lite — CC-BY-4.0
- fs-monkey — Unlicense
- graceful-fs — BlueOak-1.0.0
- language-subtag-registry — CC0-1.0
- memfs — Unlicense
- minimatch — BlueOak-1.0.0
- remotion — SEE LICENSE IN LICENSE.md
- tweetnacl — Unlicense

## Gói npm trong hai lockfile

Có 782 cặp tên và phiên bản. “lock only” là gói dành cho hệ điều hành khác hoặc phụ thuộc tùy chọn đã loại khỏi bản cài.

| Thư viện | Phiên bản | Giấy phép | Phạm vi |
|---|---|---|---|
| [@alloc/quick-lru](https://www.npmjs.com/package/@alloc/quick-lru/v/5.3.0) | 5.3.0 | MIT | Frontend (dev) |
| [@babel/code-frame](https://www.npmjs.com/package/@babel/code-frame/v/7.29.7) | 7.29.7 | MIT | Frontend (dev) |
| [@babel/compat-data](https://www.npmjs.com/package/@babel/compat-data/v/7.29.7) | 7.29.7 | MIT | Frontend (dev) |
| [@babel/core](https://www.npmjs.com/package/@babel/core/v/7.29.13) | 7.29.13 | MIT | Frontend (dev) |
| [@babel/generator](https://www.npmjs.com/package/@babel/generator/v/7.29.15) | 7.29.15 | MIT | Frontend (dev) |
| [@babel/helper-compilation-targets](https://www.npmjs.com/package/@babel/helper-compilation-targets/v/7.29.13) | 7.29.13 | MIT | Frontend (dev) |
| [@babel/helper-globals](https://www.npmjs.com/package/@babel/helper-globals/v/7.29.7) | 7.29.7 | MIT | Frontend (dev) |
| [@babel/helper-module-imports](https://www.npmjs.com/package/@babel/helper-module-imports/v/7.29.7) | 7.29.7 | MIT | Frontend (dev) |
| [@babel/helper-module-transforms](https://www.npmjs.com/package/@babel/helper-module-transforms/v/7.29.14) | 7.29.14 | MIT | Frontend (dev) |
| [@babel/helper-string-parser](https://www.npmjs.com/package/@babel/helper-string-parser/v/7.29.15) | 7.29.15 | MIT | Backend, Frontend (dev) |
| [@babel/helper-validator-identifier](https://www.npmjs.com/package/@babel/helper-validator-identifier/v/7.29.7) | 7.29.7 | MIT | Backend, Frontend (dev) |
| [@babel/helper-validator-option](https://www.npmjs.com/package/@babel/helper-validator-option/v/7.29.7) | 7.29.7 | MIT | Frontend (dev) |
| [@babel/helpers](https://www.npmjs.com/package/@babel/helpers/v/7.29.15) | 7.29.15 | MIT | Frontend (dev) |
| [@babel/parser](https://www.npmjs.com/package/@babel/parser/v/7.24.1) | 7.24.1 | MIT | Backend |
| [@babel/parser](https://www.npmjs.com/package/@babel/parser/v/7.29.15) | 7.29.15 | MIT | Frontend (dev) |
| [@babel/runtime](https://www.npmjs.com/package/@babel/runtime/v/7.29.15) | 7.29.15 | MIT | Frontend |
| [@babel/template](https://www.npmjs.com/package/@babel/template/v/7.29.7) | 7.29.7 | MIT | Frontend (dev) |
| [@babel/traverse](https://www.npmjs.com/package/@babel/traverse/v/7.29.15) | 7.29.15 | MIT | Frontend (dev) |
| [@babel/types](https://www.npmjs.com/package/@babel/types/v/7.24.0) | 7.24.0 | MIT | Backend |
| [@babel/types](https://www.npmjs.com/package/@babel/types/v/7.29.15) | 7.29.15 | MIT | Frontend (dev) |
| [@dimforge/rapier3d-compat](https://www.npmjs.com/package/@dimforge/rapier3d-compat/v/0.12.0) | 0.12.0 | Apache-2.0 | Backend (dev) |
| [@emnapi/core](https://www.npmjs.com/package/@emnapi/core/v/1.11.3) | 1.11.3 | MIT | Backend (lock only) |
| [@emnapi/runtime](https://www.npmjs.com/package/@emnapi/runtime/v/1.11.3) | 1.11.3 | MIT | Backend (lock only), Frontend (lock only) |
| [@emnapi/wasi-threads](https://www.npmjs.com/package/@emnapi/wasi-threads/v/1.2.3) | 1.2.3 | MIT | Backend (lock only) |
| [@esbuild/aix-ppc64](https://www.npmjs.com/package/@esbuild/aix-ppc64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/aix-ppc64](https://www.npmjs.com/package/@esbuild/aix-ppc64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/android-arm](https://www.npmjs.com/package/@esbuild/android-arm/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/android-arm](https://www.npmjs.com/package/@esbuild/android-arm/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/android-arm64](https://www.npmjs.com/package/@esbuild/android-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/android-arm64](https://www.npmjs.com/package/@esbuild/android-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/android-x64](https://www.npmjs.com/package/@esbuild/android-x64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/android-x64](https://www.npmjs.com/package/@esbuild/android-x64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/darwin-arm64](https://www.npmjs.com/package/@esbuild/darwin-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/darwin-arm64](https://www.npmjs.com/package/@esbuild/darwin-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/darwin-x64](https://www.npmjs.com/package/@esbuild/darwin-x64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/darwin-x64](https://www.npmjs.com/package/@esbuild/darwin-x64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/freebsd-arm64](https://www.npmjs.com/package/@esbuild/freebsd-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/freebsd-arm64](https://www.npmjs.com/package/@esbuild/freebsd-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/freebsd-x64](https://www.npmjs.com/package/@esbuild/freebsd-x64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/freebsd-x64](https://www.npmjs.com/package/@esbuild/freebsd-x64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-arm](https://www.npmjs.com/package/@esbuild/linux-arm/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-arm](https://www.npmjs.com/package/@esbuild/linux-arm/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-arm64](https://www.npmjs.com/package/@esbuild/linux-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-arm64](https://www.npmjs.com/package/@esbuild/linux-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-ia32](https://www.npmjs.com/package/@esbuild/linux-ia32/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-ia32](https://www.npmjs.com/package/@esbuild/linux-ia32/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-loong64](https://www.npmjs.com/package/@esbuild/linux-loong64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-loong64](https://www.npmjs.com/package/@esbuild/linux-loong64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-mips64el](https://www.npmjs.com/package/@esbuild/linux-mips64el/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-mips64el](https://www.npmjs.com/package/@esbuild/linux-mips64el/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-ppc64](https://www.npmjs.com/package/@esbuild/linux-ppc64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-ppc64](https://www.npmjs.com/package/@esbuild/linux-ppc64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-riscv64](https://www.npmjs.com/package/@esbuild/linux-riscv64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-riscv64](https://www.npmjs.com/package/@esbuild/linux-riscv64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-s390x](https://www.npmjs.com/package/@esbuild/linux-s390x/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-s390x](https://www.npmjs.com/package/@esbuild/linux-s390x/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/linux-x64](https://www.npmjs.com/package/@esbuild/linux-x64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/linux-x64](https://www.npmjs.com/package/@esbuild/linux-x64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/netbsd-arm64](https://www.npmjs.com/package/@esbuild/netbsd-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/netbsd-arm64](https://www.npmjs.com/package/@esbuild/netbsd-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/netbsd-x64](https://www.npmjs.com/package/@esbuild/netbsd-x64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/netbsd-x64](https://www.npmjs.com/package/@esbuild/netbsd-x64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/openbsd-arm64](https://www.npmjs.com/package/@esbuild/openbsd-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/openbsd-arm64](https://www.npmjs.com/package/@esbuild/openbsd-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/openbsd-x64](https://www.npmjs.com/package/@esbuild/openbsd-x64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/openbsd-x64](https://www.npmjs.com/package/@esbuild/openbsd-x64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/openharmony-arm64](https://www.npmjs.com/package/@esbuild/openharmony-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/openharmony-arm64](https://www.npmjs.com/package/@esbuild/openharmony-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/sunos-x64](https://www.npmjs.com/package/@esbuild/sunos-x64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/sunos-x64](https://www.npmjs.com/package/@esbuild/sunos-x64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/win32-arm64](https://www.npmjs.com/package/@esbuild/win32-arm64/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/win32-arm64](https://www.npmjs.com/package/@esbuild/win32-arm64/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/win32-ia32](https://www.npmjs.com/package/@esbuild/win32-ia32/v/0.28.1) | 0.28.1 | MIT | Backend (lock only) |
| [@esbuild/win32-ia32](https://www.npmjs.com/package/@esbuild/win32-ia32/v/0.28.2) | 0.28.2 | MIT | Backend (lock only) |
| [@esbuild/win32-x64](https://www.npmjs.com/package/@esbuild/win32-x64/v/0.28.1) | 0.28.1 | MIT | Backend |
| [@esbuild/win32-x64](https://www.npmjs.com/package/@esbuild/win32-x64/v/0.28.2) | 0.28.2 | MIT | Backend |
| [@eslint-community/eslint-utils](https://www.npmjs.com/package/@eslint-community/eslint-utils/v/4.10.1) | 4.10.1 | MIT | Frontend (dev) |
| [@eslint-community/eslint-utils](https://www.npmjs.com/package/@eslint-community/eslint-utils/v/4.9.1) | 4.9.1 | MIT | Frontend (dev) |
| [@eslint-community/regexpp](https://www.npmjs.com/package/@eslint-community/regexpp/v/4.12.3) | 4.12.3 | MIT | Frontend (dev) |
| [@eslint/config-array](https://www.npmjs.com/package/@eslint/config-array/v/0.21.2) | 0.21.2 | Apache-2.0 | Frontend (dev) |
| [@eslint/config-helpers](https://www.npmjs.com/package/@eslint/config-helpers/v/0.4.2) | 0.4.2 | Apache-2.0 | Frontend (dev) |
| [@eslint/core](https://www.npmjs.com/package/@eslint/core/v/0.17.0) | 0.17.0 | Apache-2.0 | Frontend (dev) |
| [@eslint/eslintrc](https://www.npmjs.com/package/@eslint/eslintrc/v/3.3.7) | 3.3.7 | MIT | Frontend (dev) |
| [@eslint/js](https://www.npmjs.com/package/@eslint/js/v/9.39.5) | 9.39.5 | MIT | Frontend (dev) |
| [@eslint/object-schema](https://www.npmjs.com/package/@eslint/object-schema/v/2.1.7) | 2.1.7 | Apache-2.0 | Frontend (dev) |
| [@eslint/plugin-kit](https://www.npmjs.com/package/@eslint/plugin-kit/v/0.4.1) | 0.4.1 | Apache-2.0 | Frontend (dev) |
| [@humanfs/core](https://www.npmjs.com/package/@humanfs/core/v/0.19.2) | 0.19.2 | Apache-2.0 | Frontend (dev) |
| [@humanfs/node](https://www.npmjs.com/package/@humanfs/node/v/0.16.8) | 0.16.8 | Apache-2.0 | Frontend (dev) |
| [@humanfs/types](https://www.npmjs.com/package/@humanfs/types/v/0.15.0) | 0.15.0 | Apache-2.0 | Frontend (dev) |
| [@humanwhocodes/module-importer](https://www.npmjs.com/package/@humanwhocodes/module-importer/v/1.0.1) | 1.0.1 | Apache-2.0 | Frontend (dev) |
| [@humanwhocodes/retry](https://www.npmjs.com/package/@humanwhocodes/retry/v/0.4.3) | 0.4.3 | Apache-2.0 | Frontend (dev) |
| [@img/colour](https://www.npmjs.com/package/@img/colour/v/1.1.0) | 1.1.0 | MIT | Frontend (lock only) |
| [@img/sharp-darwin-arm64](https://www.npmjs.com/package/@img/sharp-darwin-arm64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-darwin-x64](https://www.npmjs.com/package/@img/sharp-darwin-x64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-freebsd-wasm32](https://www.npmjs.com/package/@img/sharp-freebsd-wasm32/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-libvips-darwin-arm64](https://www.npmjs.com/package/@img/sharp-libvips-darwin-arm64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-darwin-x64](https://www.npmjs.com/package/@img/sharp-libvips-darwin-x64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linux-arm](https://www.npmjs.com/package/@img/sharp-libvips-linux-arm/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linux-arm64](https://www.npmjs.com/package/@img/sharp-libvips-linux-arm64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linux-ppc64](https://www.npmjs.com/package/@img/sharp-libvips-linux-ppc64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linux-riscv64](https://www.npmjs.com/package/@img/sharp-libvips-linux-riscv64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linux-s390x](https://www.npmjs.com/package/@img/sharp-libvips-linux-s390x/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linux-x64](https://www.npmjs.com/package/@img/sharp-libvips-linux-x64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linuxmusl-arm64](https://www.npmjs.com/package/@img/sharp-libvips-linuxmusl-arm64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-libvips-linuxmusl-x64](https://www.npmjs.com/package/@img/sharp-libvips-linuxmusl-x64/v/1.3.4) | 1.3.4 | LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-linux-arm](https://www.npmjs.com/package/@img/sharp-linux-arm/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-linux-arm64](https://www.npmjs.com/package/@img/sharp-linux-arm64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-linux-ppc64](https://www.npmjs.com/package/@img/sharp-linux-ppc64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-linux-riscv64](https://www.npmjs.com/package/@img/sharp-linux-riscv64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-linux-s390x](https://www.npmjs.com/package/@img/sharp-linux-s390x/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-linux-x64](https://www.npmjs.com/package/@img/sharp-linux-x64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-linuxmusl-arm64](https://www.npmjs.com/package/@img/sharp-linuxmusl-arm64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-linuxmusl-x64](https://www.npmjs.com/package/@img/sharp-linuxmusl-x64/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-wasm32](https://www.npmjs.com/package/@img/sharp-wasm32/v/0.35.5) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT | Frontend (lock only) |
| [@img/sharp-webcontainers-wasm32](https://www.npmjs.com/package/@img/sharp-webcontainers-wasm32/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [@img/sharp-win32-arm64](https://www.npmjs.com/package/@img/sharp-win32-arm64/v/0.35.5) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-win32-ia32](https://www.npmjs.com/package/@img/sharp-win32-ia32/v/0.35.5) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later | Frontend (lock only) |
| [@img/sharp-win32-x64](https://www.npmjs.com/package/@img/sharp-win32-x64/v/0.35.5) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later | Frontend (lock only) |
| [@interactjs/types](https://www.npmjs.com/package/@interactjs/types/v/1.10.29) | 1.10.29 | MIT | Frontend |
| [@isaacs/nonrecursive-glob-match](https://www.npmjs.com/package/@isaacs/nonrecursive-glob-match/v/1.1.0) | 1.1.0 | BlueOak-1.0.0 | Frontend (dev) |
| [@jitl/quickjs-ffi-types](https://www.npmjs.com/package/@jitl/quickjs-ffi-types/v/0.32.0) | 0.32.0 | MIT | Backend |
| [@jitl/quickjs-wasmfile-debug-asyncify](https://www.npmjs.com/package/@jitl/quickjs-wasmfile-debug-asyncify/v/0.32.0) | 0.32.0 | MIT | Backend |
| [@jitl/quickjs-wasmfile-debug-sync](https://www.npmjs.com/package/@jitl/quickjs-wasmfile-debug-sync/v/0.32.0) | 0.32.0 | MIT | Backend |
| [@jitl/quickjs-wasmfile-release-asyncify](https://www.npmjs.com/package/@jitl/quickjs-wasmfile-release-asyncify/v/0.32.0) | 0.32.0 | MIT | Backend |
| [@jitl/quickjs-wasmfile-release-sync](https://www.npmjs.com/package/@jitl/quickjs-wasmfile-release-sync/v/0.32.0) | 0.32.0 | MIT | Backend |
| [@jridgewell/gen-mapping](https://www.npmjs.com/package/@jridgewell/gen-mapping/v/0.3.13) | 0.3.13 | MIT | Backend, Frontend (dev) |
| [@jridgewell/remapping](https://www.npmjs.com/package/@jridgewell/remapping/v/2.3.5) | 2.3.5 | MIT | Frontend (dev) |
| [@jridgewell/resolve-uri](https://www.npmjs.com/package/@jridgewell/resolve-uri/v/3.1.3) | 3.1.3 | MIT | Backend, Frontend (dev) |
| [@jridgewell/source-map](https://www.npmjs.com/package/@jridgewell/source-map/v/0.3.11) | 0.3.11 | MIT | Backend |
| [@jridgewell/sourcemap-codec](https://www.npmjs.com/package/@jridgewell/sourcemap-codec/v/1.6.0) | 1.6.0 | MIT | Backend, Frontend (dev) |
| [@jridgewell/trace-mapping](https://www.npmjs.com/package/@jridgewell/trace-mapping/v/0.3.31) | 0.3.31 | MIT | Backend, Frontend (dev) |
| [@mediabunny/aac-encoder](https://www.npmjs.com/package/@mediabunny/aac-encoder/v/1.66.0) | 1.66.0 | MPL-2.0 | Backend |
| [@mediabunny/flac-encoder](https://www.npmjs.com/package/@mediabunny/flac-encoder/v/1.66.0) | 1.66.0 | MPL-2.0 | Backend |
| [@mediabunny/mp3-encoder](https://www.npmjs.com/package/@mediabunny/mp3-encoder/v/1.66.0) | 1.66.0 | MPL-2.0 | Backend |
| [@napi-rs/wasm-runtime](https://www.npmjs.com/package/@napi-rs/wasm-runtime/v/1.1.6) | 1.1.6 | MIT | Backend (lock only) |
| [@next/env](https://www.npmjs.com/package/@next/env/v/16.4.6) | 16.4.6 | MIT | Frontend |
| [@next/eslint-plugin-next](https://www.npmjs.com/package/@next/eslint-plugin-next/v/16.4.6) | 16.4.6 | MIT | Frontend (dev) |
| [@next/swc-darwin-arm64](https://www.npmjs.com/package/@next/swc-darwin-arm64/v/16.4.6) | 16.4.6 | MIT | Frontend (lock only) |
| [@next/swc-darwin-x64](https://www.npmjs.com/package/@next/swc-darwin-x64/v/16.4.6) | 16.4.6 | MIT | Frontend (lock only) |
| [@next/swc-linux-arm64-gnu](https://www.npmjs.com/package/@next/swc-linux-arm64-gnu/v/16.4.6) | 16.4.6 | MIT | Frontend (lock only) |
| [@next/swc-linux-arm64-musl](https://www.npmjs.com/package/@next/swc-linux-arm64-musl/v/16.4.6) | 16.4.6 | MIT | Frontend (lock only) |
| [@next/swc-linux-x64-gnu](https://www.npmjs.com/package/@next/swc-linux-x64-gnu/v/16.4.6) | 16.4.6 | MIT | Frontend (lock only) |
| [@next/swc-linux-x64-musl](https://www.npmjs.com/package/@next/swc-linux-x64-musl/v/16.4.6) | 16.4.6 | MIT | Frontend (lock only) |
| [@next/swc-win32-arm64-msvc](https://www.npmjs.com/package/@next/swc-win32-arm64-msvc/v/16.4.6) | 16.4.6 | MIT | Frontend (lock only) |
| [@next/swc-win32-x64-msvc](https://www.npmjs.com/package/@next/swc-win32-x64-msvc/v/16.4.6) | 16.4.6 | MIT | Frontend |
| [@nodelib/fs.scandir](https://www.npmjs.com/package/@nodelib/fs.scandir/v/2.1.5) | 2.1.5 | MIT | Frontend (dev) |
| [@nodelib/fs.stat](https://www.npmjs.com/package/@nodelib/fs.stat/v/2.0.5) | 2.0.5 | MIT | Frontend (dev) |
| [@nodelib/fs.walk](https://www.npmjs.com/package/@nodelib/fs.walk/v/1.2.8) | 1.2.8 | MIT | Frontend (dev) |
| [@nolyfill/is-core-module](https://www.npmjs.com/package/@nolyfill/is-core-module/v/1.0.39) | 1.0.39 | MIT | Frontend (dev) |
| [@playwright/test](https://www.npmjs.com/package/@playwright/test/v/1.65.1) | 1.65.1 | Apache-2.0 | Frontend |
| [@remotion/bundler](https://www.npmjs.com/package/@remotion/bundler/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/captions](https://www.npmjs.com/package/@remotion/captions/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/codemods](https://www.npmjs.com/package/@remotion/codemods/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/compositor-darwin-arm64](https://www.npmjs.com/package/@remotion/compositor-darwin-arm64/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend (lock only) |
| [@remotion/compositor-darwin-x64](https://www.npmjs.com/package/@remotion/compositor-darwin-x64/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend (lock only) |
| [@remotion/compositor-linux-arm64-gnu](https://www.npmjs.com/package/@remotion/compositor-linux-arm64-gnu/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend (lock only) |
| [@remotion/compositor-linux-arm64-musl](https://www.npmjs.com/package/@remotion/compositor-linux-arm64-musl/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend (lock only) |
| [@remotion/compositor-linux-x64-gnu](https://www.npmjs.com/package/@remotion/compositor-linux-x64-gnu/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend (lock only) |
| [@remotion/compositor-linux-x64-musl](https://www.npmjs.com/package/@remotion/compositor-linux-x64-musl/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend (lock only) |
| [@remotion/compositor-win32-x64-msvc](https://www.npmjs.com/package/@remotion/compositor-win32-x64-msvc/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/effects](https://www.npmjs.com/package/@remotion/effects/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/elevenlabs](https://www.npmjs.com/package/@remotion/elevenlabs/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/layout-utils](https://www.npmjs.com/package/@remotion/layout-utils/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/licensing](https://www.npmjs.com/package/@remotion/licensing/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/media](https://www.npmjs.com/package/@remotion/media/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/media-utils](https://www.npmjs.com/package/@remotion/media-utils/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/motion-blur](https://www.npmjs.com/package/@remotion/motion-blur/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/openai-whisper](https://www.npmjs.com/package/@remotion/openai-whisper/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/paths](https://www.npmjs.com/package/@remotion/paths/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/player](https://www.npmjs.com/package/@remotion/player/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/renderer](https://www.npmjs.com/package/@remotion/renderer/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/rough-notation](https://www.npmjs.com/package/@remotion/rough-notation/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/sdk](https://www.npmjs.com/package/@remotion/sdk/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/shapes](https://www.npmjs.com/package/@remotion/shapes/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/streaming](https://www.npmjs.com/package/@remotion/streaming/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/studio](https://www.npmjs.com/package/@remotion/studio/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/studio-protocol](https://www.npmjs.com/package/@remotion/studio-protocol/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/studio-shared](https://www.npmjs.com/package/@remotion/studio-shared/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/timeline-utils](https://www.npmjs.com/package/@remotion/timeline-utils/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@remotion/transitions](https://www.npmjs.com/package/@remotion/transitions/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/web-renderer](https://www.npmjs.com/package/@remotion/web-renderer/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [@remotion/zod-types](https://www.npmjs.com/package/@remotion/zod-types/v/4.0.547) | 4.0.547 | MIT | Backend |
| [@rspack/binding](https://www.npmjs.com/package/@rspack/binding/v/2.3.0) | 2.3.0 | MIT | Backend |
| [@rspack/binding-darwin-arm64](https://www.npmjs.com/package/@rspack/binding-darwin-arm64/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-darwin-x64](https://www.npmjs.com/package/@rspack/binding-darwin-x64/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-arm64-gnu](https://www.npmjs.com/package/@rspack/binding-linux-arm64-gnu/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-arm64-musl](https://www.npmjs.com/package/@rspack/binding-linux-arm64-musl/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-ppc64-gnu](https://www.npmjs.com/package/@rspack/binding-linux-ppc64-gnu/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-riscv64-gnu](https://www.npmjs.com/package/@rspack/binding-linux-riscv64-gnu/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-riscv64-musl](https://www.npmjs.com/package/@rspack/binding-linux-riscv64-musl/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-s390x-gnu](https://www.npmjs.com/package/@rspack/binding-linux-s390x-gnu/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-x64-gnu](https://www.npmjs.com/package/@rspack/binding-linux-x64-gnu/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-linux-x64-musl](https://www.npmjs.com/package/@rspack/binding-linux-x64-musl/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-wasm32-wasi](https://www.npmjs.com/package/@rspack/binding-wasm32-wasi/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-win32-arm64-msvc](https://www.npmjs.com/package/@rspack/binding-win32-arm64-msvc/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-win32-ia32-msvc](https://www.npmjs.com/package/@rspack/binding-win32-ia32-msvc/v/2.3.0) | 2.3.0 | MIT | Backend (lock only) |
| [@rspack/binding-win32-x64-msvc](https://www.npmjs.com/package/@rspack/binding-win32-x64-msvc/v/2.3.0) | 2.3.0 | MIT | Backend |
| [@rspack/core](https://www.npmjs.com/package/@rspack/core/v/2.3.0) | 2.3.0 | MIT | Backend |
| [@rspack/plugin-react-refresh](https://www.npmjs.com/package/@rspack/plugin-react-refresh/v/2.0.2) | 2.0.2 | MIT | Backend |
| [@rtsao/scc](https://www.npmjs.com/package/@rtsao/scc/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [@swc/helpers](https://www.npmjs.com/package/@swc/helpers/v/0.5.23) | 0.5.23 | Apache-2.0 | Frontend |
| [@tailwindcss/node](https://www.npmjs.com/package/@tailwindcss/node/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) |
| [@tailwindcss/oxide](https://www.npmjs.com/package/@tailwindcss/oxide/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) |
| [@tailwindcss/oxide-android-arm64](https://www.npmjs.com/package/@tailwindcss/oxide-android-arm64/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-darwin-arm64](https://www.npmjs.com/package/@tailwindcss/oxide-darwin-arm64/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-darwin-x64](https://www.npmjs.com/package/@tailwindcss/oxide-darwin-x64/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-freebsd-x64](https://www.npmjs.com/package/@tailwindcss/oxide-freebsd-x64/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-linux-arm-gnueabihf](https://www.npmjs.com/package/@tailwindcss/oxide-linux-arm-gnueabihf/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-linux-arm64-gnu](https://www.npmjs.com/package/@tailwindcss/oxide-linux-arm64-gnu/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-linux-arm64-musl](https://www.npmjs.com/package/@tailwindcss/oxide-linux-arm64-musl/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-linux-x64-gnu](https://www.npmjs.com/package/@tailwindcss/oxide-linux-x64-gnu/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-linux-x64-musl](https://www.npmjs.com/package/@tailwindcss/oxide-linux-x64-musl/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-wasm32-wasi](https://www.npmjs.com/package/@tailwindcss/oxide-wasm32-wasi/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-win32-arm64-msvc](https://www.npmjs.com/package/@tailwindcss/oxide-win32-arm64-msvc/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) (lock only) |
| [@tailwindcss/oxide-win32-x64-msvc](https://www.npmjs.com/package/@tailwindcss/oxide-win32-x64-msvc/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) |
| [@tailwindcss/turbopack](https://www.npmjs.com/package/@tailwindcss/turbopack/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) |
| [@tanstack/react-virtual](https://www.npmjs.com/package/@tanstack/react-virtual/v/3.14.9) | 3.14.9 | MIT | Backend |
| [@tanstack/virtual-core](https://www.npmjs.com/package/@tanstack/virtual-core/v/3.17.7) | 3.17.7 | MIT | Backend |
| [@tweenjs/tween.js](https://www.npmjs.com/package/@tweenjs/tween.js/v/23.1.3) | 23.1.3 | MIT | Backend (dev) |
| [@tybys/wasm-util](https://www.npmjs.com/package/@tybys/wasm-util/v/0.10.5) | 0.10.5 | MIT | Backend (lock only) |
| [@types/body-parser](https://www.npmjs.com/package/@types/body-parser/v/2.2.0) | 2.2.0 | MIT | Backend (dev) |
| [@types/connect](https://www.npmjs.com/package/@types/connect/v/3.4.38) | 3.4.38 | MIT | Backend (dev) |
| [@types/dom-mediacapture-transform](https://www.npmjs.com/package/@types/dom-mediacapture-transform/v/0.1.12) | 0.1.12 | MIT | Backend |
| [@types/dom-webcodecs](https://www.npmjs.com/package/@types/dom-webcodecs/v/0.1.13) | 0.1.13 | MIT | Backend |
| [@types/eslint](https://www.npmjs.com/package/@types/eslint/v/9.6.1) | 9.6.1 | MIT | Backend |
| [@types/eslint-scope](https://www.npmjs.com/package/@types/eslint-scope/v/3.7.7) | 3.7.7 | MIT | Backend |
| [@types/estree](https://www.npmjs.com/package/@types/estree/v/1.0.11) | 1.0.11 | MIT | Backend, Frontend (dev) |
| [@types/express](https://www.npmjs.com/package/@types/express/v/5.0.6) | 5.0.6 | MIT | Backend (dev) |
| [@types/express-serve-static-core](https://www.npmjs.com/package/@types/express-serve-static-core/v/5.1.3) | 5.1.3 | MIT | Backend (dev) |
| [@types/http-errors](https://www.npmjs.com/package/@types/http-errors/v/2.0.5) | 2.0.5 | MIT | Backend (dev) |
| [@types/json-schema](https://www.npmjs.com/package/@types/json-schema/v/7.0.15) | 7.0.15 | MIT | Backend, Frontend (dev) |
| [@types/json5](https://www.npmjs.com/package/@types/json5/v/0.0.29) | 0.0.29 | MIT | Frontend (dev) |
| [@types/multer](https://www.npmjs.com/package/@types/multer/v/2.3.0) | 2.3.0 | MIT | Backend (dev) |
| [@types/node](https://www.npmjs.com/package/@types/node/v/18.19.130) | 18.19.130 | MIT | Backend (dev) |
| [@types/node](https://www.npmjs.com/package/@types/node/v/20.19.43) | 20.19.43 | MIT | Frontend (dev) |
| [@types/node](https://www.npmjs.com/package/@types/node/v/26.6.10) | 26.6.10 | MIT | Backend |
| [@types/prop-types](https://www.npmjs.com/package/@types/prop-types/v/15.7.15) | 15.7.15 | MIT | Frontend |
| [@types/qs](https://www.npmjs.com/package/@types/qs/v/6.15.1) | 6.15.1 | MIT | Backend (dev) |
| [@types/range-parser](https://www.npmjs.com/package/@types/range-parser/v/1.2.7) | 1.2.7 | MIT | Backend (dev) |
| [@types/react](https://www.npmjs.com/package/@types/react/v/19.3.3) | 19.3.3 | MIT | Backend (dev), Frontend |
| [@types/react-dom](https://www.npmjs.com/package/@types/react-dom/v/19.3.0) | 19.3.0 | MIT | Backend (dev), Frontend (dev) |
| [@types/react-virtualized](https://www.npmjs.com/package/@types/react-virtualized/v/9.22.4) | 9.22.4 | MIT | Frontend |
| [@types/send](https://www.npmjs.com/package/@types/send/v/1.2.1) | 1.2.1 | MIT | Backend (dev) |
| [@types/serve-static](https://www.npmjs.com/package/@types/serve-static/v/2.2.0) | 2.2.0 | MIT | Backend (dev) |
| [@types/ssh2](https://www.npmjs.com/package/@types/ssh2/v/1.15.6) | 1.15.6 | MIT | Backend (dev) |
| [@types/stats.js](https://www.npmjs.com/package/@types/stats.js/v/0.17.4) | 0.17.4 | MIT | Backend (dev) |
| [@types/three](https://www.npmjs.com/package/@types/three/v/0.187.0) | 0.187.0 | MIT | Backend (dev) |
| [@types/webxr](https://www.npmjs.com/package/@types/webxr/v/0.5.24) | 0.5.24 | MIT | Backend (dev) |
| [@typescript-eslint/eslint-plugin](https://www.npmjs.com/package/@typescript-eslint/eslint-plugin/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/parser](https://www.npmjs.com/package/@typescript-eslint/parser/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/project-service](https://www.npmjs.com/package/@typescript-eslint/project-service/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/scope-manager](https://www.npmjs.com/package/@typescript-eslint/scope-manager/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/tsconfig-utils](https://www.npmjs.com/package/@typescript-eslint/tsconfig-utils/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/type-utils](https://www.npmjs.com/package/@typescript-eslint/type-utils/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/types](https://www.npmjs.com/package/@typescript-eslint/types/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/typescript-estree](https://www.npmjs.com/package/@typescript-eslint/typescript-estree/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/utils](https://www.npmjs.com/package/@typescript-eslint/utils/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@typescript-eslint/visitor-keys](https://www.npmjs.com/package/@typescript-eslint/visitor-keys/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [@unrs/resolver-binding-android-arm-eabi](https://www.npmjs.com/package/@unrs/resolver-binding-android-arm-eabi/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-android-arm64](https://www.npmjs.com/package/@unrs/resolver-binding-android-arm64/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-darwin-arm64](https://www.npmjs.com/package/@unrs/resolver-binding-darwin-arm64/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-darwin-x64](https://www.npmjs.com/package/@unrs/resolver-binding-darwin-x64/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-freebsd-x64](https://www.npmjs.com/package/@unrs/resolver-binding-freebsd-x64/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-arm-gnueabihf](https://www.npmjs.com/package/@unrs/resolver-binding-linux-arm-gnueabihf/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-arm-musleabihf](https://www.npmjs.com/package/@unrs/resolver-binding-linux-arm-musleabihf/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-arm64-gnu](https://www.npmjs.com/package/@unrs/resolver-binding-linux-arm64-gnu/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-arm64-musl](https://www.npmjs.com/package/@unrs/resolver-binding-linux-arm64-musl/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-loong64-gnu](https://www.npmjs.com/package/@unrs/resolver-binding-linux-loong64-gnu/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-loong64-musl](https://www.npmjs.com/package/@unrs/resolver-binding-linux-loong64-musl/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-ppc64-gnu](https://www.npmjs.com/package/@unrs/resolver-binding-linux-ppc64-gnu/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-riscv64-gnu](https://www.npmjs.com/package/@unrs/resolver-binding-linux-riscv64-gnu/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-riscv64-musl](https://www.npmjs.com/package/@unrs/resolver-binding-linux-riscv64-musl/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-s390x-gnu](https://www.npmjs.com/package/@unrs/resolver-binding-linux-s390x-gnu/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-x64-gnu](https://www.npmjs.com/package/@unrs/resolver-binding-linux-x64-gnu/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-linux-x64-musl](https://www.npmjs.com/package/@unrs/resolver-binding-linux-x64-musl/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-openharmony-arm64](https://www.npmjs.com/package/@unrs/resolver-binding-openharmony-arm64/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-win32-arm64-msvc](https://www.npmjs.com/package/@unrs/resolver-binding-win32-arm64-msvc/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-win32-ia32-msvc](https://www.npmjs.com/package/@unrs/resolver-binding-win32-ia32-msvc/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) (lock only) |
| [@unrs/resolver-binding-win32-x64-msvc](https://www.npmjs.com/package/@unrs/resolver-binding-win32-x64-msvc/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) |
| [@webassemblyjs/ast](https://www.npmjs.com/package/@webassemblyjs/ast/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@webassemblyjs/floating-point-hex-parser](https://www.npmjs.com/package/@webassemblyjs/floating-point-hex-parser/v/1.13.2) | 1.13.2 | MIT | Backend |
| [@webassemblyjs/helper-api-error](https://www.npmjs.com/package/@webassemblyjs/helper-api-error/v/1.13.2) | 1.13.2 | MIT | Backend |
| [@webassemblyjs/helper-buffer](https://www.npmjs.com/package/@webassemblyjs/helper-buffer/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@webassemblyjs/helper-numbers](https://www.npmjs.com/package/@webassemblyjs/helper-numbers/v/1.13.2) | 1.13.2 | MIT | Backend |
| [@webassemblyjs/helper-wasm-bytecode](https://www.npmjs.com/package/@webassemblyjs/helper-wasm-bytecode/v/1.13.2) | 1.13.2 | MIT | Backend |
| [@webassemblyjs/helper-wasm-section](https://www.npmjs.com/package/@webassemblyjs/helper-wasm-section/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@webassemblyjs/ieee754](https://www.npmjs.com/package/@webassemblyjs/ieee754/v/1.13.2) | 1.13.2 | MIT | Backend |
| [@webassemblyjs/leb128](https://www.npmjs.com/package/@webassemblyjs/leb128/v/1.13.2) | 1.13.2 | Apache-2.0 | Backend |
| [@webassemblyjs/utf8](https://www.npmjs.com/package/@webassemblyjs/utf8/v/1.13.2) | 1.13.2 | MIT | Backend |
| [@webassemblyjs/wasm-edit](https://www.npmjs.com/package/@webassemblyjs/wasm-edit/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@webassemblyjs/wasm-gen](https://www.npmjs.com/package/@webassemblyjs/wasm-gen/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@webassemblyjs/wasm-opt](https://www.npmjs.com/package/@webassemblyjs/wasm-opt/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@webassemblyjs/wasm-parser](https://www.npmjs.com/package/@webassemblyjs/wasm-parser/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@webassemblyjs/wast-printer](https://www.npmjs.com/package/@webassemblyjs/wast-printer/v/1.14.1) | 1.14.1 | MIT | Backend |
| [@xtuc/ieee754](https://www.npmjs.com/package/@xtuc/ieee754/v/1.2.0) | 1.2.0 | BSD-3-Clause | Backend |
| [@xtuc/long](https://www.npmjs.com/package/@xtuc/long/v/4.2.2) | 4.2.2 | Apache-2.0 | Backend |
| [@xzdarcy/react-timeline-editor](https://www.npmjs.com/package/@xzdarcy/react-timeline-editor/v/1.0.0) | 1.0.0 | MIT | Frontend |
| [@xzdarcy/timeline-engine](https://www.npmjs.com/package/@xzdarcy/timeline-engine/v/1.0.0) | 1.0.0 | ISC | Frontend |
| [accepts](https://www.npmjs.com/package/accepts/v/2.0.0) | 2.0.0 | MIT | Backend |
| [acorn](https://www.npmjs.com/package/acorn/v/8.19.0) | 8.19.0 | MIT | Backend, Frontend (dev) |
| [acorn-import-phases](https://www.npmjs.com/package/acorn-import-phases/v/1.0.4) | 1.0.4 | MIT | Backend |
| [acorn-jsx](https://www.npmjs.com/package/acorn-jsx/v/5.3.2) | 5.3.2 | MIT | Frontend (dev) |
| [ajv](https://www.npmjs.com/package/ajv/v/6.15.0) | 6.15.0 | MIT | Frontend (dev) |
| [ajv](https://www.npmjs.com/package/ajv/v/8.20.0) | 8.20.0 | MIT | Backend |
| [ajv-formats](https://www.npmjs.com/package/ajv-formats/v/3.0.1) | 3.0.1 | MIT | Backend |
| [ajv-keywords](https://www.npmjs.com/package/ajv-keywords/v/5.1.0) | 5.1.0 | MIT | Backend |
| [ansi-styles](https://www.npmjs.com/package/ansi-styles/v/4.3.0) | 4.3.0 | MIT | Frontend (dev) |
| [append-field](https://www.npmjs.com/package/append-field/v/1.0.0) | 1.0.0 | MIT | Backend |
| [argparse](https://www.npmjs.com/package/argparse/v/2.0.1) | 2.0.1 | Python-2.0 | Frontend (dev) |
| [aria-query](https://www.npmjs.com/package/aria-query/v/5.3.2) | 5.3.2 | Apache-2.0 | Frontend (dev) |
| [array-buffer-byte-length](https://www.npmjs.com/package/array-buffer-byte-length/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [array-includes](https://www.npmjs.com/package/array-includes/v/3.2.0) | 3.2.0 | MIT | Frontend (dev) |
| [array.prototype.findlast](https://www.npmjs.com/package/array.prototype.findlast/v/1.2.5) | 1.2.5 | MIT | Frontend (dev) |
| [array.prototype.findlastindex](https://www.npmjs.com/package/array.prototype.findlastindex/v/1.2.6) | 1.2.6 | MIT | Frontend (dev) |
| [array.prototype.flat](https://www.npmjs.com/package/array.prototype.flat/v/1.3.3) | 1.3.3 | MIT | Frontend (dev) |
| [array.prototype.flatmap](https://www.npmjs.com/package/array.prototype.flatmap/v/1.3.3) | 1.3.3 | MIT | Frontend (dev) |
| [array.prototype.tosorted](https://www.npmjs.com/package/array.prototype.tosorted/v/1.1.4) | 1.1.4 | MIT | Frontend (dev) |
| [arraybuffer.prototype.slice](https://www.npmjs.com/package/arraybuffer.prototype.slice/v/1.0.4) | 1.0.4 | MIT | Frontend (dev) |
| [asn1](https://www.npmjs.com/package/asn1/v/0.2.6) | 0.2.6 | MIT | Backend |
| [ast-types](https://www.npmjs.com/package/ast-types/v/0.16.1) | 0.16.1 | MIT | Backend |
| [ast-types-flow](https://www.npmjs.com/package/ast-types-flow/v/0.0.8) | 0.0.8 | MIT | Frontend (dev) |
| [async-function](https://www.npmjs.com/package/async-function/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [available-typed-arrays](https://www.npmjs.com/package/available-typed-arrays/v/1.0.7) | 1.0.7 | MIT | Frontend (dev) |
| [aws-ssl-profiles](https://www.npmjs.com/package/aws-ssl-profiles/v/1.1.2) | 1.1.2 | MIT | Backend |
| [axe-core](https://www.npmjs.com/package/axe-core/v/4.14.1) | 4.14.1 | MPL-2.0 | Frontend (dev) |
| [axobject-query](https://www.npmjs.com/package/axobject-query/v/4.1.0) | 4.1.0 | Apache-2.0 | Frontend (dev) |
| [balanced-match](https://www.npmjs.com/package/balanced-match/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [balanced-match](https://www.npmjs.com/package/balanced-match/v/4.0.4) | 4.0.4 | MIT | Frontend (dev) |
| [baseline-browser-mapping](https://www.npmjs.com/package/baseline-browser-mapping/v/2.11.39) | 2.11.39 | Apache-2.0 | Backend, Frontend |
| [bcrypt-pbkdf](https://www.npmjs.com/package/bcrypt-pbkdf/v/1.0.2) | 1.0.2 | BSD-3-Clause | Backend |
| [body-parser](https://www.npmjs.com/package/body-parser/v/2.4.0) | 2.4.0 | MIT | Backend |
| [boolbase](https://www.npmjs.com/package/boolbase/v/1.0.0) | 1.0.0 | ISC | Backend |
| [brace-expansion](https://www.npmjs.com/package/brace-expansion/v/1.1.22) | 1.1.22 | MIT | Frontend (dev) |
| [brace-expansion](https://www.npmjs.com/package/brace-expansion/v/5.1.0) | 5.1.0 | MIT | Frontend (dev) |
| [braces](https://www.npmjs.com/package/braces/v/3.0.3) | 3.0.3 | MIT | Frontend (dev) |
| [browserslist](https://www.npmjs.com/package/browserslist/v/4.29.6) | 4.29.6 | MIT | Backend, Frontend (dev) |
| [buffer-from](https://www.npmjs.com/package/buffer-from/v/1.1.2) | 1.1.2 | MIT | Backend |
| [buildcheck](https://www.npmjs.com/package/buildcheck/v/0.0.7) | 0.0.7 | MIT | Backend |
| [busboy](https://www.npmjs.com/package/busboy/v/1.6.0) | 1.6.0 | MIT | Backend |
| [bytes](https://www.npmjs.com/package/bytes/v/3.1.2) | 3.1.2 | MIT | Backend |
| [call-bind](https://www.npmjs.com/package/call-bind/v/1.0.9) | 1.0.9 | MIT | Frontend (dev) |
| [call-bind-apply-helpers](https://www.npmjs.com/package/call-bind-apply-helpers/v/1.0.2) | 1.0.2 | MIT | Backend, Frontend (dev) |
| [call-bound](https://www.npmjs.com/package/call-bound/v/1.0.4) | 1.0.4 | MIT | Backend, Frontend (dev) |
| [callsites](https://www.npmjs.com/package/callsites/v/3.1.0) | 3.1.0 | MIT | Frontend (dev) |
| [caniuse-lite](https://www.npmjs.com/package/caniuse-lite/v/1.0.30001828) | 1.0.30001828 | CC-BY-4.0 | Backend, Frontend |
| [chalk](https://www.npmjs.com/package/chalk/v/4.1.2) | 4.1.2 | MIT | Frontend (dev) |
| [cheerio](https://www.npmjs.com/package/cheerio/v/1.2.0) | 1.2.0 | MIT | Backend |
| [cheerio-select](https://www.npmjs.com/package/cheerio-select/v/2.1.0) | 2.1.0 | BSD-2-Clause | Backend |
| [chrome-trace-event](https://www.npmjs.com/package/chrome-trace-event/v/1.0.4) | 1.0.4 | MIT | Backend |
| [client-only](https://www.npmjs.com/package/client-only/v/0.0.1) | 0.0.1 | MIT | Frontend |
| [client-zip](https://www.npmjs.com/package/client-zip/v/2.5.1) | 2.5.1 | MIT | Backend |
| [clsx](https://www.npmjs.com/package/clsx/v/1.2.1) | 1.2.1 | MIT | Frontend |
| [color-convert](https://www.npmjs.com/package/color-convert/v/2.0.1) | 2.0.1 | MIT | Frontend (dev) |
| [color-name](https://www.npmjs.com/package/color-name/v/1.1.4) | 1.1.4 | MIT | Frontend (dev) |
| [commander](https://www.npmjs.com/package/commander/v/2.20.3) | 2.20.3 | MIT | Backend |
| [concat-map](https://www.npmjs.com/package/concat-map/v/0.0.1) | 0.0.1 | MIT | Frontend (dev) |
| [content-disposition](https://www.npmjs.com/package/content-disposition/v/2.0.1) | 2.0.1 | MIT | Backend |
| [content-type](https://www.npmjs.com/package/content-type/v/2.1.0) | 2.1.0 | MIT | Backend |
| [convert-source-map](https://www.npmjs.com/package/convert-source-map/v/2.0.0) | 2.0.0 | MIT | Frontend (dev) |
| [cookie](https://www.npmjs.com/package/cookie/v/0.7.2) | 0.7.2 | MIT | Backend |
| [cookie-signature](https://www.npmjs.com/package/cookie-signature/v/1.2.2) | 1.2.2 | MIT | Backend |
| [cpu-features](https://www.npmjs.com/package/cpu-features/v/0.0.10) | 0.0.10 | MIT | Backend |
| [cross-spawn](https://www.npmjs.com/package/cross-spawn/v/7.0.6) | 7.0.6 | MIT | Backend, Frontend (dev) |
| [css-loader](https://www.npmjs.com/package/css-loader/v/7.1.4) | 7.1.4 | MIT | Backend |
| [css-select](https://www.npmjs.com/package/css-select/v/5.2.2) | 5.2.2 | BSD-2-Clause | Backend |
| [css-what](https://www.npmjs.com/package/css-what/v/6.2.2) | 6.2.2 | BSD-2-Clause | Backend |
| [csstype](https://www.npmjs.com/package/csstype/v/3.2.4) | 3.2.4 | MIT | Backend (dev), Frontend |
| [damerau-levenshtein](https://www.npmjs.com/package/damerau-levenshtein/v/1.0.8) | 1.0.8 | BSD-2-Clause | Frontend (dev) |
| [data-view-buffer](https://www.npmjs.com/package/data-view-buffer/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [data-view-byte-length](https://www.npmjs.com/package/data-view-byte-length/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [data-view-byte-offset](https://www.npmjs.com/package/data-view-byte-offset/v/1.0.1) | 1.0.1 | MIT | Frontend (dev) |
| [debug](https://www.npmjs.com/package/debug/v/3.2.7) | 3.2.7 | MIT | Frontend (dev) |
| [debug](https://www.npmjs.com/package/debug/v/4.4.3) | 4.4.3 | MIT | Backend, Frontend (dev) |
| [deep-is](https://www.npmjs.com/package/deep-is/v/0.1.4) | 0.1.4 | MIT | Frontend (dev) |
| [define-data-property](https://www.npmjs.com/package/define-data-property/v/1.1.4) | 1.1.4 | MIT | Frontend (dev) |
| [define-lazy-prop](https://www.npmjs.com/package/define-lazy-prop/v/2.0.0) | 2.0.0 | MIT | Backend |
| [define-properties](https://www.npmjs.com/package/define-properties/v/1.2.1) | 1.2.1 | MIT | Frontend (dev) |
| [depd](https://www.npmjs.com/package/depd/v/2.0.0) | 2.0.0 | MIT | Backend |
| [detect-libc](https://www.npmjs.com/package/detect-libc/v/2.1.2) | 2.1.2 | Apache-2.0 | Frontend |
| [doctrine](https://www.npmjs.com/package/doctrine/v/2.1.0) | 2.1.0 | Apache-2.0 | Frontend (dev) |
| [dom-helpers](https://www.npmjs.com/package/dom-helpers/v/5.2.1) | 5.2.1 | MIT | Frontend |
| [dom-serializer](https://www.npmjs.com/package/dom-serializer/v/2.0.0) | 2.0.0 | MIT | Backend |
| [domelementtype](https://www.npmjs.com/package/domelementtype/v/2.3.0) | 2.3.0 | BSD-2-Clause | Backend |
| [domhandler](https://www.npmjs.com/package/domhandler/v/5.0.3) | 5.0.3 | BSD-2-Clause | Backend |
| [domutils](https://www.npmjs.com/package/domutils/v/3.2.2) | 3.2.2 | BSD-2-Clause | Backend |
| [dotenv](https://www.npmjs.com/package/dotenv/v/18.0.10) | 18.0.10 | BSD-2-Clause | Backend |
| [dunder-proto](https://www.npmjs.com/package/dunder-proto/v/1.0.1) | 1.0.1 | MIT | Backend, Frontend (dev) |
| [ee-first](https://www.npmjs.com/package/ee-first/v/1.1.1) | 1.1.1 | MIT | Backend |
| [electron-to-chromium](https://www.npmjs.com/package/electron-to-chromium/v/1.5.494) | 1.5.494 | ISC | Backend, Frontend (dev) |
| [emoji-regex](https://www.npmjs.com/package/emoji-regex/v/9.2.2) | 9.2.2 | MIT | Frontend (dev) |
| [encodeurl](https://www.npmjs.com/package/encodeurl/v/2.0.3) | 2.0.3 | MIT | Backend |
| [encoding-sniffer](https://www.npmjs.com/package/encoding-sniffer/v/0.2.1) | 0.2.1 | MIT | Backend |
| [enhanced-resolve](https://www.npmjs.com/package/enhanced-resolve/v/5.27.0) | 5.27.0 | MIT | Backend, Frontend (dev) |
| [entities](https://www.npmjs.com/package/entities/v/4.5.0) | 4.5.0 | BSD-2-Clause | Backend |
| [entities](https://www.npmjs.com/package/entities/v/6.0.1) | 6.0.1 | BSD-2-Clause | Backend |
| [entities](https://www.npmjs.com/package/entities/v/7.0.1) | 7.0.1 | BSD-2-Clause | Backend |
| [es-abstract](https://www.npmjs.com/package/es-abstract/v/1.24.2) | 1.24.2 | MIT | Frontend (dev) |
| [es-abstract-get](https://www.npmjs.com/package/es-abstract-get/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [es-define-property](https://www.npmjs.com/package/es-define-property/v/1.0.1) | 1.0.1 | MIT | Backend, Frontend (dev) |
| [es-errors](https://www.npmjs.com/package/es-errors/v/1.3.0) | 1.3.0 | MIT | Backend, Frontend (dev) |
| [es-iterator-helpers](https://www.npmjs.com/package/es-iterator-helpers/v/1.4.0) | 1.4.0 | MIT | Frontend (dev) |
| [es-module-lexer](https://www.npmjs.com/package/es-module-lexer/v/2.3.2) | 2.3.2 | MIT | Backend |
| [es-object-atoms](https://www.npmjs.com/package/es-object-atoms/v/1.1.2) | 1.1.2 | MIT | Backend, Frontend (dev) |
| [es-set-tostringtag](https://www.npmjs.com/package/es-set-tostringtag/v/2.1.0) | 2.1.0 | MIT | Frontend (dev) |
| [es-shim-unscopables](https://www.npmjs.com/package/es-shim-unscopables/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [es-to-primitive](https://www.npmjs.com/package/es-to-primitive/v/1.3.4) | 1.3.4 | MIT | Frontend (dev) |
| [esbuild](https://www.npmjs.com/package/esbuild/v/0.28.1) | 0.28.1 | MIT | Backend |
| [esbuild](https://www.npmjs.com/package/esbuild/v/0.28.2) | 0.28.2 | MIT | Backend |
| [escalade](https://www.npmjs.com/package/escalade/v/3.2.0) | 3.2.0 | MIT | Backend, Frontend (dev) |
| [escape-html](https://www.npmjs.com/package/escape-html/v/1.0.3) | 1.0.3 | MIT | Backend |
| [escape-string-regexp](https://www.npmjs.com/package/escape-string-regexp/v/4.0.0) | 4.0.0 | MIT | Frontend (dev) |
| [eslint](https://www.npmjs.com/package/eslint/v/9.39.5) | 9.39.5 | MIT | Frontend (dev) |
| [eslint-config-next](https://www.npmjs.com/package/eslint-config-next/v/16.4.6) | 16.4.6 | MIT | Frontend (dev) |
| [eslint-import-resolver-node](https://www.npmjs.com/package/eslint-import-resolver-node/v/0.3.10) | 0.3.10 | MIT | Frontend (dev) |
| [eslint-import-resolver-typescript](https://www.npmjs.com/package/eslint-import-resolver-typescript/v/3.10.1) | 3.10.1 | ISC | Frontend (dev) |
| [eslint-module-utils](https://www.npmjs.com/package/eslint-module-utils/v/2.14.0) | 2.14.0 | MIT | Frontend (dev) |
| [eslint-plugin-import](https://www.npmjs.com/package/eslint-plugin-import/v/2.32.0) | 2.32.0 | MIT | Frontend (dev) |
| [eslint-plugin-jsx-a11y](https://www.npmjs.com/package/eslint-plugin-jsx-a11y/v/6.10.2) | 6.10.2 | MIT | Frontend (dev) |
| [eslint-plugin-react](https://www.npmjs.com/package/eslint-plugin-react/v/7.37.5) | 7.37.5 | MIT | Frontend (dev) |
| [eslint-plugin-react-hooks](https://www.npmjs.com/package/eslint-plugin-react-hooks/v/7.1.1) | 7.1.1 | MIT | Frontend (dev) |
| [eslint-scope](https://www.npmjs.com/package/eslint-scope/v/5.1.1) | 5.1.1 | BSD-2-Clause | Backend |
| [eslint-scope](https://www.npmjs.com/package/eslint-scope/v/8.4.0) | 8.4.0 | BSD-2-Clause | Frontend (dev) |
| [eslint-visitor-keys](https://www.npmjs.com/package/eslint-visitor-keys/v/3.4.3) | 3.4.3 | Apache-2.0 | Frontend (dev) |
| [eslint-visitor-keys](https://www.npmjs.com/package/eslint-visitor-keys/v/4.2.1) | 4.2.1 | Apache-2.0 | Frontend (dev) |
| [eslint-visitor-keys](https://www.npmjs.com/package/eslint-visitor-keys/v/5.0.1) | 5.0.1 | Apache-2.0 | Frontend (dev) |
| [espree](https://www.npmjs.com/package/espree/v/10.4.0) | 10.4.0 | BSD-2-Clause | Frontend (dev) |
| [esprima](https://www.npmjs.com/package/esprima/v/4.0.1) | 4.0.1 | BSD-2-Clause | Backend |
| [esquery](https://www.npmjs.com/package/esquery/v/1.7.0) | 1.7.0 | BSD-3-Clause | Frontend (dev) |
| [esrecurse](https://www.npmjs.com/package/esrecurse/v/4.3.0) | 4.3.0 | BSD-2-Clause | Backend, Frontend (dev) |
| [estraverse](https://www.npmjs.com/package/estraverse/v/4.3.0) | 4.3.0 | BSD-2-Clause | Backend |
| [estraverse](https://www.npmjs.com/package/estraverse/v/5.3.0) | 5.3.0 | BSD-2-Clause | Backend, Frontend (dev) |
| [esutils](https://www.npmjs.com/package/esutils/v/2.0.3) | 2.0.3 | BSD-2-Clause | Frontend (dev) |
| [etag](https://www.npmjs.com/package/etag/v/1.8.1) | 1.8.1 | MIT | Backend |
| [events](https://www.npmjs.com/package/events/v/3.3.0) | 3.3.0 | MIT | Backend |
| [execa](https://www.npmjs.com/package/execa/v/5.1.1) | 5.1.1 | MIT | Backend |
| [express](https://www.npmjs.com/package/express/v/5.3.0) | 5.3.0 | MIT | Backend |
| [fast-deep-equal](https://www.npmjs.com/package/fast-deep-equal/v/3.1.3) | 3.1.3 | MIT | Backend, Frontend (dev) |
| [fast-glob](https://www.npmjs.com/package/fast-glob/v/3.3.1) | 3.3.1 | MIT | Frontend (dev) |
| [fast-json-stable-stringify](https://www.npmjs.com/package/fast-json-stable-stringify/v/2.1.0) | 2.1.0 | MIT | Frontend (dev) |
| [fast-levenshtein](https://www.npmjs.com/package/fast-levenshtein/v/2.0.6) | 2.0.6 | MIT | Frontend (dev) |
| [fast-uri](https://www.npmjs.com/package/fast-uri/v/3.1.9) | 3.1.9 | BSD-3-Clause | Backend |
| [fastq](https://www.npmjs.com/package/fastq/v/1.20.3) | 1.20.3 | ISC | Frontend (dev) |
| [fdir](https://www.npmjs.com/package/fdir/v/6.5.0) | 6.5.0 | MIT | Frontend (dev) |
| [fflate](https://www.npmjs.com/package/fflate/v/0.8.3) | 0.8.3 | MIT | Backend (dev) |
| [file-entry-cache](https://www.npmjs.com/package/file-entry-cache/v/8.0.0) | 8.0.0 | MIT | Frontend (dev) |
| [fill-range](https://www.npmjs.com/package/fill-range/v/7.1.1) | 7.1.1 | MIT | Frontend (dev) |
| [finalhandler](https://www.npmjs.com/package/finalhandler/v/2.1.1) | 2.1.1 | MIT | Backend |
| [find-up](https://www.npmjs.com/package/find-up/v/5.0.0) | 5.0.0 | MIT | Frontend (dev) |
| [flat-cache](https://www.npmjs.com/package/flat-cache/v/4.0.1) | 4.0.1 | MIT | Frontend (dev) |
| [flatted](https://www.npmjs.com/package/flatted/v/3.4.4) | 3.4.4 | ISC | Frontend (dev) |
| [for-each](https://www.npmjs.com/package/for-each/v/0.3.5) | 0.3.5 | MIT | Frontend (dev) |
| [forwarded](https://www.npmjs.com/package/forwarded/v/0.2.0) | 0.2.0 | MIT | Backend |
| [framework-utils](https://www.npmjs.com/package/framework-utils/v/1.1.0) | 1.1.0 | MIT | Frontend |
| [fresh](https://www.npmjs.com/package/fresh/v/2.0.0) | 2.0.0 | MIT | Backend |
| [fs-monkey](https://www.npmjs.com/package/fs-monkey/v/1.0.3) | 1.0.3 | Unlicense | Backend |
| [fsevents](https://www.npmjs.com/package/fsevents/v/2.3.3) | 2.3.3 | MIT | Backend (lock only) |
| [function-bind](https://www.npmjs.com/package/function-bind/v/1.1.2) | 1.1.2 | MIT | Backend, Frontend (dev) |
| [function.prototype.name](https://www.npmjs.com/package/function.prototype.name/v/1.2.0) | 1.2.0 | MIT | Frontend (dev) |
| [functions-have-names](https://www.npmjs.com/package/functions-have-names/v/1.2.3) | 1.2.3 | MIT | Frontend (dev) |
| [generate-function](https://www.npmjs.com/package/generate-function/v/2.3.1) | 2.3.1 | MIT | Backend |
| [generator-function](https://www.npmjs.com/package/generator-function/v/2.0.1) | 2.0.1 | MIT | Frontend (dev) |
| [gensync](https://www.npmjs.com/package/gensync/v/1.0.0-beta.2) | 1.0.0-beta.2 | MIT | Frontend (dev) |
| [get-intrinsic](https://www.npmjs.com/package/get-intrinsic/v/1.3.0) | 1.3.0 | MIT | Backend, Frontend (dev) |
| [get-proto](https://www.npmjs.com/package/get-proto/v/1.0.1) | 1.0.1 | MIT | Backend, Frontend (dev) |
| [get-stream](https://www.npmjs.com/package/get-stream/v/6.0.1) | 6.0.1 | MIT | Backend |
| [get-symbol-description](https://www.npmjs.com/package/get-symbol-description/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [get-tsconfig](https://www.npmjs.com/package/get-tsconfig/v/4.14.3) | 4.14.3 | MIT | Frontend (dev) |
| [glob-parent](https://www.npmjs.com/package/glob-parent/v/5.1.2) | 5.1.2 | ISC | Frontend (dev) |
| [glob-parent](https://www.npmjs.com/package/glob-parent/v/6.0.2) | 6.0.2 | ISC | Frontend (dev) |
| [glob-to-regexp](https://www.npmjs.com/package/glob-to-regexp/v/0.4.1) | 0.4.1 | BSD-2-Clause | Backend |
| [globals](https://www.npmjs.com/package/globals/v/14.0.0) | 14.0.0 | MIT | Frontend (dev) |
| [globals](https://www.npmjs.com/package/globals/v/16.4.0) | 16.4.0 | MIT | Frontend (dev) |
| [globalthis](https://www.npmjs.com/package/globalthis/v/1.0.4) | 1.0.4 | MIT | Frontend (dev) |
| [gopd](https://www.npmjs.com/package/gopd/v/1.2.0) | 1.2.0 | MIT | Backend, Frontend (dev) |
| [graceful-fs](https://www.npmjs.com/package/graceful-fs/v/4.2.12) | 4.2.12 | BlueOak-1.0.0 | Backend, Frontend (dev) |
| [hachure-fill](https://www.npmjs.com/package/hachure-fill/v/0.5.2) | 0.5.2 | MIT | Backend |
| [has-bigints](https://www.npmjs.com/package/has-bigints/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [has-flag](https://www.npmjs.com/package/has-flag/v/4.0.0) | 4.0.0 | MIT | Backend, Frontend (dev) |
| [has-property-descriptors](https://www.npmjs.com/package/has-property-descriptors/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [has-proto](https://www.npmjs.com/package/has-proto/v/1.2.0) | 1.2.0 | MIT | Frontend (dev) |
| [has-symbols](https://www.npmjs.com/package/has-symbols/v/1.1.0) | 1.1.0 | MIT | Backend, Frontend (dev) |
| [has-tostringtag](https://www.npmjs.com/package/has-tostringtag/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [hasown](https://www.npmjs.com/package/hasown/v/2.0.4) | 2.0.4 | MIT | Backend, Frontend (dev) |
| [hermes-estree](https://www.npmjs.com/package/hermes-estree/v/0.25.1) | 0.25.1 | MIT | Frontend (dev) |
| [hermes-parser](https://www.npmjs.com/package/hermes-parser/v/0.25.1) | 0.25.1 | MIT | Frontend (dev) |
| [htmlparser2](https://www.npmjs.com/package/htmlparser2/v/10.1.0) | 10.1.0 | MIT | Backend |
| [http-errors](https://www.npmjs.com/package/http-errors/v/2.0.1) | 2.0.1 | MIT | Backend |
| [human-signals](https://www.npmjs.com/package/human-signals/v/2.1.0) | 2.1.0 | Apache-2.0 | Backend |
| [iconv-lite](https://www.npmjs.com/package/iconv-lite/v/0.6.3) | 0.6.3 | MIT | Backend |
| [iconv-lite](https://www.npmjs.com/package/iconv-lite/v/0.7.3) | 0.7.3 | MIT | Backend |
| [icss-utils](https://www.npmjs.com/package/icss-utils/v/5.1.0) | 5.1.0 | ISC | Backend |
| [ignore](https://www.npmjs.com/package/ignore/v/5.3.2) | 5.3.2 | MIT | Frontend (dev) |
| [ignore](https://www.npmjs.com/package/ignore/v/7.0.17) | 7.0.17 | MIT | Frontend (dev) |
| [import-fresh](https://www.npmjs.com/package/import-fresh/v/3.3.1) | 3.3.1 | MIT | Frontend (dev) |
| [imurmurhash](https://www.npmjs.com/package/imurmurhash/v/0.1.4) | 0.1.4 | MIT | Frontend (dev) |
| [inherits](https://www.npmjs.com/package/inherits/v/2.0.4) | 2.0.4 | ISC | Backend |
| [interactjs](https://www.npmjs.com/package/interactjs/v/1.10.29) | 1.10.29 | MIT | Frontend |
| [internal-slot](https://www.npmjs.com/package/internal-slot/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [ipaddr.js](https://www.npmjs.com/package/ipaddr.js/v/1.9.1) | 1.9.1 | MIT | Backend |
| [ipaddr.js](https://www.npmjs.com/package/ipaddr.js/v/2.5.0) | 2.5.0 | MIT | Backend |
| [is-array-buffer](https://www.npmjs.com/package/is-array-buffer/v/3.0.5) | 3.0.5 | MIT | Frontend (dev) |
| [is-async-function](https://www.npmjs.com/package/is-async-function/v/2.1.1) | 2.1.1 | MIT | Frontend (dev) |
| [is-bigint](https://www.npmjs.com/package/is-bigint/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [is-boolean-object](https://www.npmjs.com/package/is-boolean-object/v/1.2.2) | 1.2.2 | MIT | Frontend (dev) |
| [is-bun-module](https://www.npmjs.com/package/is-bun-module/v/2.0.0) | 2.0.0 | MIT | Frontend (dev) |
| [is-callable](https://www.npmjs.com/package/is-callable/v/1.2.7) | 1.2.7 | MIT | Frontend (dev) |
| [is-core-module](https://www.npmjs.com/package/is-core-module/v/2.18.0) | 2.18.0 | MIT | Frontend (dev) |
| [is-data-view](https://www.npmjs.com/package/is-data-view/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [is-date-object](https://www.npmjs.com/package/is-date-object/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [is-docker](https://www.npmjs.com/package/is-docker/v/2.2.1) | 2.2.1 | MIT | Backend |
| [is-document.all](https://www.npmjs.com/package/is-document.all/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [is-extglob](https://www.npmjs.com/package/is-extglob/v/2.1.1) | 2.1.1 | MIT | Frontend (dev) |
| [is-finalizationregistry](https://www.npmjs.com/package/is-finalizationregistry/v/1.1.1) | 1.1.1 | MIT | Frontend (dev) |
| [is-generator-function](https://www.npmjs.com/package/is-generator-function/v/1.1.2) | 1.1.2 | MIT | Frontend (dev) |
| [is-glob](https://www.npmjs.com/package/is-glob/v/4.0.3) | 4.0.3 | MIT | Frontend (dev) |
| [is-map](https://www.npmjs.com/package/is-map/v/2.0.3) | 2.0.3 | MIT | Frontend (dev) |
| [is-negative-zero](https://www.npmjs.com/package/is-negative-zero/v/2.0.3) | 2.0.3 | MIT | Frontend (dev) |
| [is-number](https://www.npmjs.com/package/is-number/v/7.0.0) | 7.0.0 | MIT | Frontend (dev) |
| [is-number-object](https://www.npmjs.com/package/is-number-object/v/1.1.1) | 1.1.1 | MIT | Frontend (dev) |
| [is-promise](https://www.npmjs.com/package/is-promise/v/4.0.0) | 4.0.0 | MIT | Backend |
| [is-property](https://www.npmjs.com/package/is-property/v/1.0.2) | 1.0.2 | MIT | Backend |
| [is-regex](https://www.npmjs.com/package/is-regex/v/1.2.1) | 1.2.1 | MIT | Frontend (dev) |
| [is-set](https://www.npmjs.com/package/is-set/v/2.0.3) | 2.0.3 | MIT | Frontend (dev) |
| [is-shared-array-buffer](https://www.npmjs.com/package/is-shared-array-buffer/v/1.0.4) | 1.0.4 | MIT | Frontend (dev) |
| [is-stream](https://www.npmjs.com/package/is-stream/v/2.0.1) | 2.0.1 | MIT | Backend |
| [is-string](https://www.npmjs.com/package/is-string/v/1.1.1) | 1.1.1 | MIT | Frontend (dev) |
| [is-symbol](https://www.npmjs.com/package/is-symbol/v/1.1.1) | 1.1.1 | MIT | Frontend (dev) |
| [is-typed-array](https://www.npmjs.com/package/is-typed-array/v/1.1.15) | 1.1.15 | MIT | Frontend (dev) |
| [is-weakmap](https://www.npmjs.com/package/is-weakmap/v/2.0.2) | 2.0.2 | MIT | Frontend (dev) |
| [is-weakref](https://www.npmjs.com/package/is-weakref/v/1.1.1) | 1.1.1 | MIT | Frontend (dev) |
| [is-weakset](https://www.npmjs.com/package/is-weakset/v/2.0.4) | 2.0.4 | MIT | Frontend (dev) |
| [is-wsl](https://www.npmjs.com/package/is-wsl/v/2.2.0) | 2.2.0 | MIT | Backend |
| [isarray](https://www.npmjs.com/package/isarray/v/2.0.5) | 2.0.5 | MIT | Frontend (dev) |
| [isexe](https://www.npmjs.com/package/isexe/v/2.0.0) | 2.0.0 | ISC | Backend, Frontend (dev) |
| [iterator.prototype](https://www.npmjs.com/package/iterator.prototype/v/1.1.5) | 1.1.5 | MIT | Frontend (dev) |
| [jest-worker](https://www.npmjs.com/package/jest-worker/v/27.5.1) | 27.5.1 | MIT | Backend |
| [jiti](https://www.npmjs.com/package/jiti/v/2.7.0) | 2.7.0 | MIT | Frontend (dev) |
| [js-tokens](https://www.npmjs.com/package/js-tokens/v/4.0.0) | 4.0.0 | MIT | Frontend |
| [js-yaml](https://www.npmjs.com/package/js-yaml/v/4.3.2) | 4.3.2 | MIT | Frontend (dev) |
| [jsesc](https://www.npmjs.com/package/jsesc/v/3.1.0) | 3.1.0 | MIT | Frontend (dev) |
| [json-buffer](https://www.npmjs.com/package/json-buffer/v/3.0.1) | 3.0.1 | MIT | Frontend (dev) |
| [json-parse-even-better-errors](https://www.npmjs.com/package/json-parse-even-better-errors/v/2.3.1) | 2.3.1 | MIT | Backend |
| [json-schema-traverse](https://www.npmjs.com/package/json-schema-traverse/v/0.4.1) | 0.4.1 | MIT | Frontend (dev) |
| [json-schema-traverse](https://www.npmjs.com/package/json-schema-traverse/v/1.0.0) | 1.0.0 | MIT | Backend |
| [json-stable-stringify-without-jsonify](https://www.npmjs.com/package/json-stable-stringify-without-jsonify/v/1.0.1) | 1.0.1 | MIT | Frontend (dev) |
| [json5](https://www.npmjs.com/package/json5/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [json5](https://www.npmjs.com/package/json5/v/2.2.3) | 2.2.3 | MIT | Frontend (dev) |
| [jsx-ast-utils](https://www.npmjs.com/package/jsx-ast-utils/v/3.3.5) | 3.3.5 | MIT | Frontend (dev) |
| [keyv](https://www.npmjs.com/package/keyv/v/4.5.4) | 4.5.4 | MIT | Frontend (dev) |
| [language-subtag-registry](https://www.npmjs.com/package/language-subtag-registry/v/0.3.23) | 0.3.23 | CC0-1.0 | Frontend (dev) |
| [language-tags](https://www.npmjs.com/package/language-tags/v/1.0.9) | 1.0.9 | MIT | Frontend (dev) |
| [levn](https://www.npmjs.com/package/levn/v/0.4.1) | 0.4.1 | MIT | Frontend (dev) |
| [lightningcss](https://www.npmjs.com/package/lightningcss/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) |
| [lightningcss-android-arm64](https://www.npmjs.com/package/lightningcss-android-arm64/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-darwin-arm64](https://www.npmjs.com/package/lightningcss-darwin-arm64/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-darwin-x64](https://www.npmjs.com/package/lightningcss-darwin-x64/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-freebsd-x64](https://www.npmjs.com/package/lightningcss-freebsd-x64/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-linux-arm-gnueabihf](https://www.npmjs.com/package/lightningcss-linux-arm-gnueabihf/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-linux-arm64-gnu](https://www.npmjs.com/package/lightningcss-linux-arm64-gnu/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-linux-arm64-musl](https://www.npmjs.com/package/lightningcss-linux-arm64-musl/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-linux-x64-gnu](https://www.npmjs.com/package/lightningcss-linux-x64-gnu/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-linux-x64-musl](https://www.npmjs.com/package/lightningcss-linux-x64-musl/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-win32-arm64-msvc](https://www.npmjs.com/package/lightningcss-win32-arm64-msvc/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) (lock only) |
| [lightningcss-win32-x64-msvc](https://www.npmjs.com/package/lightningcss-win32-x64-msvc/v/1.32.0) | 1.32.0 | MPL-2.0 | Frontend (dev) |
| [loader-runner](https://www.npmjs.com/package/loader-runner/v/4.3.2) | 4.3.2 | MIT | Backend |
| [locate-path](https://www.npmjs.com/package/locate-path/v/6.0.0) | 6.0.0 | MIT | Frontend (dev) |
| [lodash.merge](https://www.npmjs.com/package/lodash.merge/v/4.6.2) | 4.6.2 | MIT | Frontend (dev) |
| [long](https://www.npmjs.com/package/long/v/5.3.2) | 5.3.2 | Apache-2.0 | Backend |
| [loose-envify](https://www.npmjs.com/package/loose-envify/v/1.4.0) | 1.4.0 | MIT | Frontend |
| [lru-cache](https://www.npmjs.com/package/lru-cache/v/5.1.1) | 5.1.1 | ISC | Frontend (dev) |
| [lru-cache](https://www.npmjs.com/package/lru-cache/v/6.0.0) | 6.0.0 | ISC | Backend |
| [lru.min](https://www.npmjs.com/package/lru.min/v/1.1.5) | 1.1.5 | MIT | Backend |
| [lucide-react](https://www.npmjs.com/package/lucide-react/v/1.80.0) | 1.80.0 | ISC + MIT (Feather icons) | Frontend |
| [magic-string](https://www.npmjs.com/package/magic-string/v/0.30.21) | 0.30.21 | MIT | Frontend (dev) |
| [math-intrinsics](https://www.npmjs.com/package/math-intrinsics/v/1.1.0) | 1.1.0 | MIT | Backend, Frontend (dev) |
| [media-typer](https://www.npmjs.com/package/media-typer/v/0.3.0) | 0.3.0 | MIT | Backend |
| [media-typer](https://www.npmjs.com/package/media-typer/v/1.1.1) | 1.1.1 | MIT | Backend |
| [mediabunny](https://www.npmjs.com/package/mediabunny/v/1.66.0) | 1.66.0 | MPL-2.0 | Backend |
| [memfs](https://www.npmjs.com/package/memfs/v/3.4.3) | 3.4.3 | Unlicense | Backend |
| [merge-descriptors](https://www.npmjs.com/package/merge-descriptors/v/2.0.0) | 2.0.0 | MIT | Backend |
| [merge-stream](https://www.npmjs.com/package/merge-stream/v/2.0.0) | 2.0.0 | MIT | Backend |
| [merge2](https://www.npmjs.com/package/merge2/v/1.4.1) | 1.4.1 | MIT | Frontend (dev) |
| [meshoptimizer](https://www.npmjs.com/package/meshoptimizer/v/1.1.1) | 1.1.1 | MIT | Backend (dev) |
| [micromatch](https://www.npmjs.com/package/micromatch/v/4.0.8) | 4.0.8 | MIT | Frontend (dev) |
| [mime-db](https://www.npmjs.com/package/mime-db/v/1.52.0) | 1.52.0 | MIT | Backend |
| [mime-db](https://www.npmjs.com/package/mime-db/v/1.54.0) | 1.54.0 | MIT | Backend |
| [mime-types](https://www.npmjs.com/package/mime-types/v/2.1.35) | 2.1.35 | MIT | Backend |
| [mime-types](https://www.npmjs.com/package/mime-types/v/3.0.2) | 3.0.2 | MIT | Backend |
| [mimic-fn](https://www.npmjs.com/package/mimic-fn/v/2.1.0) | 2.1.0 | MIT | Backend |
| [minimatch](https://www.npmjs.com/package/minimatch/v/11.0.9) | 11.0.9 | BlueOak-1.0.0 | Frontend (dev) |
| [minimatch](https://www.npmjs.com/package/minimatch/v/3.1.5) | 3.1.5 | ISC | Frontend (dev) |
| [minimist](https://www.npmjs.com/package/minimist/v/1.2.8) | 1.2.8 | MIT | Frontend (dev) |
| [ms](https://www.npmjs.com/package/ms/v/2.1.3) | 2.1.3 | MIT | Backend, Frontend (dev) |
| [multer](https://www.npmjs.com/package/multer/v/2.5.0) | 2.5.0 | MIT | Backend |
| [mysql2](https://www.npmjs.com/package/mysql2/v/3.24.6) | 3.24.6 | MIT | Backend |
| [named-placeholders](https://www.npmjs.com/package/named-placeholders/v/1.1.6) | 1.1.6 | MIT | Backend |
| [nan](https://www.npmjs.com/package/nan/v/2.30.0) | 2.30.0 | MIT | Backend |
| [nanoid](https://www.npmjs.com/package/nanoid/v/3.3.20) | 3.3.20 | MIT | Backend, Frontend |
| [napi-postinstall](https://www.npmjs.com/package/napi-postinstall/v/0.3.8) | 0.3.8 | MIT | Frontend (dev) |
| [natural-compare](https://www.npmjs.com/package/natural-compare/v/1.4.0) | 1.4.0 | MIT | Frontend (dev) |
| [negotiator](https://www.npmjs.com/package/negotiator/v/1.1.0) | 1.1.0 | MIT | Backend |
| [neo-async](https://www.npmjs.com/package/neo-async/v/2.6.2) | 2.6.2 | MIT | Backend |
| [next](https://www.npmjs.com/package/next/v/16.4.6) | 16.4.6 | MIT | Frontend |
| [node-exports-info](https://www.npmjs.com/package/node-exports-info/v/1.6.2) | 1.6.2 | MIT | Frontend (dev) |
| [node-releases](https://www.npmjs.com/package/node-releases/v/2.0.65) | 2.0.65 | MIT | Frontend (dev) |
| [node-releases](https://www.npmjs.com/package/node-releases/v/2.0.66) | 2.0.66 | MIT | Backend |
| [npm-run-path](https://www.npmjs.com/package/npm-run-path/v/4.0.1) | 4.0.1 | MIT | Backend |
| [nth-check](https://www.npmjs.com/package/nth-check/v/2.1.1) | 2.1.1 | BSD-2-Clause | Backend |
| [object-assign](https://www.npmjs.com/package/object-assign/v/4.1.1) | 4.1.1 | MIT | Frontend |
| [object-inspect](https://www.npmjs.com/package/object-inspect/v/1.14.0) | 1.14.0 | MIT | Backend, Frontend (dev) |
| [object-keys](https://www.npmjs.com/package/object-keys/v/1.1.1) | 1.1.1 | MIT | Frontend (dev) |
| [object.assign](https://www.npmjs.com/package/object.assign/v/4.1.7) | 4.1.7 | MIT | Frontend (dev) |
| [object.entries](https://www.npmjs.com/package/object.entries/v/1.1.9) | 1.1.9 | MIT | Frontend (dev) |
| [object.fromentries](https://www.npmjs.com/package/object.fromentries/v/2.0.8) | 2.0.8 | MIT | Frontend (dev) |
| [object.groupby](https://www.npmjs.com/package/object.groupby/v/1.0.3) | 1.0.3 | MIT | Frontend (dev) |
| [object.values](https://www.npmjs.com/package/object.values/v/1.2.1) | 1.2.1 | MIT | Frontend (dev) |
| [on-finished](https://www.npmjs.com/package/on-finished/v/2.4.2) | 2.4.2 | MIT | Backend |
| [once](https://www.npmjs.com/package/once/v/1.4.0) | 1.4.0 | ISC | Backend |
| [onetime](https://www.npmjs.com/package/onetime/v/5.1.2) | 5.1.2 | MIT | Backend |
| [open](https://www.npmjs.com/package/open/v/8.4.2) | 8.4.2 | MIT | Backend |
| [optionator](https://www.npmjs.com/package/optionator/v/0.9.4) | 0.9.4 | MIT | Frontend (dev) |
| [own-keys](https://www.npmjs.com/package/own-keys/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [p-limit](https://www.npmjs.com/package/p-limit/v/3.1.0) | 3.1.0 | MIT | Frontend (dev) |
| [p-locate](https://www.npmjs.com/package/p-locate/v/5.0.0) | 5.0.0 | MIT | Frontend (dev) |
| [parent-module](https://www.npmjs.com/package/parent-module/v/1.0.1) | 1.0.1 | MIT | Frontend (dev) |
| [parse5](https://www.npmjs.com/package/parse5/v/7.3.0) | 7.3.0 | MIT | Backend |
| [parse5-htmlparser2-tree-adapter](https://www.npmjs.com/package/parse5-htmlparser2-tree-adapter/v/7.1.0) | 7.1.0 | MIT | Backend |
| [parse5-parser-stream](https://www.npmjs.com/package/parse5-parser-stream/v/7.1.2) | 7.1.2 | MIT | Backend |
| [parseurl](https://www.npmjs.com/package/parseurl/v/1.3.3) | 1.3.3 | MIT | Backend |
| [path-data-parser](https://www.npmjs.com/package/path-data-parser/v/0.1.0) | 0.1.0 | MIT | Backend |
| [path-exists](https://www.npmjs.com/package/path-exists/v/4.0.0) | 4.0.0 | MIT | Frontend (dev) |
| [path-key](https://www.npmjs.com/package/path-key/v/3.1.1) | 3.1.1 | MIT | Backend, Frontend (dev) |
| [path-parse](https://www.npmjs.com/package/path-parse/v/1.0.7) | 1.0.7 | MIT | Frontend (dev) |
| [path-to-regexp](https://www.npmjs.com/package/path-to-regexp/v/8.4.2) | 8.4.2 | MIT | Backend |
| [picocolors](https://www.npmjs.com/package/picocolors/v/1.1.1) | 1.1.1 | ISC | Backend, Frontend |
| [picomatch](https://www.npmjs.com/package/picomatch/v/2.3.2) | 2.3.2 | MIT | Frontend (dev) |
| [picomatch](https://www.npmjs.com/package/picomatch/v/4.0.7) | 4.0.7 | MIT | Frontend (dev) |
| [playwright](https://www.npmjs.com/package/playwright/v/1.65.1) | 1.65.1 | Apache-2.0 | Frontend |
| [playwright-core](https://www.npmjs.com/package/playwright-core/v/1.65.1) | 1.65.1 | Apache-2.0 | Backend, Frontend |
| [points-on-curve](https://www.npmjs.com/package/points-on-curve/v/0.2.0) | 0.2.0 | MIT | Backend |
| [points-on-path](https://www.npmjs.com/package/points-on-path/v/0.2.1) | 0.2.1 | MIT | Backend |
| [possible-typed-array-names](https://www.npmjs.com/package/possible-typed-array-names/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [postcss](https://www.npmjs.com/package/postcss/v/8.5.23) | 8.5.23 | MIT | Frontend |
| [postcss](https://www.npmjs.com/package/postcss/v/8.5.33) | 8.5.33 | MIT | Backend |
| [postcss-modules-extract-imports](https://www.npmjs.com/package/postcss-modules-extract-imports/v/3.1.0) | 3.1.0 | ISC | Backend |
| [postcss-modules-local-by-default](https://www.npmjs.com/package/postcss-modules-local-by-default/v/4.2.0) | 4.2.0 | MIT | Backend |
| [postcss-modules-scope](https://www.npmjs.com/package/postcss-modules-scope/v/3.2.1) | 3.2.1 | ISC | Backend |
| [postcss-modules-values](https://www.npmjs.com/package/postcss-modules-values/v/4.0.0) | 4.0.0 | ISC | Backend |
| [postcss-selector-parser](https://www.npmjs.com/package/postcss-selector-parser/v/7.2.1) | 7.2.1 | MIT | Backend |
| [postcss-value-parser](https://www.npmjs.com/package/postcss-value-parser/v/4.2.0) | 4.2.0 | MIT | Backend |
| [prelude-ls](https://www.npmjs.com/package/prelude-ls/v/1.2.1) | 1.2.1 | MIT | Frontend (dev) |
| [prismjs](https://www.npmjs.com/package/prismjs/v/1.30.0) | 1.30.0 | MIT | Backend |
| [prop-types](https://www.npmjs.com/package/prop-types/v/15.8.1) | 15.8.1 | MIT | Frontend |
| [proxy-addr](https://www.npmjs.com/package/proxy-addr/v/2.0.8) | 2.0.8 | MIT | Backend |
| [punycode](https://www.npmjs.com/package/punycode/v/2.3.1) | 2.3.1 | MIT | Frontend (dev) |
| [qs](https://www.npmjs.com/package/qs/v/6.17.1) | 6.17.1 | BSD-3-Clause | Backend |
| [queue-microtask](https://www.npmjs.com/package/queue-microtask/v/1.2.3) | 1.2.3 | MIT | Frontend (dev) |
| [quickjs-emscripten](https://www.npmjs.com/package/quickjs-emscripten/v/0.32.0) | 0.32.0 | MIT | Backend |
| [quickjs-emscripten-core](https://www.npmjs.com/package/quickjs-emscripten-core/v/0.32.0) | 0.32.0 | MIT | Backend |
| [range-parser](https://www.npmjs.com/package/range-parser/v/1.3.0) | 1.3.0 | MIT | Backend |
| [raw-body](https://www.npmjs.com/package/raw-body/v/3.0.2) | 3.0.2 | MIT | Backend |
| [react](https://www.npmjs.com/package/react/v/19.2.3) | 19.2.3 | MIT | Backend |
| [react](https://www.npmjs.com/package/react/v/19.3.0) | 19.3.0 | MIT | Frontend |
| [react-dom](https://www.npmjs.com/package/react-dom/v/19.2.3) | 19.2.3 | MIT | Backend |
| [react-dom](https://www.npmjs.com/package/react-dom/v/19.3.0) | 19.3.0 | MIT | Frontend |
| [react-is](https://www.npmjs.com/package/react-is/v/16.13.1) | 16.13.1 | MIT | Frontend |
| [react-lifecycles-compat](https://www.npmjs.com/package/react-lifecycles-compat/v/3.0.4) | 3.0.4 | MIT | Frontend |
| [react-refresh](https://www.npmjs.com/package/react-refresh/v/0.18.0) | 0.18.0 | MIT | Backend |
| [react-virtualized](https://www.npmjs.com/package/react-virtualized/v/9.22.6) | 9.22.6 | MIT | Frontend |
| [recast](https://www.npmjs.com/package/recast/v/0.23.21) | 0.23.21 | MIT | Backend |
| [reflect.getprototypeof](https://www.npmjs.com/package/reflect.getprototypeof/v/1.0.10) | 1.0.10 | MIT | Frontend (dev) |
| [regexp.prototype.flags](https://www.npmjs.com/package/regexp.prototype.flags/v/1.5.4) | 1.5.4 | MIT | Frontend (dev) |
| [remotion](https://www.npmjs.com/package/remotion/v/4.0.547) | 4.0.547 | SEE LICENSE IN LICENSE.md | Backend |
| [require-from-string](https://www.npmjs.com/package/require-from-string/v/2.0.2) | 2.0.2 | MIT | Backend |
| [resolve](https://www.npmjs.com/package/resolve/v/2.0.0-next.7) | 2.0.0-next.7 | MIT | Frontend (dev) |
| [resolve-from](https://www.npmjs.com/package/resolve-from/v/4.0.0) | 4.0.0 | MIT | Frontend (dev) |
| [resolve-pkg-maps](https://www.npmjs.com/package/resolve-pkg-maps/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [reusify](https://www.npmjs.com/package/reusify/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [roughjs](https://www.npmjs.com/package/roughjs/v/4.6.6) | 4.6.6 | MIT | Backend |
| [router](https://www.npmjs.com/package/router/v/2.3.0) | 2.3.0 | MIT | Backend |
| [run-parallel](https://www.npmjs.com/package/run-parallel/v/1.2.0) | 1.2.0 | MIT | Frontend (dev) |
| [safe-array-concat](https://www.npmjs.com/package/safe-array-concat/v/1.1.4) | 1.1.4 | MIT | Frontend (dev) |
| [safe-push-apply](https://www.npmjs.com/package/safe-push-apply/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [safe-regex-test](https://www.npmjs.com/package/safe-regex-test/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [safer-buffer](https://www.npmjs.com/package/safer-buffer/v/2.1.2) | 2.1.2 | MIT | Backend |
| [scheduler](https://www.npmjs.com/package/scheduler/v/0.27.0) | 0.27.0 | MIT | Backend |
| [scheduler](https://www.npmjs.com/package/scheduler/v/0.28.0) | 0.28.0 | MIT | Frontend |
| [schema-utils](https://www.npmjs.com/package/schema-utils/v/4.8.5) | 4.8.5 | MIT | Backend |
| [semver](https://www.npmjs.com/package/semver/v/6.3.2) | 6.3.2 | ISC | Frontend (dev) |
| [semver](https://www.npmjs.com/package/semver/v/7.5.3) | 7.5.3 | ISC | Backend |
| [semver](https://www.npmjs.com/package/semver/v/7.8.6) | 7.8.6 | ISC | Backend, Frontend (dev), Frontend (lock only) |
| [send](https://www.npmjs.com/package/send/v/1.2.1) | 1.2.1 | MIT | Backend |
| [serve-static](https://www.npmjs.com/package/serve-static/v/2.2.1) | 2.2.1 | MIT | Backend |
| [set-function-length](https://www.npmjs.com/package/set-function-length/v/1.2.2) | 1.2.2 | MIT | Frontend (dev) |
| [set-function-name](https://www.npmjs.com/package/set-function-name/v/2.0.2) | 2.0.2 | MIT | Frontend (dev) |
| [set-proto](https://www.npmjs.com/package/set-proto/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [setprototypeof](https://www.npmjs.com/package/setprototypeof/v/1.2.0) | 1.2.0 | ISC | Backend |
| [sharp](https://www.npmjs.com/package/sharp/v/0.35.5) | 0.35.5 | Apache-2.0 | Frontend (lock only) |
| [shebang-command](https://www.npmjs.com/package/shebang-command/v/2.0.0) | 2.0.0 | MIT | Backend, Frontend (dev) |
| [shebang-regex](https://www.npmjs.com/package/shebang-regex/v/3.0.0) | 3.0.0 | MIT | Backend, Frontend (dev) |
| [side-channel](https://www.npmjs.com/package/side-channel/v/1.1.1) | 1.1.1 | MIT | Backend, Frontend (dev) |
| [side-channel-list](https://www.npmjs.com/package/side-channel-list/v/1.0.1) | 1.0.1 | MIT | Backend, Frontend (dev) |
| [side-channel-map](https://www.npmjs.com/package/side-channel-map/v/1.0.1) | 1.0.1 | MIT | Backend, Frontend (dev) |
| [side-channel-weakmap](https://www.npmjs.com/package/side-channel-weakmap/v/1.0.2) | 1.0.2 | MIT | Backend, Frontend (dev) |
| [signal-exit](https://www.npmjs.com/package/signal-exit/v/3.0.7) | 3.0.7 | ISC | Backend |
| [source-map](https://www.npmjs.com/package/source-map/v/0.6.1) | 0.6.1 | BSD-3-Clause | Backend |
| [source-map](https://www.npmjs.com/package/source-map/v/0.8.0) | 0.8.0 | BSD-3-Clause | Backend |
| [source-map-js](https://www.npmjs.com/package/source-map-js/v/1.2.4) | 1.2.4 | BSD-3-Clause | Backend, Frontend |
| [source-map-support](https://www.npmjs.com/package/source-map-support/v/0.5.21) | 0.5.21 | MIT | Backend |
| [sql-escaper](https://www.npmjs.com/package/sql-escaper/v/1.9.1) | 1.9.1 | MIT | Backend |
| [ssh2](https://www.npmjs.com/package/ssh2/v/1.17.0) | 1.17.0 | MIT | Backend |
| [stable-hash](https://www.npmjs.com/package/stable-hash/v/0.0.5) | 0.0.5 | MIT | Frontend (dev) |
| [statuses](https://www.npmjs.com/package/statuses/v/2.0.2) | 2.0.2 | MIT | Backend |
| [stop-iteration-iterator](https://www.npmjs.com/package/stop-iteration-iterator/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [streamsearch](https://www.npmjs.com/package/streamsearch/v/1.1.0) | 1.1.0 | MIT | Backend |
| [string.prototype.includes](https://www.npmjs.com/package/string.prototype.includes/v/2.0.1) | 2.0.1 | MIT | Frontend (dev) |
| [string.prototype.matchall](https://www.npmjs.com/package/string.prototype.matchall/v/4.1.0) | 4.1.0 | MIT | Frontend (dev) |
| [string.prototype.repeat](https://www.npmjs.com/package/string.prototype.repeat/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [string.prototype.trim](https://www.npmjs.com/package/string.prototype.trim/v/1.2.11) | 1.2.11 | MIT | Frontend (dev) |
| [string.prototype.trimend](https://www.npmjs.com/package/string.prototype.trimend/v/1.0.10) | 1.0.10 | MIT | Frontend (dev) |
| [string.prototype.trimstart](https://www.npmjs.com/package/string.prototype.trimstart/v/1.0.8) | 1.0.8 | MIT | Frontend (dev) |
| [strip-bom](https://www.npmjs.com/package/strip-bom/v/3.0.0) | 3.0.0 | MIT | Frontend (dev) |
| [strip-final-newline](https://www.npmjs.com/package/strip-final-newline/v/2.0.0) | 2.0.0 | MIT | Backend |
| [strip-json-comments](https://www.npmjs.com/package/strip-json-comments/v/3.1.1) | 3.1.1 | MIT | Frontend (dev) |
| [style-loader](https://www.npmjs.com/package/style-loader/v/4.0.0) | 4.0.0 | MIT | Backend |
| [styled-jsx](https://www.npmjs.com/package/styled-jsx/v/5.1.6) | 5.1.6 | MIT | Frontend |
| [supports-color](https://www.npmjs.com/package/supports-color/v/7.2.0) | 7.2.0 | MIT | Frontend (dev) |
| [supports-color](https://www.npmjs.com/package/supports-color/v/8.1.1) | 8.1.1 | MIT | Backend |
| [supports-preserve-symlinks-flag](https://www.npmjs.com/package/supports-preserve-symlinks-flag/v/1.0.0) | 1.0.0 | MIT | Frontend (dev) |
| [tailwindcss](https://www.npmjs.com/package/tailwindcss/v/4.3.3) | 4.3.3 | MIT | Frontend (dev) |
| [tapable](https://www.npmjs.com/package/tapable/v/2.3.4) | 2.3.4 | MIT | Backend, Frontend (dev) |
| [terser](https://www.npmjs.com/package/terser/v/5.51.4) | 5.51.4 | BSD-2-Clause | Backend |
| [terser-webpack-plugin](https://www.npmjs.com/package/terser-webpack-plugin/v/5.6.1) | 5.6.1 | MIT | Backend |
| [three](https://www.npmjs.com/package/three/v/0.187.0) | 0.187.0 | MIT | Backend |
| [tiny-invariant](https://www.npmjs.com/package/tiny-invariant/v/1.3.3) | 1.3.3 | MIT | Backend |
| [tinyglobby](https://www.npmjs.com/package/tinyglobby/v/0.2.17) | 0.2.17 | MIT | Frontend (dev) |
| [to-fast-properties](https://www.npmjs.com/package/to-fast-properties/v/2.0.0) | 2.0.0 | MIT | Backend |
| [to-regex-range](https://www.npmjs.com/package/to-regex-range/v/5.0.1) | 5.0.1 | MIT | Frontend (dev) |
| [toidentifier](https://www.npmjs.com/package/toidentifier/v/1.0.1) | 1.0.1 | MIT | Backend |
| [ts-api-utils](https://www.npmjs.com/package/ts-api-utils/v/2.5.0) | 2.5.0 | MIT | Frontend (dev) |
| [tsconfig-paths](https://www.npmjs.com/package/tsconfig-paths/v/3.15.0) | 3.15.0 | MIT | Frontend (dev) |
| [tslib](https://www.npmjs.com/package/tslib/v/2.9.1) | 2.9.1 | 0BSD | Backend, Frontend |
| [tsx](https://www.npmjs.com/package/tsx/v/4.23.15) | 4.23.15 | MIT | Backend |
| [tweetnacl](https://www.npmjs.com/package/tweetnacl/v/0.14.5) | 0.14.5 | Unlicense | Backend |
| [type-check](https://www.npmjs.com/package/type-check/v/0.4.0) | 0.4.0 | MIT | Frontend (dev) |
| [type-is](https://www.npmjs.com/package/type-is/v/1.6.18) | 1.6.18 | MIT | Backend |
| [type-is](https://www.npmjs.com/package/type-is/v/2.1.0) | 2.1.0 | MIT | Backend |
| [typed-array-buffer](https://www.npmjs.com/package/typed-array-buffer/v/1.0.3) | 1.0.3 | MIT | Frontend (dev) |
| [typed-array-byte-length](https://www.npmjs.com/package/typed-array-byte-length/v/1.0.3) | 1.0.3 | MIT | Frontend (dev) |
| [typed-array-byte-offset](https://www.npmjs.com/package/typed-array-byte-offset/v/1.0.5) | 1.0.5 | MIT | Frontend (dev) |
| [typed-array-length](https://www.npmjs.com/package/typed-array-length/v/1.0.8) | 1.0.8 | MIT | Frontend (dev) |
| [typescript](https://www.npmjs.com/package/typescript/v/5.9.3) | 5.9.3 | Apache-2.0 | Backend, Frontend (dev) |
| [typescript-eslint](https://www.npmjs.com/package/typescript-eslint/v/8.74.0) | 8.74.0 | MIT | Frontend (dev) |
| [unbox-primitive](https://www.npmjs.com/package/unbox-primitive/v/1.1.0) | 1.1.0 | MIT | Frontend (dev) |
| [undici](https://www.npmjs.com/package/undici/v/7.30.2) | 7.30.2 | MIT | Backend |
| [undici-types](https://www.npmjs.com/package/undici-types/v/5.26.5) | 5.26.5 | MIT | Backend (dev) |
| [undici-types](https://www.npmjs.com/package/undici-types/v/6.21.0) | 6.21.0 | MIT | Frontend (dev) |
| [undici-types](https://www.npmjs.com/package/undici-types/v/8.9.0) | 8.9.0 | MIT | Backend |
| [unpipe](https://www.npmjs.com/package/unpipe/v/1.0.0) | 1.0.0 | MIT | Backend |
| [unrs-resolver](https://www.npmjs.com/package/unrs-resolver/v/1.13.0) | 1.13.0 | MIT | Frontend (dev) |
| [update-browserslist-db](https://www.npmjs.com/package/update-browserslist-db/v/1.4.0) | 1.4.0 | MIT | Backend, Frontend (dev) |
| [uri-js](https://www.npmjs.com/package/uri-js/v/4.4.1) | 4.4.1 | BSD-2-Clause | Frontend (dev) |
| [util-deprecate](https://www.npmjs.com/package/util-deprecate/v/1.0.2) | 1.0.2 | MIT | Backend |
| [vary](https://www.npmjs.com/package/vary/v/1.1.2) | 1.1.2 | MIT | Backend |
| [watchpack](https://www.npmjs.com/package/watchpack/v/2.6.4) | 2.6.4 | MIT | Backend |
| [webpack](https://www.npmjs.com/package/webpack/v/5.105.0) | 5.105.0 | MIT | Backend |
| [webpack-sources](https://www.npmjs.com/package/webpack-sources/v/3.7.1) | 3.7.1 | MIT | Backend |
| [whatwg-encoding](https://www.npmjs.com/package/whatwg-encoding/v/3.1.1) | 3.1.1 | MIT | Backend |
| [whatwg-mimetype](https://www.npmjs.com/package/whatwg-mimetype/v/4.0.0) | 4.0.0 | MIT | Backend |
| [which](https://www.npmjs.com/package/which/v/2.0.2) | 2.0.2 | ISC | Backend, Frontend (dev) |
| [which-boxed-primitive](https://www.npmjs.com/package/which-boxed-primitive/v/1.1.1) | 1.1.1 | MIT | Frontend (dev) |
| [which-builtin-type](https://www.npmjs.com/package/which-builtin-type/v/1.2.1) | 1.2.1 | MIT | Frontend (dev) |
| [which-collection](https://www.npmjs.com/package/which-collection/v/1.0.2) | 1.0.2 | MIT | Frontend (dev) |
| [which-typed-array](https://www.npmjs.com/package/which-typed-array/v/1.1.24) | 1.1.24 | MIT | Frontend (dev) |
| [word-wrap](https://www.npmjs.com/package/word-wrap/v/1.2.5) | 1.2.5 | MIT | Frontend (dev) |
| [wrappy](https://www.npmjs.com/package/wrappy/v/1.0.2) | 1.0.2 | ISC | Backend |
| [ws](https://www.npmjs.com/package/ws/v/8.21.0) | 8.21.0 | MIT | Backend |
| [yallist](https://www.npmjs.com/package/yallist/v/3.1.1) | 3.1.1 | ISC | Frontend (dev) |
| [yallist](https://www.npmjs.com/package/yallist/v/4.0.0) | 4.0.0 | ISC | Backend |
| [yocto-queue](https://www.npmjs.com/package/yocto-queue/v/0.1.0) | 0.1.0 | MIT | Frontend (dev) |
| [zod](https://www.npmjs.com/package/zod/v/4.6.7) | 4.6.7 | MIT | Backend, Frontend (dev) |
| [zod-validation-error](https://www.npmjs.com/package/zod-validation-error/v/4.0.2) | 4.0.2 | MIT | Frontend (dev) |

## Thành phần đóng sẵn trong Next.js và Playwright

| Thành phần | Giấy phép |
|---|---|
| Next · @babel/core | MIT |
| Next · @babel/runtime | MIT |
| Next · @edge-runtime/cookies | MIT |
| Next · @edge-runtime/ponyfill | MIT |
| Next · @edge-runtime/primitives | MIT |
| Next · @hapi/accept | BSD-3-Clause |
| Next · @mswjs/interceptors | MIT |
| Next · @napi-rs/triples | MIT |
| Next · @next/font | MIT |
| Next · @opentelemetry/api | Apache-2.0 |
| Next · @vercel/blob | Apache-2.0 |
| Next · @vercel/detect-agent | Apache-2.0 |
| Next · @vercel/nft | MIT |
| Next · @vercel/og | MPL-2.0 |
| Next · @vercel/routing-utils | Apache-2.0 |
| Next · acorn | MIT |
| Next · anser | MIT |
| Next · assert | MIT |
| Next · async-retry | MIT |
| Next · async-sema | MIT |
| Next · babel-packages | MIT (Babel upstream) |
| Next · browserify-zlib | MIT |
| Next · browserslist | MIT |
| Next · buffer | MIT |
| Next · busboy | MIT |
| Next · bytes | MIT |
| Next · ci-info | MIT |
| Next · cli-select | MIT |
| Next · client-only | MIT |
| Next · commander | MIT |
| Next · comment-json | MIT |
| Next · compression | MIT |
| Next · conf | MIT |
| Next · constants-browserify | MIT (npm upstream) |
| Next · content-disposition | MIT |
| Next · content-type | MIT |
| Next · cookie | MIT |
| Next · cross-spawn | MIT |
| Next · crypto-browserify | MIT |
| Next · css.escape | MIT |
| Next · data-uri-to-buffer | MIT |
| Next · debug | MIT |
| Next · devalue | MIT |
| Next · domain-browser | MIT |
| Next · edge-runtime | MIT |
| Next · events | MIT |
| Next · fast-jwt | Apache-2.0 |
| Next · find-up | MIT |
| Next · fresh | MIT |
| Next · glob | ISC |
| Next · gzip-size | MIT |
| Next · hash.js | MIT |
| Next · http-proxy-agent | MIT |
| Next · https-browserify | MIT |
| Next · https-proxy-agent | MIT |
| Next · httpxy | MIT |
| Next · icss-utils | ISC |
| Next · ignore-loader | MIT |
| Next · image-size | MIT |
| Next · ipaddr.js | MIT |
| Next · is-animated | MIT |
| Next · is-docker | MIT |
| Next · is-wsl | MIT |
| Next · jest-worker | MIT |
| Next · json5 | MIT |
| Next · loader-runner | MIT |
| Next · loader-utils | MIT |
| Next · lodash.curry | MIT |
| Next · lru-cache | ISC |
| Next · mini-css-extract-plugin | MIT |
| Next · nanoid | MIT |
| Next · native-url | Apache-2.0 |
| Next · neo-async | MIT |
| Next · node-html-parser | MIT |
| Next · ora | MIT |
| Next · os-browserify | MIT |
| Next · p-limit | MIT |
| Next · p-queue | MIT |
| Next · path-browserify | MIT |
| Next · path-to-regexp | MIT |
| Next · picomatch | MIT |
| Next · postcss-flexbugs-fixes | MIT |
| Next · postcss-modules-extract-imports | ISC |
| Next · postcss-modules-local-by-default | MIT |
| Next · postcss-modules-scope | ISC |
| Next · postcss-modules-values | ISC |
| Next · postcss-preset-env | CC0-1.0 |
| Next · postcss-safe-parser | MIT |
| Next · postcss-scss | MIT |
| Next · postcss-value-parser | MIT |
| Next · process | MIT |
| Next · punycode | MIT |
| Next · querystring-es3 | MIT |
| Next · raw-body | MIT |
| Next · react-builtin | MIT |
| Next · react-dom-builtin | MIT |
| Next · react-dom-experimental-builtin | MIT |
| Next · react-experimental-builtin | MIT |
| Next · react-is | MIT |
| Next · react-refresh | MIT |
| Next · react-server-dom-turbopack-builtin | MIT |
| Next · react-server-dom-turbopack-experimental-builtin | MIT |
| Next · react-server-dom-webpack-builtin | MIT |
| Next · react-server-dom-webpack-experimental-builtin | MIT |
| Next · regenerator-runtime | MIT |
| Next · safe-stable-stringify | MIT |
| Next · sass-loader | MIT |
| Next · scheduler-builtin | MIT |
| Next · scheduler-experimental-builtin | MIT |
| Next · schema-utils | MIT |
| Next · semver | ISC |
| Next · send | MIT |
| Next · serve-handler | MIT |
| Next · server-only | MIT |
| Next · setimmediate | MIT |
| Next · shell-quote | MIT |
| Next · source-map | BSD-3-Clause |
| Next · source-map08 | BSD-3-Clause |
| Next · stacktrace-parser | MIT |
| Next · stream-browserify | MIT |
| Next · stream-http | MIT |
| Next · string-hash | CC0-1.0 |
| Next · string_decoder | MIT |
| Next · strip-ansi | MIT |
| Next · superstruct | MIT |
| Next · tar | BlueOak-1.0.0 |
| Next · terser | BSD-2-Clause |
| Next · text-table | MIT |
| Next · timers-browserify | MIT |
| Next · tty-browserify | MIT |
| Next · ua-parser-js | MIT |
| Next · unistore | MIT |
| Next · util | MIT |
| Next · vm-browserify | MIT |
| Next · watchpack | MIT |
| Next · web-vitals | Apache-2.0 |
| Next · webpack | MIT |
| Next · webpack-sources | MIT |
| Next · write-file-atomic | ISC |
| Next · ws | MIT |
| Next · zod | MIT |
| Next · zod-validation-error | MIT |
| Playwright · @hono/node-server@2.1.5 | MIT |
| Playwright · @modelcontextprotocol/sdk@1.32.0 | MIT |
| Playwright · @sec-ant/readable-stream@0.4.1 | MIT |
| Playwright · Emscripten/WebP codec | MIT / University of Illinois (BSD-style), see webp_codec.LICENSE |
| Playwright · agent-base@9.0.0 | MIT |
| Playwright · ajv-formats@3.0.1 | MIT |
| Playwright · ajv@8.20.0 | MIT |
| Playwright · ansi-colors@4.1.3 | MIT |
| Playwright · ansi-regex@5.0.1 | MIT |
| Playwright · balanced-match@4.0.4 | MIT |
| Playwright · brace-expansion@5.0.12 | MIT |
| Playwright · buffer-crc32@1.0.0 | MIT |
| Playwright · buffer-from@1.1.2 | MIT |
| Playwright · bundle-name@4.1.0 | MIT |
| Playwright · bytes@3.1.2 | MIT |
| Playwright · chokidar@4.0.3 | MIT |
| Playwright · colors@1.4.0 | MIT |
| Playwright · commander@15.0.0 | MIT |
| Playwright · content-type@1.0.5 | MIT |
| Playwright · cross-spawn@7.0.6 | MIT |
| Playwright · debug@4.4.3 | MIT |
| Playwright · default-browser-id@5.0.1 | MIT |
| Playwright · default-browser@5.5.0 | MIT |
| Playwright · define-lazy-prop@3.0.0 | MIT |
| Playwright · diff@9.0.0 | BSD-3-Clause |
| Playwright · dotenv@17.4.2 | BSD-2-Clause |
| Playwright · enquirer@2.4.1 | MIT |
| Playwright · eventsource-parser@3.1.0 | MIT |
| Playwright · eventsource@3.0.7 | MIT |
| Playwright · fast-deep-equal@3.1.3 | MIT |
| Playwright · fast-uri@3.1.9 | BSD-2-Clause |
| Playwright · get-east-asian-width@1.6.0 | MIT |
| Playwright · get-stream@9.0.1 | MIT |
| Playwright · graceful-fs@4.2.11 | ISC |
| Playwright · has-flag@4.0.0 | MIT |
| Playwright · hono@4.13.12 | MIT |
| Playwright · https-proxy-agent@9.1.0 | MIT |
| Playwright · ini@7.0.0 | ISC |
| Playwright · ip-address@10.7.2 | MIT |
| Playwright · is-docker@3.0.0 | MIT |
| Playwright · is-in-ssh@1.0.0 | MIT |
| Playwright · is-inside-container@1.0.0 | MIT |
| Playwright · is-stream@4.0.1 | MIT |
| Playwright · is-wsl@3.1.1 | MIT |
| Playwright · isexe@2.0.0 | ISC |
| Playwright · jpeg-js@0.4.4 | BSD-3-Clause |
| Playwright · json-schema-traverse@1.0.0 | MIT |
| Playwright · json5@2.2.3 | MIT |
| Playwright · libwebp | BSD-3-Clause |
| Playwright · mime@4.1.0 | MIT |
| Playwright · minimatch@10.2.5 | BlueOak-1.0.0 |
| Playwright · ms@2.1.3 | MIT |
| Playwright · open@11.0.0 | MIT |
| Playwright · path-key@3.1.1 | MIT |
| Playwright · pend@1.2.0 | MIT |
| Playwright · pkce-challenge@5.0.1 | MIT |
| Playwright · pngjs@7.0.0 | MIT |
| Playwright · powershell-utils@0.1.0 | MIT |
| Playwright · progress@2.0.3 | MIT |
| Playwright · proxy-agent-negotiate@1.1.0 | MIT |
| Playwright · proxy-from-env@2.1.0 | MIT |
| Playwright · readdirp@4.1.2 | MIT |
| Playwright · retry@0.13.1 | MIT |
| Playwright · run-applescript@7.1.0 | MIT |
| Playwright · shebang-command@2.0.0 | MIT |
| Playwright · shebang-regex@3.0.0 | MIT |
| Playwright · signal-exit@4.1.0 | ISC |
| Playwright · smart-buffer@4.2.0 | MIT |
| Playwright · socks-proxy-agent@10.1.0 | MIT |
| Playwright · socks@2.8.9 | MIT |
| Playwright · source-map-support@0.5.21 | MIT |
| Playwright · source-map@0.6.1 | BSD-3-Clause |
| Playwright · strip-ansi@6.0.1 | MIT |
| Playwright · supports-color@7.2.0 | MIT |
| Playwright · which@2.0.2 | ISC |
| Playwright · ws@8.21.0 | MIT |
| Playwright · wsl-utils@0.3.1 | MIT |
| Playwright · yaml@2.9.0 | ISC |
| Playwright · yauzl@3.4.0 | MIT |
| Playwright · yazl@3.3.1 | MIT |
| Playwright · zod-to-json-schema@3.25.2 | ISC |
| Playwright · zod@4.6.7 | MIT |
