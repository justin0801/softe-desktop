# softe-desktop

App **Softe cho Mac và Windows**: một cửa sổ riêng mở https://softe.ai, có biểu tượng, menu và tự cập nhật.
Không có logic nghiệp vụ ở đây: đăng nhập, chat, thanh toán đều là trang web. Backend: repo `softe-be`, `docs/ung-dung-may-tinh.md`.

## Chạy thử trên máy lập trình
```bash
npm install
npm start                                  # mở softe.ai
SOFTE_URL=https://staging.softe.ai SOFTE_API=https://staging-api.softe.ai/v1 npm start   # thử trên staging (chỉ bản chưa đóng gói)
npm test
```

## Bản 1.6.0: bảo mật chặt hơn, logo mới, đọc PDF giống máy chủ
- **Đăng nhập Google và Apple trong app** chạy đúng như bản 1.2.0 (mở trình duyệt của máy, xong quay về app); bản này thêm **bài thử đầu-cuối trên Electron thật** (`npm run smoke`).
  Đã kiểm với máy chủ thật: Google và Apple đều đang bật, và đường đăng nhập chuyển đúng sang Google / Apple. **Chưa ai thử bấm đăng nhập bằng tài khoản thật** trên Mac / Windows.
- **Tự cập nhật chặt hơn:** app chỉ nhận link tải nằm ở trang **Releases của đúng repo này** (đúng số phiên bản máy chủ báo) hoặc ở máy của softe.ai (`softe.ai`, `www.softe.ai`, `api.softe.ai`).
  Link ở nơi khác (ví dụ `downloads.softe.ai`) bị app **bỏ qua, không báo cập nhật**. Vẫn không cài file nếu thiếu hoặc sai SHA-256.
- **Link ra ngoài:** `tel:` chỉ nhận số điện thoại hợp lệ; một trang không thể mở trình duyệt / thư / ứng dụng gọi điện liên tục (tối đa 8 lần mỗi 10 giây); `softe.ai` ở cổng khác không phải trang của app.
- **Tải tệp:** tên tệp an toàn hơn (bỏ ký tự vô hình / đổi chiều chữ, tên thiết bị Windows); tệp có đuôi chạy được bằng một cú bấm đúp (`.exe`, `.msi`, `.bat`, `.lnk`, `.url`, `.app`, `.pkg`...) được đổi thành `<tên>.download`; không bao giờ ghi đè tệp có sẵn.
- **Đọc PDF trên máy** giống máy chủ hơn: từng trang, trang có chữ lấy chữ, trang là ảnh quét thì OCR, ghép đúng thứ tự (nhiều hơn 10 trang cần OCR thì để máy chủ làm cả tệp). Kiểm tra chặt hơn (kích thước, quyền gọi, không rò bộ nhớ, cửa sổ ẩn không có mạng kể cả WebRTC). Vẫn mặc định tắt.
- **Windows:** thông báo (tải xong) và thanh tác vụ hiện đúng tên và biểu tượng Softe. **Menu chuột phải:** từ gạch đỏ có gợi ý chính tả và "Thêm vào từ điển".
- **Logo mới (chữ S)** của softe.ai cho biểu tượng app, nền cửa sổ cài đặt Mac, ảnh bên của trình cài Windows, màn chờ và trang mất mạng.
- **Đã kiểm:** 225 test; bài thử Electron thật (đọc PDF, ô cửa, đăng nhập Google / Apple đầu-cuối) cả trên máy này lẫn trên máy dựng của GitHub; bản đóng gói Linux (cầu chì, đọc PDF từ trong `app.asar`, mở softe.ai thật); **bộ cài Windows và Mac do GitHub dựng** (cầu chì Electron đúng trên `Softe.exe` và `Softe.app`, có đăng ký `softe://`, lời xin camera / micro, đủ tệp mới, logo mới).
  **Chưa thử trên máy thật** (Mac và Windows): cài và mở app, đăng nhập Google / Apple bằng tài khoản thật, camera / micro, tải tệp.

## Bản 1.5.0: camera cho xác minh danh tính (eKYC)
- Trang **Xác minh danh tính** của softe.ai (`/account/ekyc`, bản tiếng Anh `/en/account/ekyc`) chụp giấy tờ (CCCD hoặc hộ chiếu) và khuôn mặt bằng camera của máy.
  App chỉ cho mở camera ở **đúng trang đó** (`src/config.js::allowedMedia`): mọi trang khác của softe.ai, cửa sổ con và khung con không bao giờ mở được hình. Micro vẫn dùng như cũ.
- **Mac:** lần đầu bấm chụp, hệ điều hành hỏi quyền camera (lời giải thích có cả tiếng Việt và tiếng Anh). Lỡ từ chối thì bật lại ở Cài đặt hệ thống > Quyền riêng tư & Bảo mật > Camera > Softe.
  **Windows:** Cài đặt > Quyền riêng tư > Camera phải cho ứng dụng trên máy tính dùng camera.
- Ảnh chụp chỉ nằm trong bộ nhớ của trang cho tới khi gửi đi; app không có mã lưu ảnh ra đĩa.
- **Chưa thử trên máy thật** (Mac và Windows): hộp xin quyền camera của Mac, chọn đúng camera khi máy có nhiều camera, đóng cửa sổ chụp thì đèn camera tắt ngay.

## Bản 1.4.0: tải tệp, nhớ cửa sổ, nhận diện mới
(Đọc PDF ngay trên máy: xem mục "Xử lý tệp trên máy" ở cuối.)
- **Tải tệp về** lưu thẳng vào thư mục Tải xuống (tên an toàn, không ghi đè tệp cũ), có tiến độ trên thanh tác vụ / Dock và thông báo khi xong; bấm thông báo để mở thư mục chứa tệp. App không tự mở tệp tải về.
- **Nhớ cỡ và vị trí cửa sổ** (mở lại đúng chỗ cũ, không bao giờ ngoài màn hình). Menu **Đi tới** có thêm Dự án và Tài khoản (Cmd/Ctrl + 9 và `,`) và **Quay lại / Tiến tới** (`Alt + ← / →`, Mac `Cmd + [ / ]`; chỉ tới trang softe.ai).
- **Nhận diện mới:** biểu tượng mới (lúc đó là hoa năm cánh như web; từ 1.6.0 là logo chữ S, nền cực quang, viền kính), biểu tượng Mac có lề kiểu Big Sur, nền cửa sổ cài đặt Mac, ảnh bên của trình cài Windows, hộp "Giới thiệu" ghi đúng tên công ty,
  màn chờ và trang mất mạng dùng phông Be Vietnam Pro, nền cực quang và thẻ kính mờ. Màu ở `src/brand.js` (cùng số với web). Dựng lại biểu tượng và ảnh cài đặt: `npm run brand` (cần Playwright và Pillow).

## Màn chờ và trang mất mạng (Mochi)
App có hai trang riêng, là tệp tĩnh trong `src/pages/`, có Mochi (bạn đồng hành nhỏ của softe.ai, không phải logo, không phải trợ lý AI):
- **Màn chờ** (`splash.html`): hiện ngay lúc mở app, trước khi softe.ai về. Mochi đang tải và dòng "Đang mở Softe…". Trang web thật vào là màn chờ biến mất.
  Màn chờ tải xong lần nào là app gọi softe.ai lần đó, nên bấm Tải lại (F5, Ctrl/Cmd+R) lúc còn chờ cũng không bị kẹt.
- **Trang mất mạng** (`offline.vi.html`, `offline.en.html`): hiện khi không kết nối được softe.ai. Mochi, câu thân thiện, nút "Thử lại".
  Tự thử lại khi máy báo có mạng trở lại. Nếu máy báo đã có mạng mà vẫn chưa vào được softe.ai thì trang tự thử lại sau 10 giây, rồi 20, 40... tối đa 5 phút
  (số lần mất mạng liên tiếp đi vào trang bằng `?n=`, hết khi softe.ai vào được). Bấm Tải lại (F5, Ctrl/Cmd+R, menu Xem) ở trang này cũng là thử lại, mỗi lần bấm đúng một lượt.
  Lỗi của máy chủ (5xx) là trang của softe.ai nên không đụng tới.
- Ngôn ngữ theo máy: bắt đầu bằng "vi" thì tiếng Việt, còn lại tiếng Anh. Hình động chạy 20 giây rồi đổi sang ảnh đứng yên; máy bật giảm chuyển động thì chỉ có ảnh đứng yên.
- Hình Mochi (`src/mochi/`) do công cụ của `softe-be` chép: `python3 tools/sync_mascot.py desktop ../softe-desktop` (thêm `--check` để kiểm tra). Không chép tay, không sửa tay.
- **Công tắc tắt Mochi của máy chủ KHÔNG tới được hai trang này.** Chúng là tệp tĩnh trong app, và lúc mất mạng thì không hỏi được máy chủ.
  Muốn gỡ Mochi khỏi chúng phải ra **bản app mới**. Mochi trong cửa sổ web (chat, trang chủ...) vẫn theo công tắc của web.
- Mã: `src/shell.js` (phần thuần), `src/main.js` (nối dây, không hẹn giờ nào ngoài kiểm tra cập nhật), `src/pages/retry.js` (hẹn giờ thử lại nằm trong trang). Test: `test/shell.test.js` (có bài chạy thử `main.js` với Electron giả). Luật đầy đủ: `softe-be/docs/linh-vat-mochi.md` mục 3.2b.

## Softe Code trên máy tính (từ bản 1.1.0)
- **Menu "Đi tới"** (giữa Xem và Cửa sổ): Softe Code (Cmd/Ctrl + 1), Trò chuyện (Cmd/Ctrl + 2), Tổng quan (Cmd/Ctrl + 3), Dựng phim (Cmd/Ctrl + 4), Xưởng AI (Cmd/Ctrl + 5), Việc A→Z (Cmd/Ctrl + 6),
  Tạo ảnh & video (Cmd/Ctrl + 7), Thư viện tệp (Cmd/Ctrl + 8). Đang xem trang tiếng Anh (`/en/...`)
  thì mở bản tiếng Anh. Bấm lúc còn màn chờ thì trang được mở ngay khi màn chờ xong. (Cmd/Ctrl + K để dành cho bảng lệnh của Softe Code trên web.)
- **Lối tắt "Mở Softe Code"**: chuột phải biểu tượng ở Dock (Mac) hoặc ở thanh tác vụ (Windows, danh sách nhảy).
- **Đường dẫn `softe://`** mở app. Chỉ nhận đúng năm dạng (`src/deeplink.js`), mọi thứ khác bị bỏ:
  - `softe://code` → trang Softe Code;
  - `softe://code/<mã phiên>` → một phiên;
  - `softe://code/github?code=…&state=…` → trang nối GitHub (`/code/github/callback`). Cửa sổ app chỉ mở softe.ai, nên đăng nhập GitHub diễn ra ở **trình duyệt của máy**;
    xong việc, trang của softe.ai trong trình duyệt gửi kết quả về app bằng đường dẫn này, và app hoàn tất trong cửa sổ đã đăng nhập;
  - `softe://welcome/persona?social=<mã>` và `softe://welcome?error=…&error_description=…` (từ 1.2.0) → đăng nhập **Google / Apple** xong hay không thành, xem mục "Bản 1.2.0" dưới đây.
  Địa chỉ mở ra luôn được dựng lại từ địa chỉ softe.ai của app. Mất mạng lúc đó thì "Thử lại" vẫn mở đúng trang ấy.
- **Gọi bạn khi Softe Code cần bạn**: cửa sổ app đang ở phía sau mà một phiên đợi bạn duyệt / trả lời, hết ngân sách hay bị lỗi
  thì biểu tượng trên thanh tác vụ nháy (Windows) hoặc biểu tượng Dock nảy một lần (Mac). App chỉ đọc tiêu đề của trang (`src/attention.js`), không xin quyền gì thêm.
- **Web nhận ra app máy tính** bằng chuỗi `softe-desktop/<phiên bản>` ở cuối User-Agent (ví dụ `… Electron/33.2.1 Safari/537.36 softe-desktop/1.1.0`).
  Từ 1.1.0 app nhận được `softe://`, nên web chỉ nối GitHub kiểu "trình duyệt → app" với bản từ 1.1.0 trở lên.
- **Thử một đường dẫn** (cần bản đã cài, hoặc `npm start` trên Windows: app tự đăng ký khi mở; trên Mac bản chạy từ mã nguồn không khai `softe://`, hãy dùng bản đã dựng):
  ```bash
  open 'softe://code'                       # Mac
  start softe://code                        # Windows (cmd); đường dẫn có & thì: start "" "softe://code/github?code=x&state=y"
  ```

## Bản 1.2.0: giống web và app điện thoại hơn
- **Đăng nhập Google / Apple trong app.** Google và Apple không cho đăng nhập trong cửa sổ nhúng, nên bấm nút Google / Apple ở cửa sổ app thì trang đăng nhập mở **trình duyệt của máy**
  và cửa sổ app hiện "Đã mở trình duyệt để bạn đăng nhập. Xong thì app Softe tự mở lại…". Xong việc, máy chủ đưa trình duyệt về một trang của softe.ai (`/welcome/desktop`), trang đó mở `softe://welcome/persona?social=<mã dùng một lần>`
  (và có nút "Mở ứng dụng Softe" cho trình duyệt hay hỏi lại), máy mở lại app, app mở đúng trang đó trong cửa sổ của nó và đổi mã lấy phiên. **Bí mật để đổi mã nằm trong chính cửa sổ app** (như đăng nhập bằng điện thoại): mã của người khác gửi tới app không mở được tài khoản nào.
  Không thành (bấm Hủy ở Google, lỗi...) thì máy chủ đưa về `softe://welcome?error=…` và trang đăng nhập nói lý do. Bản app cũ (dưới 1.2.0) vẫn dùng được đăng nhập bằng email; web nhắc cập nhật.
- **Link `mailto:` và `tel:`** mở bằng ứng dụng thư / điện thoại của máy (trước đây bị bỏ qua). Chỉ `http`, `https`, `mailto`, `tel`; `mailto` không nhận tệp đính kèm hay người nhận lạ (`src/config.js::externalOk`).
  Cửa sổ con (link mở tab mới tới softe.ai) cũng theo đúng luật này.
- **Menu chuột phải** như trình duyệt: ô nhập có Hoàn tác, Cắt, Sao chép, Dán, Chọn tất cả; chữ đã chọn có Sao chép; link có "Mở liên kết trong trình duyệt" và "Sao chép địa chỉ liên kết"
  (email: "Soạn email", "Sao chép địa chỉ email"). Chỉ dựa vào lần bấm, không đọc nội dung trang (`src/context.js`).
- **Chữ của app tiếng Việt và tiếng Anh** (menu "Đi tới" / "Go to", "Trợ giúp" / "Help", hộp cập nhật, lối tắt Dock / danh sách nhảy, menu chuột phải), **theo trang đang xem** như web:
  trang `/en/...` thì tiếng Anh, còn lại tiếng Việt; trang riêng của app (màn chờ, mất mạng) theo ngôn ngữ của máy (`src/texts.js`).

## Phát hành một bản mới
1. Sửa `version` trong `package.json` (ví dụ `1.6.0`), gộp vào `main`.
2. Gắn thẻ: `git tag v1.6.0 && git push origin v1.6.0`. GitHub Actions chạy test, dựng `.dmg` (Mac Intel + Apple Silicon) và `.exe` (Windows), rồi **tự tạo bản phát hành** ở trang Releases của repo và đính file vào (link tải cố định).
   Thẻ thử (`v1.6.0-test1`) tạo bản "pre-release": không bao giờ được chọn làm bản mới nhất. Muốn dựng thử mà không phát hành: ghi chữ `[build]` vào lời commit (file nằm ở mục Artifacts của lần chạy; mục Summary có **SHA-256 và dung lượng** của từng file).
3. Vào trang quản trị softe.ai → **Ứng dụng máy tính** (`/md-adminsoft/desktop`) → **Nhập bản mới nhất từ GitHub**: máy chủ tự lấy số phiên bản, link, dung lượng, SHA-256 từ trang Releases (bỏ qua bản thử). Bấm xác nhận.
   Từ lúc này trang tải về hiện bản mới và app cũ tự báo cập nhật (hỏi mỗi 4 giờ và khi mở app). Muốn bắt app cũ phải cập nhật thì đặt thêm "bản tối thiểu" (ví dụ 1.2.0: bản dưới đó không đăng nhập Google / Apple được).
4. **Link tải phải ở trang Releases của đúng repo này** (hoặc máy của softe.ai). Nhập tay một link ở nơi khác (ví dụ `downloads.softe.ai`) thì app **không báo cập nhật** (xem "Bảo mật").
   Đổi chủ / đổi tên repo thì thêm đường dẫn mới vào `RELEASE_REPOS` ở `src/updater.js` và phát hành MỘT bản từ nơi cũ trước.

## Bảo mật
- `contextIsolation`, `sandbox`, không `nodeIntegration`; trang web không đụng được vào máy.
- Chỉ `https://softe.ai` (và `www`, đúng cổng) mở trong cửa sổ app; link khác mở bằng ứng dụng của máy, và chỉ web, email, điện thoại (`http`, `https`, `mailto`, `tel`): `file:`, `javascript:`, `ms-msdt:`... không bao giờ. Mở đúng bản đã kiểm, tối đa 8 lần mỗi 10 giây.
- Địa chỉ máy chủ cố định khi đã đóng gói (không đổi được bằng biến môi trường).
- Tự cập nhật: **không cài file nếu thiếu hoặc sai SHA-256**; link phải là https và ở trang Releases của đúng repo này (đúng số phiên bản máy chủ báo) hoặc ở `softe.ai`, `www.softe.ai`, `api.softe.ai`. Chưa có chữ ký số của bản cập nhật: có chứng chỉ ký rồi thì nên kiểm thêm chữ ký ở app.
- Tải tệp: tên an toàn, tệp "bấm đúp là chạy" (`.exe`, `.lnk`, `.url`, `.app`...) đổi thành `.download`, không ghi đè tệp có sẵn, app không tự mở tệp tải về.
- Chỉ cấp cho softe.ai: micro, camera (**chỉ ở trang xác minh danh tính**, không kèm tiếng, không ở khung con), sao chép (nút "Sao chép" của web), toàn màn hình (xem trước của trình dựng phim); mọi quyền khác bị từ chối, kể cả chia sẻ màn hình (`config.allowedPermission`).
- Đường dẫn `softe://` là dữ liệu không đáng tin: chỉ năm dạng, tham số kiểm như trang web, không bao giờ mở địa chỉ nào ngoài softe.ai.
- Không có khóa bí mật trong repo. Khóa ký số để trong GitHub Secrets.

## Việc còn lại (cần công ty / chủ dự án)
- **Ký số** (đã cài sẵn khung, chỉ cần điền khóa): Windows cần chứng chỉ ký mã; Mac cần tài khoản Apple Developer (chứng chỉ "Developer ID Application" + notarization).
  Chưa ký thì vẫn dựng được, nhưng Windows hiện SmartScreen, Mac chặn mở lần đầu. Có chứng chỉ thì điền GitHub Secrets (tên ở đầu bước dựng trong `.github/workflows/build.yml`):
  `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`, `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`. Không commit chứng chỉ vào repo.
- **Cập nhật trên Mac**: app tải file `.dmg`, kiểm mã, rồi mở ra để khách kéo vào Applications (cập nhật thầm lặng cần bản đã ký).
- Biểu tượng: `build/icon.png` (Windows) và `build/icon-mac.png` (Mac): logo chữ S của softe.ai trên nền cực quang, 1024×1024, do `npm run brand` dựng từ tệp SVG chép nguyên từ web.
- **Cần thử trên máy thật** (chưa ai thử): đăng nhập Google và Apple qua trình duyệt rồi quay về app (Mac và Windows; Windows cần bản đã cài, vì `softe://` đăng ký lúc cài),
  mở link email / điện thoại, menu chuột phải, và thanh toán MegaPay (mở ở trình duyệt, xong quay lại app: trang tự cập nhật khi cửa sổ được xem lại).

## Xử lý tệp trên máy (thử nghiệm, mặc định tắt)
Menu **Trợ giúp → "Đọc tệp PDF ngay trên máy này (thử nghiệm)"** bật việc đọc chữ của tệp PDF ngay trên máy bạn thay vì trên máy chủ (nhanh hơn, đỡ tải cho hệ thống). Tệp vẫn được tải lên như trước.
- Việc đọc chạy trong một cửa sổ ẩn **không có mạng và không đọc được tệp nào khác trên máy**; xong là hủy. Máy yếu, đang dùng pin hay quá nóng thì tự để máy chủ làm. Đọc từng trang như máy chủ: trang có chữ thì lấy chữ, trang là ảnh quét thì đọc bằng OCR ngay trên máy (tiếng Việt, tiếng Anh), ghép đúng thứ tự; nếu có hơn 10 trang cần OCR thì để máy chủ làm cả tệp.
- Bị tắt tự động nếu app được mở với cờ gỡ lỗi từ xa hay biến môi trường nguy hiểm (kiểm tư thế lúc khởi động, `src/posture.js`).
- Chi tiết, luật và rủi ro: `softe-be/docs/ung-dung-may-tinh-chay-cuc-bo.md`. Mã: `src/local/`.

## Thử thật trên Electron
`npm run smoke` (Linux, cần `xvfb`): chạy thật cửa sổ ẩn đọc PDF (có chữ, ảnh quét bằng OCR, trang hỗn hợp), ô cửa `softeLocal` qua trang web cục bộ, kiểm cửa sổ nhốt không ra được mạng, và **đăng nhập Google / Apple đầu-cuối** (`test/smoke/login-e2e.js`: chạy chính `src/main.js` với một máy chủ giả đóng vai softe.ai; đường dẫn `softe://welcome/...`, đường dẫn xấu, link Google mở ở trình duyệt). Không nằm trong `npm test` vì cần Electron.
Thử bản đã đóng gói trên Linux: `npx electron-builder --linux dir` rồi `npx @electron/fuses read --app dist/linux-unpacked/softe-desktop` (xem cầu chì), và bài đọc PDF với mã nằm trong `app.asar` (lệnh ở `CLAUDE.md`, mục "Thử THẬT trên Electron").

## Bảo mật khi dựng (cầu chì Electron)
Khi dựng bản cài, `scripts/after-pack.js` tắt trong chương trình Electron: chạy như Node (`ELECTRON_RUN_AS_NODE`), `NODE_OPTIONS`, `--inspect`, và chỉ nạp mã từ `app.asar`.
Đã đọc lại cầu chì trên chương trình đã đóng gói ở Linux, và trên `Softe.exe` / `Softe.app` do GitHub dựng: đúng như trên. **Chưa đặt, chờ thử bản dựng thật trên Mac và Windows** (đặt sai là app không mở): kiểm toàn vẹn `app.asar`, `GrantFileProtocolExtraPrivileges = false` (hai trang riêng của app là tệp `file://`), mã hóa cookie (người dùng đang đăng nhập có thể bị đăng xuất một lần).

