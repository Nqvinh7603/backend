---
status: hidden
title: "Lỡ commit mật khẩu database lên repo: xử lý thế nào, và cấu hình qua biến môi trường ra sao để không lặp lại?"
level: junior
access: pro
order: 930
subtopic: delivery
tags: [secrets, git, environment-variables, spring-boot, docker-compose]
posts: [twelve-factor-app, docker-cho-spring-boot]
related: [twelve-factor-app-spring-boot, secrets-management-ci-kubernetes, docker-compose-when-to-use]
quiz:
  question: "Mật khẩu DB production bị đẩy lên repo cách đây 2 giờ. Việc đầu tiên nên làm?"
  options:
    - "Xoá dòng đó và commit lại"
    - "Viết lại lịch sử Git rồi force push"
    - "Đổi mật khẩu DB ngay, coi như đã lộ"
    - "Chuyển repo sang private"
  answer: 2
  why: "Ai đã clone, fork hay bot quét repo đều có thể đã giữ bản sao; xoá khỏi Git không thu hồi được. Đổi (rotate) mật khẩu trước, rồi mới dọn code và lịch sử."
  wrong:
    - "Mật khẩu vẫn nằm trong lịch sử commit, ai có repo cũng tìm ra bằng `git log -p`."
    - "Nên làm, nhưng làm sau: nó không lấy lại được bản đã clone, fork hay bị bot quét trong 2 giờ qua."
    - "Chỉ chặn người xem mới; ai đã chép mật khẩu trước đó vẫn đăng nhập DB được."
---

## Trả lời ngắn

Coi như mật khẩu đã lộ: đổi ngay, rồi mới dọn code. Từ đó secret chỉ vào app qua biến môi trường hoặc secret manager, repo chỉ giữ tên biến.

```mermaid
flowchart TD
  L["Secret lên repo"] --> R["1. Đổi mật khẩu, thu hồi key"]
  R --> C["2. Sửa code dùng biến môi trường"]
  C --> H["3. Dọn lịch sử nếu cần"]
  H --> S["4. Bật secret scanning trong CI"]
```

**3 ý phải nói:**

1. Rotate trước, dọn sau.
2. Xoá commit không thu hồi được bản đã clone.
3. Repo chỉ có tên biến, không có giá trị.

## 1. Đổi mật khẩu database trước khi dọn Git

Commit xoá dòng mật khẩu đi thì `git log -p` vẫn in nó ra. Viết lại lịch sử rồi force push cũng không lấy lại được bản đồng nghiệp đã clone hay bot đã quét. Vì thế việc đầu tiên nằm ở database: đặt mật khẩu mới, cập nhật nơi app đọc nó, khởi động lại app. Sau đó xem log đăng nhập DB có phiên nào lạ không.

## 2. Chuyển mật khẩu sang biến môi trường

File được commit chỉ còn chỗ trống mang tên biến, Spring điền giá trị lúc khởi động:

```yaml
# application.yml (được commit)
spring.datasource:
  url: ${DB_URL}
  password: ${DB_PASSWORD}
```

```yaml
# compose.yaml: giá trị lấy từ file .env (nằm trong .gitignore)
services:
  api:
    image: shop-api
    env_file: .env
```

Commit thêm `.env.example` chỉ có tên biến, để người mới clone về biết phải khai những gì. Mỗi môi trường dùng một mật khẩu riêng với quyền vừa đủ, lộ ở dev thì prod không sao.

## 3. Chặn secret bằng gitleaks và push protection

Thêm `.env`, `*.pem`, `application-local.yml` vào `.gitignore`. Chạy gitleaks ở pre-commit và trong CI, vì hook trên máy dev có thể bị bỏ qua bằng `--no-verify`. Repo trên GitHub thì bật push protection để chặn những loại secret nó nhận ra ngay lúc push.

## Câu hỏi nối tiếp

- **Có cần viết lại lịch sử không?** Làm được bằng `git filter-repo`, nhưng đó là dọn dẹp. Thứ bảo vệ bạn là mật khẩu đã đổi.
- **Vì sao app chỉ chạy được trên một máy?** Thường do máy đó có `.env` hay cấu hình local mà máy khác thiếu; so với `.env.example` là ra.
- **Bẫy:** Để secret trong repo vì repo private. Ai có quyền đọc cũng thấy, và chỉ một lần bật nhầm sang public là lộ hết.
