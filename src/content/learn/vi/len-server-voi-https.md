---
title: Lên server với HTTPS
goal: Mở được API của bạn ở tên miền riêng, có HTTPS, và mỗi lần gộp vào main thì server tự lên bản mới.
minutes: 60
---

Image đã nằm trên GHCR, server đã có Docker. Tới cuối bài này, Lan mở được API của bạn bằng một cái tên có `https://` ở đầu, và mỗi lần bạn merge thì server tự lên bản mới.

Ta bật bằng tay một lần cho hiểu, rồi mới giao cho máy làm.

## Đặt tên cho địa chỉ IP

Tên miền (domain) là cái tên bạn thuê theo năm. Để nó dẫn tới server, vào trang nơi bạn mua tên miền, thêm một bản ghi DNS: loại `A`, tên `expenses`, giá trị là IP của server. Đợi vài phút rồi hỏi:

```bash
nslookup expenses.example.com
```

Phải ra đúng IP của server (thay tên và IP trong bài bằng của bạn). Nhà cung cấp có tường lửa riêng thì cũng mở cổng 80 và 443 ở đó.

Làm việc này trước khi bật app, lát nữa bạn sẽ thấy vì sao.

## Bật bằng tay lần đầu

Từ thư mục dự án, chép hai file lên server. `scp` là chép file qua SSH:

```bash
ssh deploy@203.0.113.10 "mkdir -p expenses"
scp compose.prod.yaml Caddyfile deploy@203.0.113.10:expenses/
```

File `.env` thì tạo ngay trên server. Vào server, chạy hai lệnh `openssl` ghi trong `.env.example` để có hai giá trị mới, đừng dùng lại giá trị trên máy bạn. Rồi gõ `nano expenses/.env`:

```text
SITE_ADDRESS=expenses.example.com
APP_IMAGE=ghcr.io/tenban/expense-tracker:latest
DB_PASSWORD=giá-trị-thứ-nhất
JWT_SECRET=giá-trị-thứ-hai
```

Trong `APP_IMAGE`, phần sau `ghcr.io/` là tên bạn và tên repo, viết thường. Gõ `chmod 600 expenses/.env` để chỉ `deploy` đọc được.

Server còn phải tải được image. Mở trang image trong mục Packages trên GitHub, nếu ghi Private thì vào Package settings, Change visibility, chọn Public. Trong image không có bí mật nào. Rồi trên server:

```bash
cd expenses
docker compose -f compose.prod.yaml up -d --wait
```

Từ máy bạn, lần này không có `-k`:

```bash
curl https://expenses.example.com/actuator/health
```

## Chứng chỉ ở đâu ra

HTTPS là HTTP đi trong một lớp mã hoá tên là TLS, nên chủ Wi-Fi quán cà phê không đọc và không sửa được gì ở giữa đường. Nhưng trình duyệt cần biết nó đang nói chuyện với đúng `expenses.example.com`. Giấy xác nhận điều đó là chứng chỉ (certificate), do một tổ chức mà trình duyệt tin ký tên.

```mermaid
flowchart LR
    A["Trình duyệt"] -->|"1. tên này ở đâu?"| D["DNS"]
    A -->|"2. TLS, cổng 443"| C["Caddy"]
    C -->|"3. HTTP, mạng riêng"| B["app"]
    L["Let's Encrypt"] -->|"kiểm tra tên miền"| C
```

Caddy tự xin giấy này từ Let's Encrypt, miễn phí, và tự gia hạn. Let's Encrypt đưa một câu đố, tự tra DNS rồi gọi tới tên miền để lấy lời giải. Chỉ máy mà DNS trỏ tới mới trả lời được, vì vậy phải trỏ DNS và mở cổng trước.

`curl` báo lỗi chứng chỉ thì xem `docker compose -f compose.prod.yaml logs caddy`. Hay gặp nhất là DNS trỏ sai, hoặc cổng 80, 443 bị chặn. Sửa xong nguyên nhân hãy thử lại, vì Let's Encrypt chỉ cho sai vài lần mỗi giờ.

## Giao việc cho GitHub

Đưa một bản mới lên server gọi là deploy. Để GitHub làm được, nó phải vào được server, bằng một khoá riêng của nó. Tạo cặp mới ở một thư mục ngoài dự án (Windows: Git Bash), không đặt mật khẩu vì không có ai ngồi đó gõ:

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions" -f deploy-key
cat deploy-key.pub | ssh deploy@203.0.113.10 "cat >> ~/.ssh/authorized_keys"
ssh-keyscan 203.0.113.10 > known-hosts
```

`ssh-keyscan` lấy khoá công khai của server, để GitHub nhận ra máy giả. Cất tất cả vào kho bí mật của repo, rồi xoá file `deploy-key` trên máy bạn:

```bash
gh secret set SSH_PRIVATE_KEY -R tenban/expense-tracker < deploy-key
gh secret set SSH_KNOWN_HOSTS -R tenban/expense-tracker < known-hosts
gh secret set SSH_HOST -R tenban/expense-tracker --body "203.0.113.10"
gh secret set SSH_USER -R tenban/expense-tracker --body "deploy"
gh variable set SITE_URL -R tenban/expense-tracker --body "https://expenses.example.com"
```

Cuối `ci.yml`, thêm job `deploy`, ngang hàng với `image`:

```yaml file=".github/workflows/ci.yml"
  deploy:
    needs: image
    runs-on: ubuntu-latest
    timeout-minutes: 10
    # Two deploys never run at the same time.
    concurrency: deploy
    env:
      SSH_TARGET: ${{ secrets.SSH_USER }}@${{ secrets.SSH_HOST }}
    steps:
      - uses: actions/checkout@v7
      - name: Set up SSH
        env:
          SSH_PRIVATE_KEY: ${{ secrets.SSH_PRIVATE_KEY }}
          SSH_KNOWN_HOSTS: ${{ secrets.SSH_KNOWN_HOSTS }}
        run: |
          install -m 700 -d ~/.ssh
          printf '%s\n' "$SSH_PRIVATE_KEY" > ~/.ssh/id_ed25519
          printf '%s\n' "$SSH_KNOWN_HOSTS" > ~/.ssh/known_hosts
          chmod 600 ~/.ssh/id_ed25519
      # The .env file with the secrets already lives on the server and is never copied.
      - name: Copy the compose files
        run: scp -r compose.prod.yaml Caddyfile "$SSH_TARGET:expenses/"
      # --wait makes this step fail when the new version does not become healthy.
      - name: Start the new version
        run: |
          ssh "$SSH_TARGET" 'cd expenses \
            && docker compose -f compose.prod.yaml pull app \
            && docker compose -f compose.prod.yaml up -d --wait --wait-timeout 180'
      - name: Ask the live site
        env:
          SITE_URL: ${{ vars.SITE_URL }}
        run: curl --fail --silent --show-error --retry 5 "$SITE_URL/actuator/health"
```

`image` chỉ chạy khi push vào `main`, nên `deploy` cũng vậy. `up` thay container `app`, giữ nguyên database. `.env` không được chép đi đâu.

Bản mới hỏng thì `--wait` làm job đỏ, nhưng server lúc đó đã chạy bản hỏng. Vào `.env`, đổi `latest` thành mã của commit tốt gần nhất rồi chạy lại `up -d --wait`. Sửa xong code nhớ đổi về `latest`, nếu không các lần deploy sau vẫn lấy bản cũ. Cách này không lùi được migration đã chạy.

Sửa `Caddyfile` thì phải chạy thêm `docker compose -f compose.prod.yaml restart caddy`, vì Caddy chỉ đọc file lúc khởi động.

## Tự làm

1. Trỏ tên miền và bật app bằng tay. `curl` không có `-k` phải ra `"status":"UP"`.
2. Gõ `curl -I http://expenses.example.com`. Caddy phải chuyển bạn sang địa chỉ `https://`.
3. Tạo khoá cho GitHub, thêm job `deploy` trên một nhánh, mở PR, merge. `test`, `image`, `deploy` lần lượt xanh.
4. Đổi một câu báo lỗi trong code, merge, rồi gọi API thật.

Bạn đã đúng khi câu mới hiện ra ở tên miền của bạn mà bạn không gõ lệnh nào trên server.

## Tự kiểm tra

::::deep[Giữa Caddy và `app` là HTTP thường. Có sao không?]
Ở đây thì không. Hai container nói chuyện trong mạng riêng trên cùng một máy, không đi ra Internet.
::::

::::deep[Vì sao tạo khoá riêng cho GitHub Actions mà không dùng khoá của bạn?]
Khoá đó lộ thì bạn xoá một dòng trên server là xong, còn bạn vẫn vào được.
::::

::::deep[Lúc deploy, app có ngừng phục vụ không?]
Có, trong lúc container cũ đã tắt mà cái mới còn đang khởi động.
::::

## Khi phỏng vấn hỏi

:::interview[Từ lúc bạn gộp code tới lúc người dùng thấy bản mới, chuyện gì xảy ra?]{level=junior}
**GitHub Actions chạy test, đóng image và đẩy lên registry, rồi SSH vào server để tải image mới và khởi động lại app.**

App không khoẻ thì job đỏ. Bí mật nằm trong `.env` trên server, không nằm trong image. Muốn lùi thì em chạy lại image mang mã commit cũ.
:::
