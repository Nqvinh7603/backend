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

Coi secret là **đã lộ**: **đổi mật khẩu ngay**, rồi mới dọn code. Từ đó secret chỉ vào app qua **biến môi trường** hoặc secret manager; repo chỉ giữ tên biến.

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

## 1. Cấu hình qua biến môi trường

Giống để chìa khoá ở bảo vệ: sổ hướng dẫn chỉ ghi "lấy chìa ở bảo vệ", không dán chìa vào sổ.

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

Commit thêm `.env.example` chỉ có tên biến để người mới biết cần khai báo gì.

## 2. Chặn từ đầu

- `.gitignore` có `.env`, `*.pem`, `application-local.yml`.
- Quét secret trước khi vào repo: gitleaks ở pre-commit và trong CI, bật push protection của GitHub.
- Mỗi môi trường một mật khẩu riêng, quyền tối thiểu.

## Câu hỏi nối tiếp

- **Có cần viết lại lịch sử không?** Có thể dùng `git filter-repo`, nhưng chỉ là dọn dẹp; bảo vệ thật là đã đổi mật khẩu.
- **"Chạy ở máy tôi thì được"?** Thường do `.env` hay cấu hình local mà máy khác không có; `.env.example` và Compose giúp ai cũng dựng lại được.
- **Bẫy:** "Repo private nên để secret cũng được." Ai có quyền đọc repo, CI log hay bản sao đều thấy, và repo có thể bị public nhầm.
