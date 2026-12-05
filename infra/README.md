# infra: deploy không downtime (blue-green)

```
Cloudflare ─ tunnel ─► traefik (alias "web":3000, "api":8080) ─► web-blue | web-green
                          ▲                                   └► api-blue | api-green
                web (Next.js) gọi http://api:8080 ────────────┘
```

- Mỗi app (api, web) có hai service màu trong `compose.yml`. Chỉ **một** màu chạy và nhận traffic; màu kia dừng, giữ container và image để rollback.
- Traefik (`traefik:v3.7.20`) lấy route từ file `routes.yml` trong volume `traefik-routes`, do `infra/deploy.sh` viết. Không Docker socket, không mở port, API nội bộ ở `:8081` (không dashboard).
- Traefik giữ hai tên mạng `web:3000` và `api:8080` của hai service cũ, nên ingress của tunnel (dashboard Cloudflare) và `API_ORIGIN` (đã nướng vào bản build web) không đổi. Header app nhận như trước: giữ `X-Forwarded-*` của cloudflared, bỏ `X-Forwarded-Port/Server` và `X-Real-Ip` mà Traefik thêm.
- Màu đang chạy ghi ở `~/sob/active-color` (`api=blue`, `web=green`); mất file thì `deploy.sh` suy ra từ container đang chạy.

## Một lần deploy (job `deploy` trong `.github/workflows/platform.yml`)

1. `compose pull`, bật db/sandbox, tắt runner.
2. `infra/deploy.sh switch api` (chỉ khi api vừa build, không thì `ensure api`): bật màu đang nghỉ với tag mới → đợi Docker health `healthy` (tối đa 300s) → đổi route → đợi Traefik nạp route → đợi 10s cho request cũ chạy nốt → dừng màu cũ.
3. Cấp quyền role runner (cần bảng do Flyway tạo).
4. `infra/deploy.sh switch web` (hoặc `ensure web`), tối đa 180s.
5. `compose up -d --remove-orphans <mọi service trừ các màu>`: bật runner, tunnel; xoá container cũ không còn trong file. Màu đang nghỉ vẫn có trong file nên không bị coi là orphan.

Bản mới không healthy trong hạn: `deploy.sh` dừng nó, route không đổi, màu cũ vẫn phục vụ, job đỏ.

RAM lúc đổi: chỉ một app có hai bản cùng lúc (api trước, web sau). Đỉnh là lúc đổi api: thêm tối đa 512m (thực tế ~350–450m) trong 1–3 phút; trần cộng lại ~2.3 GB > 2 GB RAM, phần dư vào swap 3 GB. Web đổi sau khi api cũ đã dừng (thêm tối đa 448m).

## Quy tắc migration: expand / contract

API mới chạy Flyway **lúc API cũ vẫn đang phục vụ** (và rollback chạy lại API cũ trên schema mới). Mọi migration phải để **cả bản cũ lẫn bản mới** chạy được:

- Được: thêm bảng, thêm cột nullable hoặc có default, thêm index (`CREATE INDEX CONCURRENTLY` cho bảng lớn), thêm giá trị enum/check rộng hơn.
- Không trong cùng một lần deploy: xoá / đổi tên cột hay bảng mà bản cũ còn đọc, đổi kiểu cột, thêm `NOT NULL` không default, siết constraint.
- Đổi tên / xoá thì tách hai lần deploy: (1) expand: thêm cái mới, code mới ghi cả hai và đọc cái mới; (2) contract: khi không bản nào còn dùng cái cũ thì mới xoá.

## Rollback

Màu đang nghỉ còn nguyên container với image trước đó:

```bash
cd ~/actions-runner/_work/<repo>/<repo>   # hoặc bất kỳ bản checkout nào có infra/
infra/deploy.sh status
infra/deploy.sh rollback api     # hoặc web: bật lại màu cũ, đợi healthy, đổi route, dừng màu hiện tại
```

Sau đó sửa `API_TAG` / `WEB_TAG` trong `~/sob/.env` về tag tốt (để lần switch sau không dựng lại bản lỗi). Container màu cũ không còn (vd. đã rollback hai lần): đặt tag cũ trong `~/sob/.env` rồi `infra/deploy.sh switch api`.

Lưu ý: rollback không hoàn tác migration. Vì quy tắc expand/contract, API cũ vẫn chạy được trên schema mới.

## Thao tác tay

- **Không** chạy `docker compose ... up -d` không kèm tên service: compose sẽ bật cả hai màu (gấp đôi RAM). Dùng `up -d <service>` cho service khác, `infra/deploy.sh` cho api/web.
- Đổi biến môi trường của api/web trong `~/sob/.env`: `infra/deploy.sh switch api|web` để áp dụng không downtime.
- Đổi cấu hình Traefik hoặc tunnel trong `compose.yml` làm container đó dựng lại (vài giây gián đoạn); các lần deploy app bình thường không đụng tới.
- `infra/deploy.sh routes`: viết lại `routes.yml` theo màu đang chạy.

## Kiểm thử ở máy

```bash
DOCKER_HOST=unix:///path/to/docker.sock infra/test-bluegreen.sh
```

Stub busybox thay api/web (khởi động chậm, health thật), Traefik và `deploy.sh` thật, một client gọi liên tục qua `web:3000` / `api:8080`. Kiểm: cutover từ service cũ, switch, rollback, bản lỗi không bao giờ healthy, `--remove-orphans` giữ màu nghỉ, không request nào lỗi.
