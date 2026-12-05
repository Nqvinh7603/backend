# infra: watchdog tự chữa (`watchdog.sh`)

Sinh ra từ sự cố 05/12/2026: web vừa deploy xong thì cloudflared không phân giải được `web` qua DNS nội bộ của Docker
(`lookup web on 127.0.0.11:53: server misbehaving`), site trả 502 vài phút; `docker restart sob-tunnel-1` chữa được.

## Làm gì (mỗi phút, cron của user `admin`)

1. GET `https://steelreed.com/?watchdog=<epoch>` (query đổi mỗi phút để không trúng HTML Cloudflare cache) và
   `https://steelreed.com/api/actuator/health`, timeout 10s. Hỏng = 5xx hoặc không trả lời (4xx không tính).
2. Hỏng 3 lần liền: restart container service `tunnel`.
3. Vẫn hỏng 2 phút sau: `docker exec` kiểm trong mạng các container **đang chạy** của `api*`, `web*` (và `traefik` nếu có),
   restart cái không khoẻ, rồi gửi thư báo. Bỏ qua bước này khi có `~/sob/deploying` (job deploy đang chạy; khoá quá 30 phút
   coi là sót và bỏ qua). Màu đang nghỉ của blue-green đang dừng nên không bao giờ bị bật lên.
4. Vẫn hỏng 15 phút sau lần ra tay cuối: làm lại từ bước 2. Tối đa 3 restart / giờ (mọi container cộng lại), sau đó chỉ báo.
5. Ổn lại sau khi đã restart hoặc đã báo: gửi thư "recovered".

Container tìm theo nhãn `com.docker.compose.project=sob` + `com.docker.compose.service`, nên chạy với cả layout cũ (`web`,
`api`) lẫn blue-green (`web-blue|green`, `api-blue|green`, `traefik`). Không bao giờ đụng container ngoài project `sob`.

## Báo động

Ghi vào `~/sob/watchdog.log` và thêm một dòng `kind = 'watchdog_alert'` vào bảng `mail_outbox` (qua `psql` trong container
`db`); API gửi như mọi thư khác, API chết thì thư chờ tới khi API lên. Người nhận: `WATCHDOG_EMAIL` (biến môi trường) >
`ADMIN_NOTIFY_EMAIL` trong `~/sob/.env` > `contact@steelreed.com`.

## Không làm bẩn số liệu

User-Agent `SteelReed-watchdog/1 (uptime monitor)` khớp regex `BOT` trong `apps/web/src/features/acquisition/source.ts`, nên
`proxy.ts` không đếm lượt vào (`countLanding`) và không gắn cookie nguồn. Trang chủ và health không phải trang Pro nên không
ghi lượt xem. 1 request / phút / IP nằm xa hạn mức khách (120 / 10 phút).

## Cài, tắt, xem

- Job `deploy` (`.github/workflows/platform.yml`) chép script vào `~/sob/watchdog.sh` và ghi dòng cron có đuôi `# sob-watchdog`
  (thay dòng cũ, idempotent). Cần dịch vụ cron đang chạy trên VPS.
- Tắt tạm: `touch ~/sob/watchdog.off` (xoá file để bật lại). Gỡ hẳn: `crontab -l | grep -v '# sob-watchdog$' | crontab -`.
- File trong `~/sob`: `watchdog.log` (+ `.1`, xoay ở 256 KB), `watchdog.state` (sự cố đang diễn ra), `watchdog.restarts`.

## Kiểm thử ở máy

```bash
infra/test-watchdog.sh   # curl/docker giả, không cần Docker hay mạng
```
