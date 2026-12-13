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

1. `compose pull` (chế độ rsync: không kéo image web, xem "Web: chế độ rsync"), bật db/sandbox, tắt runner.
2. `infra/deploy.sh switch api` (chỉ khi api vừa build, không thì `ensure api`): bật màu đang nghỉ với tag mới → đợi Docker health `healthy` (tối đa 300s) → đổi route → đợi Traefik nạp route → đợi 10s cho request cũ chạy nốt → dừng màu cũ.
3. Cấp quyền role runner (cần bảng do Flyway tạo).
4. `infra/deploy.sh switch web` (hoặc `ensure web`), tối đa 180s.
5. `compose up -d --remove-orphans <mọi service trừ các màu>`: bật runner, tunnel; xoá container cũ không còn trong file. Màu đang nghỉ vẫn có trong file nên không bị coi là orphan.

Bản mới không healthy trong hạn: `deploy.sh` dừng nó, route không đổi, màu cũ vẫn phục vụ, job đỏ.

RAM lúc đổi: chỉ một app có hai bản cùng lúc (api trước, web sau). Đỉnh là lúc đổi api: thêm tối đa 512m (thực tế ~350–450m) trong 1–3 phút; trần cộng lại ~2.3 GB > 2 GB RAM, phần dư vào swap 3 GB. Web đổi sau khi api cũ đã dừng (thêm tối đa 448m).

## Web: chế độ rsync (`WEB_DEPLOY_MODE`)

Mặc định (`image`) job web-release (máy tự host) đóng image `sob-web:<sha>` (~1,2 GB) và prod kéo về: 10–15 phút. Chế độ `rsync` giao **cùng bản
build đó** dưới dạng thư mục: cùng `next build`, cùng cây `/app` của `apps/web/Dockerfile.ci`, cùng `node:26-alpine`, ENV, lệnh
`node apps/web/server.js`, healthcheck và trần RAM. Chỉ khác cách chở tới prod.

```
máy build (vinh-vps, user runner)                                prod (admin, ~/sob)
next build → ghép cây /app → smoke test (node:26-alpine           ~/sob/web-releases/<yyyymmddHHMMSS>-<sha>/
mount bản chép của cây) → rsync phần đổi ──ssh, rrsync──────────►   (chỉ nhận file vào đúng thư mục này, không shell)
                                                                  job deploy: WEB_RELEASE=<tên> → deploy.sh switch web
```

- **Đẩy** (`.github/scripts/web-release-push.sh`): bản cũ trên prod làm nền. Phần ít đổi (node_modules, public, content,
  `.next/static`) `--link-dest` = hard-link, không tốn ổ; `apps/web/.next` (trừ static) `--copy-dest` = chép tại chỗ trên prod,
  **không** hard-link vì Next ghi đè cache ISR trong `.next/server` lúc chạy (hard-link sẽ làm bản rollback đổi theo). File
  `RELEASE` ghi cuối: thiếu nó là release dở, job deploy từ chối (`infra/web-release.sh check`). Khoá SSH trên prod bị giới hạn
  `restrict,command="/usr/bin/rrsync /home/admin/sob/web-releases"`. Prod không build gì.
- **Chạy** (`infra/compose.web-release.yml`, `deploy.sh` tự thêm khi `~/sob/.env` có `WEB_DEPLOY_MODE=rsync`): `web-blue` /
  `web-green` là `node:26-alpine` mount `~/sob/web-releases/$WEB_RELEASE` vào `/app` (đọc-ghi, như lớp ghi của container image),
  chạy bằng uid/gid của admin (`WEB_UID`/`WEB_GID`). Blue-green, Traefik, watchdog không đổi.
- **Deploy**: job deploy ghi `WEB_RELEASE`, `WEB_DEPLOY_MODE=rsync` vào `~/sob/.env` (không kéo image web), `deploy.sh switch web`,
  rồi `infra/web-release.sh prune 5`: giữ 5 release mới nhất và mọi release mà container `web-blue`/`web-green` (kể cả màu đang
  nghỉ = bản rollback) hay `WEB_RELEASE` còn dùng.
- `WEB_DEPLOY_MODE` trong `~/sob/.env` luôn theo loại bản build web giao gần nhất (release → `rsync`, image → `image`), nên đổi
  biến repo chỉ có hiệu lực từ lần build web kế tiếp. api / runner vẫn là image như cũ.

### Bật / tắt

- Thử trước (không đổi biến repo): Actions → Platform → Run workflow, chọn `web_deploy_mode = rsync` (+ `web_only` để bỏ
  api/runner). Trên nhánh khác main: build + smoke test + đẩy release lên prod, **không** deploy (release thừa bị prune sau).
  Trên main: deploy thật bằng rsync.
- Bật hẳn: biến repo `WEB_DEPLOY_MODE=rsync` (Settings → Variables, hoặc `gh variable set WEB_DEPLOY_MODE --body rsync`).
- Tắt: `gh variable set WEB_DEPLOY_MODE --body image` (hoặc xoá biến). Lần build web kế tiếp (push main, hoặc Run workflow với
  `web_only`) đẩy lại image và đưa prod về chế độ image.
- Tắt ngay không chờ build, trên prod: sửa `~/sob/.env` thành `WEB_DEPLOY_MODE=image` (`WEB_TAG` vẫn là image cuối cùng, compose
  tự kéo nếu đã bị xoá), rồi `infra/deploy.sh switch web`. Nhớ đổi cả biến repo, không thì lần build sau lại giao rsync.

### Rollback (chế độ rsync)

```bash
cd ~/actions-runner/_work/<repo>/<repo>   # bản checkout có infra/
infra/deploy.sh status                     # màu + release đang chạy
infra/deploy.sh rollback web               # bật lại màu đang nghỉ (container vẫn mount release trước), đổi route
infra/web-release.sh list                  # release còn trên máy, đánh dấu bản đang dùng
# về một release bất kỳ: sửa WEB_RELEASE=<tên> trong ~/sob/.env rồi
infra/deploy.sh switch web
```

Sau `rollback`, sửa `WEB_RELEASE` trong `~/sob/.env` về bản tốt để lần `switch` sau không dựng lại bản lỗi.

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
- WebSocket (`/api/ws/**`, "Đấu nhanh 1v1"): route `api-ws` trên cửa `web` đi thẳng tới api (không qua rewrite của Next.js). Có sẵn sau lần deploy api kế tiếp, hoặc chạy `infra/deploy.sh routes` một lần. Cloudflare Tunnel và Traefik chuyển WebSocket không cần cấu hình thêm; Cloudflare đóng kết nối im lặng quá 100 s nên client ping mỗi 25 s.

## Kiểm thử ở máy

```bash
DOCKER_HOST=unix:///path/to/docker.sock infra/test-bluegreen.sh
```

Stub busybox thay api/web (khởi động chậm, health thật), Traefik và `deploy.sh` thật, một client gọi liên tục qua `web:3000` / `api:8080`. Kiểm: cutover từ service cũ, switch, rollback, bản lỗi không bao giờ healthy, `--remove-orphans` giữ màu nghỉ, không request nào lỗi.

## AWS lab (máy chấm)

`infra/compose.runner-host.yml` có thêm `aws-1` (profile `aws-labs`) và `aws-2` (profile `aws-labs-2`): sandbox AWS lab, mỗi container một aws-emulator, chạy một bài rồi thoát. Job `aws-sandbox-image` build image (chỉ khi nội dung `apps/aws-sandbox` đổi), job `runner-host` ghi `AWS_SANDBOX_TAG` và lần đầu bật một slot (`RUNNER_AWS_SLOTS=/aws/1`). Tắt: để trống `RUNNER_AWS_SLOTS=` và bỏ `aws-labs` khỏi `COMPOSE_PROFILES` trong `~/sob-runner/runner.env`, rồi chạy lại job. Chi tiết: `apps/aws-sandbox/README.md`.
