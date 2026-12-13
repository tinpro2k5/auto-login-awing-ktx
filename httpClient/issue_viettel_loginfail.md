# Issue Note: Lỗi vòng lặp `adslfail.viettel.vn/LoginFail/` & Giải pháp Local-First

- **Ngày ghi nhận:** 2026-12-13
- **Branch xử lý:** `feat/local-mikrotik-login`
- **Phạm vi ảnh hưởng:** `httpClient/index.ts` / `httpClient/index.js` (cả Windows lẫn Termux Android) và cả trình duyệt khi bấm đăng nhập thủ công.
- **Trạng thái:** Đã xử lý bằng cơ chế đăng nhập trực tiếp cục bộ vào router `186.186.0.1` (kèm 2 lớp fallback).

---

## 1. Dấu hiệu nhận biết khi lỗi xảy ra

### Trên tool (`node index.js` / bản cũ)
- Bước `[1] GET router login page...` chạy bình thường, nhưng `chap_id` và `chap_challenge` rỗng.
- Bước `[2] Resolve portal login URL...` gọi `https://ex.login.net.vn/api-connect/check` vẫn thành công và trả về URL dạng:
  `http://v1.awingconnect.vn/login?serial=CC:2D:E0:19:00:6C&client_mac=...&client_ip=...&userurl=&login_url=http://186.186.0.1/login`
- Bước `[4] Call Home/VerifyUrl` fail với lỗi:
  ```text
  Error: VerifyUrl did not return valid JSON (status 200).
  preview: <!doctype html><html lang="en"><head><meta charset="utf-8"/><link rel="icon" href="/favicon.ico"/><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/><meta name="theme-
  ```

### Trên trình duyệt khi đăng nhập thủ công
- Mở trang login bị chuyển hướng sang:
  `http://186.186.0.1/login?dst=http%3A%2F%2Fadslfail.viettel.vn%2FLoginFail%2F`
- Tab trình duyệt **refresh vòng lặp liên tục** (DevTools Network hiện chuỗi `login?serial=...` → `LoginFail/` → `login?dst=http%3A%2F%2Fadslfail...`).
- Thỉnh thoảng (hên xui) mới vào được giao diện đăng nhập bình thường.

---

## 2. Nguyên nhân gốc rễ (Root Cause)

**Đây KHÔNG phải lỗi AWING đổi API, KHÔNG phải lỗi DNS riêng của Termux, và KHÔNG phải lỗi do `chap_id` rỗng.**

### 2.1. Đường WAN Viettel lỗi + Multi-WAN Load Balancing trên router KTX
1. Router KTX (`PC-ROUTER-AMR`, MikroTik — build cập nhật `2026-10-30`, `mikrotik_7_12_1`, bundle `main.3d89c366.js`) chạy nhiều đường WAN và chia tải (Load Balancing kiểu PCC/ECMP theo cặp IP/Port từng kết nối TCP).
2. Ít nhất một đường WAN Viettel bị nhà mạng chặn **HTTP cổng 80** và chuyển hướng về trang báo lỗi `http://adslfail.viettel.vn/LoginFail/`.
3. Vì ở tầng thấp đường WAN đó vẫn ở trạng thái UP (còn sống), router không tự loại bỏ nó khỏi nhóm chia tải. Kết nối nào băm trúng đường WAN khỏe thì tải được AWING; kết nối nào băm trúng đường Viettel lỗi thì bị chặn.
4. `https://ex.login.net.vn/api-connect/check` chạy **HTTPS (cổng 443)** nên không bị chặn HTTP 80. Ngược lại, `http://v1.awingconnect.vn` **chỉ mở HTTP cổng 80** (cổng 443 timeout `UND_ERR_CONNECT_TIMEOUT`), nên dính trực tiếp cú chặn này.

### 2.2. Vì sao bản tool cũ nhận `status 200` kèm HTML của router `186.186.0.1`?
`fetch()` trong Node.js có mặc định `redirect: "follow"`. Bản cũ không đặt `redirect: "manual"` cho `POST http://v1.awingconnect.vn/Home/VerifyUrl`, dẫn tới chuỗi 3 chặng diễn ra âm thầm:

```text
1. POST http://v1.awingconnect.vn/Home/VerifyUrl
   ──(WAN Viettel chặn HTTP 80)──▶ 302 Location: http://adslfail.viettel.vn/LoginFail/

2. fetch() tự đổi POST thành GET theo chuẩn HTTP 302 và gọi:
   GET http://adslfail.viettel.vn/LoginFail/
   ──(Chưa login, adslfail.viettel.vn không nằm trong Walled Garden của MikroTik)──▶
   302 Location: http://186.186.0.1/login?dst=http%3A%2F%2Fadslfail.viettel.vn%2FLoginFail%2F

3. fetch() tiếp tục follow:
   GET http://186.186.0.1/login?dst=...
   ──▶ 200 OK + HTML trang React SPA của router 186.186.0.1
```

Code cũ đem HTML của `186.186.0.1/login` đi `JSON.parse()` → văng `VerifyUrl did not return valid JSON (status 200)`.

---

## 3. Phát hiện quan trọng đi kèm (CHAP vs PAP & Secret)

- Khi kiểm tra trực tiếp `http://v1.awingconnect.vn/Home/VerifyUrl` lúc đã có mạng (không bị Viettel chặn) với URL không có `chap_id`/`chap_challenge`, server AWING (Kestrel) vẫn trả về JSON bình thường với `contentAuthenForm` chứa mật khẩu gốc dạng plaintext:
  - `username`: `awing15-15`
  - `password`: `Awing15-15@2023`
- Đối chiếu ngược với bộ dump CHAP ngày `2026-03-01` (`sniffing/dump-1772358415226/0002_...` và `0007_...`):
  - `chap_id`: `\012` (1 byte `0x0A`)
  - `chap_challenge`: `\050\245\217\371\224\311\277\056\001\315\222\374\151\002\365\152` (16 bytes)
  - Công thức MikroTik CHAP:
    ```ts
    MD5(Buffer.concat([
      Buffer.from(chapId, "latin1"),
      Buffer.from(plainPassword, "utf8"),
      Buffer.from(chapChallenge, "latin1")
    ])).digest("hex")
    ```
  - Kết quả tính ra `fe690e4e32ddd518b162518c64b55ddb` — **khớp 100%** với `password` trong dump `0007`.
- **Lưu ý edge-case quan trọng:** **KHÔNG được gọi `.trim()`** lên `chap_id` hoặc `chap_challenge` trước khi kiểm tra rỗng, vì `chap_id` là byte raw `0x00..0xFF` và hoàn toàn có thể là ký tự whitespace như `\012` (LF `0x0A`) hoặc `\040` (Space `0x20`). Chỉ cần kiểm tra `value.length > 0 && !value.startsWith("$(")` (để loại placeholder `$(chap-id)` chưa được MikroTik thay thế).

---

## 4. Cách đã khắc phục trong `httpClient/index.ts`

1. **Ưu tiên đăng nhập trực tiếp cục bộ vào `186.186.0.1/login` (Local-First):**
   - `GET http://186.186.0.1/login` → parse `wifiInfo`.
   - Tự động chọn chế độ:
     - Có `chap_id` + `chap_challenge` hợp lệ → tự băm MD5 (**CHAP**).
     - Rỗng hoặc placeholder `$(...)` → gửi plaintext (**PAP**).
   - `POST` thẳng lên `wifiInfo["link-login-only"]` (mặc định `http://186.186.0.1/login`) mà **không đi qua `ex.login.net.vn` hay `v1.awingconnect.vn`**.
   - Nếu router trả `200` kèm `wifiInfo.error`, in rõ `router login error: ...` để dễ chẩn đoán.
2. **Xác minh mở mạng an toàn hơn (`verifyUnlocked`):**
   - Kiểm tra cả `detectNetwork()` (`gstatic.com/generate_204`) lẫn `checkExpiryByFetch()` (`GET http://186.186.0.1/` trả `302 -> /status` = `ACTIVE`), tránh bị coi là fail nếu bản thân HTTP `gstatic.com` cũng dính đường Viettel lỗi.
3. **2 lớp fallback dự phòng:**
   - **Lớp 1 — Portal AWING:** Dùng khi đăng nhập local thất bại (ví dụ AWING đổi mật khẩu). Đã sửa `resolvePortalLoginUrlFallback` để không đòi buộc có `chap_id`/`chap_challenge`, đồng thời đặt `redirect: "manual"` cho `Home/VerifyUrl` và kiểm tra URL intercept (`adslfail.viettel.vn` / `186.186.0.1/login`) để log rõ lỗi redirect.
   - **Lớp 2 — Router Trial:** Nếu cả local và portal đều thất bại mà `wifiInfo.istrial === "yes"`, gọi `GET <link-login-only>?username=T-<mac-esc>&dst=http%3A%2F%2F186.186.0.1%2Fstatus`.

### Biến môi trường hỗ trợ debug / override
- `AWING_USERNAME` / `AWING_PASSWORD`: ghi đè tài khoản local nếu AWING đổi mật khẩu.
- `AWING_DISABLE_LOCAL_LOGIN=1`: tắt bước local, ép chạy qua luồng portal AWING cũ để test xem đường mạng/portal đã bình thường chưa.
- `AWING_TRIAL_FALLBACK=0`: tắt fallback `trial`.
- `AWING_SKIP_CHECK_API=1` / `AWING_SERIAL=...`: giữ nguyên như cũ cho nhánh portal fallback.

---

## 5. Quy trình kiểm chứng nhanh nếu sau này lỗi lại

Chạy lần lượt các bước sau để biết ngay nguyên nhân mới thuộc nhóm nào:

### Bước 1: Kiểm tra router `186.186.0.1` có đổi bản build hay trả lỗi đăng nhập không
```powershell
Invoke-WebRequest -UseBasicParsing http://186.186.0.1/build-info.json | Select-Object -ExpandProperty Content
```
- So sánh `buildTime` (tại thời điểm ghi chú là `2026-10-30T06:59:57.434Z`, `mikrotik_7_12_1`).
- Xem log của tool khi chạy:
  - Nếu thấy `router login error: invalid username or password` (hoặc tương tự) → **AWING đã đổi mật khẩu tài khoản `awing15-15`** (xem Bước 3).
  - Nếu thấy `Cannot parse wifiInfo from router login HTML` → **router đổi cấu trúc HTML/JS** (chạy `npx ts-node httpClient/probe.ts` và `npx ts-node sniffing/log.ts`).

### Bước 2: Kiểm tra lỗi Viettel `adslfail.viettel.vn/LoginFail/` còn hay đã hết
Khi **chưa đăng nhập** (hoặc ép chạy portal bằng `AWING_DISABLE_LOCAL_LOGIN=1`), kiểm tra header trả về của `v1.awingconnect.vn` (không follow redirect):
```powershell
curl.exe -I "http://v1.awingconnect.vn/login"
```
- Nếu thấy `HTTP/1.1 302` kèm `Location: http://adslfail.viettel.vn/LoginFail/` (hoặc `Location: http://186.186.0.1/login?dst=...adslfail...`) → **đường WAN Viettel của KTX vẫn đang bị lỗi** (lặp lại vài lần vì router chia tải nhiều WAN).
- Nếu thấy `Server: Kestrel` và `HTTP/1.1 200 OK` ổn định nhiều lần liên tiếp → **đường mạng Viettel đã hết lỗi**.

### Bước 3: Lấy lại mật khẩu mới từ `v1.awingconnect.vn` nếu AWING đổi mật khẩu
Khi máy **đang có mạng** (để không bị router/Viettel chặn), gọi `GET /login?...` (không truyền `chap_id`/`chap_challenge`) kèm cookie rồi `POST /Home/VerifyUrl`:
```powershell
@'
(async () => {
  const url = "http://v1.awingconnect.vn/login?serial=CC:2D:E0:19:00:6C&client_mac=00:11:22:33:44:55&client_ip=186.186.0.10&userurl=&login_url=http://186.186.0.1/login";
  const r1 = await fetch(url, { redirect: "manual" });
  const cookie = (r1.headers.getSetCookie?.() || []).map(c => c.split(";")[0]).join("; ");
  const r2 = await fetch("http://v1.awingconnect.vn/Home/VerifyUrl", {
    method: "POST",
    headers: { cookie, referer: url, origin: "http://v1.awingconnect.vn", "x-requested-with": "XMLHttpRequest" }
  });
  const j = await r2.json();
  console.log(j?.captiveContext?.contentAuthenForm);
})();
'@ | node -
```
Kiểm tra thẻ `<input name="username">` và `<input name="password">` trong `contentAuthenForm` rồi cập nhật `LOCAL_AUTH_USERNAME` / `LOCAL_AUTH_PASSWORD` trong `httpClient/index.ts` (hoặc đặt biến môi trường `AWING_USERNAME` / `AWING_PASSWORD`).

### Bước 4: Lệnh biên dịch lại `httpClient/index.js` sau khi sửa `httpClient/index.ts`
*(Do `tsconfig.json` hiện chỉ `include: ["playwright/**/*"]`, biên dịch riêng `httpClient/index.ts` bằng lệnh sau)*:
```powershell
.\node_modules\.bin\tsc.cmd httpClient/index.ts --target ES2020 --module commonjs --moduleResolution node --esModuleInterop --skipLibCheck --strict --outDir httpClient
```
Sau đó copy `httpClient/index.js` sang Termux (nếu dùng trên điện thoại); còn trên Windows thì `wifi.exe.lnk` sẽ tự chạy file `httpClient/index.js` mới ngay.
