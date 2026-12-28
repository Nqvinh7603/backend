---
title: "Sổ ôn: Test, Docker và lên mạng"
goal: Kể lại được đường đi của một dòng code từ máy bạn tới server, và tìm ra chỗ còn hổng.
minutes: 15
kind: sheet
---

Bạn sửa một câu báo lỗi trên laptop. Vài phút sau, Lan mở điện thoại và thấy câu mới. Giữa hai lúc đó, code qua test, được đóng gói thành image rồi deploy (đưa lên server chạy). Kể lại được các bước ấy, và mỗi bước phát hiện lỗi gì, là bạn đã nắm chặng này.

## Tóm tắt test, Docker, CI và deploy, mỗi khái niệm một câu

Che cột phải, tự nói bằng lời rồi mở ra so. Chưa nhớ thì bấm vào tên để mở bài đó.

| Khái niệm | Tóm tắt |
| --- | --- |
| [Unit test](https://steelreed.com/learn/unit-test/) | Gọi thẳng một class, các class nó cần thì thay bằng object giả (mock). |
| [Test lát web](https://steelreed.com/learn/test-api/) | Gửi request giả tới controller thật, để kiểm tra mã trả về, JSON và quyền. |
| [Test với database thật](https://steelreed.com/learn/test-voi-database-that/) | Chạy cả app với PostgreSQL bật trong Docker, xong thì xoá. |
| [Log](https://steelreed.com/learn/log-va-tim-loi/) | Các dòng app ghi lại khi chạy. Đọc `Caused by` cuối cùng trước. |
| [Biến môi trường](https://steelreed.com/learn/cau-hinh-va-bi-mat/) | Giá trị cấu hình riêng của từng máy, truyền vào lúc bật app, không nằm trong Git. |
| [Image](https://steelreed.com/learn/docker-la-gi/) | Gói file chỉ để đọc, có app và mọi thứ nó cần. |
| [Container](https://steelreed.com/learn/docker-la-gi/) | Một tiến trình chạy từ image, được cách ly với phần còn lại của máy. |
| [Dockerfile](https://steelreed.com/learn/dockerfile-cho-spring-boot/) | File ghi các bước tạo image. Bước ít đổi đặt trước. |
| [Docker Compose](https://steelreed.com/learn/docker-compose/) | Một file ghi mọi container và cách chúng nối nhau. |
| [CI](https://steelreed.com/learn/github-actions/) | Tự chạy hết test trên máy khác mỗi khi bạn đẩy code. |
| [SSH](https://steelreed.com/learn/thue-server-va-ssh/) | Mở dòng lệnh của server từ xa, đăng nhập bằng cặp khoá. |
| [HTTPS](https://steelreed.com/learn/len-server-voi-https/) | HTTP được mã hoá, có chứng chỉ xác nhận tên miền. |
| [Sao lưu](https://steelreed.com/learn/sao-luu-va-khoi-phuc/) | Bản chép dữ liệu để ở nơi khác, và đã khôi phục thử. |
| [AI agent](https://steelreed.com/learn/lam-viec-voi-ai/) | Mô hình ngôn ngữ được dùng công cụ. Nó viết code, bạn đặt luật, giữ test và đọc diff. |

## Đọc lại pipeline CI/CD trong file ci.yml

Đọc từ trên xuống. Với mỗi job (nhóm bước chạy trên cùng một máy), tự nói nó chạy ở đâu, và nó lỗi thì job nào không chạy. Lời giải ở dưới.

```yaml file=".github/workflows/ci.yml"
jobs:
  test:
    steps:
      - uses: actions/checkout@v7
      # ...
      - run: ./mvnw -B verify

  image:
    needs: test
    if: github.event_name == 'push'
    # ...

  deploy:
    needs: image
    # ...
    steps:
      # ...
      - name: Start the new version
        run: |
          ssh "$SSH_TARGET" 'cd expenses \
            && docker compose -f compose.prod.yaml pull app \
            && docker compose -f compose.prod.yaml up -d --wait --wait-timeout 180'
```

- `test` và `image` chạy trên hai runner (máy chạy job của GitHub Actions) khác nhau. `deploy` cũng có một runner, từ đó gửi lệnh tới server qua SSH.
- `needs`: job trước thất bại thì job sau không chạy.
- `if`: pull request chỉ chạy test, không đưa gì lên server.
- `pull` tải image mới. `up` thay container. `--wait` đợi app qua healthcheck (lệnh kiểm tra app còn hoạt động), không qua thì job thất bại.
- `.env` không có mặt ở đây, vì nó chỉ nằm trên server.

## Hiểu nhầm hay gặp về test, Docker, Git và migration

| Hiểu nhầm | Thực tế |
| --- | --- |
| Test xanh là app đúng | Test chỉ kiểm tra trường hợp đã viết. Sửa sai một dòng code, xem có test nào thất bại không |
| `localhost` trong container là máy của bạn | `localhost` là chính container đó. Gọi database bằng tên service, `db` |
| `docker compose down` xoá dữ liệu | Không. Thêm `-v` mới xoá |
| Volume là bản sao lưu | Xoá nhầm một dòng thì volume cũng mất dòng đó |
| `ufw` chặn được cổng Docker mở | Không, Docker tự mở cổng. Đừng ghi `ports` cho database |
| Xoá bí mật ở commit sau là xong | Lịch sử Git vẫn còn. Phải đổi mật khẩu hoặc khoá |
| Chạy lại image cũ là quay về hẳn bản cũ | Database vẫn giữ thay đổi của migration đã chạy |

## Câu hỏi ôn tập về test, Docker và deploy

::::deep[Một luật tính tiền, một câu SQL, một luật "chỉ chủ mới xem được". Mỗi thứ bạn test bằng cách nào?]
Luật tính tiền: unit test. Câu SQL: test với PostgreSQL thật. Luật chỉ chủ mới xem được: test cả app với hai tài khoản, vì nó phụ thuộc vào token, service và câu truy vấn.
::::

::::deep[App trên server trả 502 hoặc không vào được. Bạn xem gì, theo thứ tự nào?]
`docker compose -f compose.prod.yaml ps` cho biết container nào không khoẻ (unhealthy). Rồi xem `logs` của container đó, đọc `Caused by` cuối cùng. App chạy tốt mà không vào được thì xem log của `caddy`, rồi DNS và tường lửa.
::::

::::deep[Vì sao build image một lần rồi mang đi khắp nơi, không build lại trên server?]
Để image trên server được tạo từ đúng code đã qua test. Server cũng không cần có JDK, Maven và source code.
::::

::::deep[Bí mật của dự án nằm ở những đâu, và không được nằm ở đâu?]
Mật khẩu database và khoá JWT nằm trong `.env` trên server. Khoá SSH để deploy nằm trong Secrets của GitHub. Không được nằm trong Git, trong image, hay trong log.
::::

::::deep[Vì sao phải trỏ DNS trước khi bật Caddy?]
Let's Encrypt gọi tới tên miền để kiểm tra bạn làm chủ nó. Tên miền chưa trỏ tới server thì bước này thất bại, và không có chứng chỉ.
::::

::::deep[Server mất hẳn. Bạn dựng lại từ những gì?]
Code và image ở GitHub, `.env` bạn cất riêng ở nơi an toàn, và bản sao lưu nằm ngoài server. Thiếu một trong ba thì không dựng lại đủ.
::::

## Kiểm tra HTTPS, deploy và sao lưu trước khi sang chặng sau

Tắt Wi-Fi trên điện thoại, dùng mạng di động mở API của bạn bằng `https://`. Sửa một câu chữ, merge, thấy nó đổi mà không đụng vào server. Khôi phục được một bản sao lưu, đếm số dòng thấy khớp. Làm được cả ba thì đi tiếp. Chặng sau dạy cách giới thiệu sản phẩm này cho người chưa biết nó.
