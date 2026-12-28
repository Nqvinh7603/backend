---
title: "Sổ ôn: Test, Docker và lên mạng"
goal: Kể lại được đường đi của một dòng code từ máy bạn tới server, và tìm ra chỗ còn hổng.
minutes: 15
kind: sheet
---

Bạn sửa một câu báo lỗi trên laptop. Vài phút sau, Lan mở điện thoại và thấy câu mới. Gần hết các bài vừa rồi nằm trên quãng đường đó. Kể lại được nó đi qua những đâu, và mỗi chỗ chặn được loại lỗi nào, là bạn đã nắm chặng này.

## Mỗi thứ một câu

Che cột phải, nói ra bằng lời của bạn, rồi mới mở ra so. Bí ở đâu thì bấm vào tên để về bài đó.

| Thứ | Một câu |
| --- | --- |
| [Unit test](https://steelreed.com/learn/unit-test/) | Gọi thẳng một class với đồ giả xung quanh, để kiểm tra luật. |
| [Test lát web](https://steelreed.com/learn/test-api/) | Gửi request giả tới controller thật, để kiểm tra mã trả về, JSON và quyền. |
| [Test với database thật](https://steelreed.com/learn/test-voi-database-that/) | Bật PostgreSQL trong Docker, chạy cả app, rồi xoá đi. |
| [Log](https://steelreed.com/learn/log-va-tim-loi/) | Nhật ký app tự ghi. Đọc `Caused by` cuối cùng trước. |
| [Biến môi trường](https://steelreed.com/learn/cau-hinh-va-bi-mat/) | Giá trị riêng của từng nơi, đưa vào lúc bật app, không nằm trong Git. |
| [Image](https://steelreed.com/learn/docker-la-gi/) | Gói file chỉ để đọc, có app và mọi thứ nó cần. |
| [Container](https://steelreed.com/learn/docker-la-gi/) | Một tiến trình chạy từ image, bị ngăn với phần còn lại của máy. |
| [Dockerfile](https://steelreed.com/learn/dockerfile-cho-spring-boot/) | Các bước làm ra image. Thứ ít đổi đứng trước. |
| [Docker Compose](https://steelreed.com/learn/docker-compose/) | Một file ghi mọi container và cách chúng nối nhau. |
| [CI](https://steelreed.com/learn/github-actions/) | Máy khác chạy hết test mỗi khi code đổi. |
| [SSH](https://steelreed.com/learn/thue-server-va-ssh/) | Dòng lệnh từ xa, vào bằng cặp khoá. |
| [HTTPS](https://steelreed.com/learn/len-server-voi-https/) | HTTP trong lớp mã hoá, có chứng chỉ chứng minh tên miền. |
| [Sao lưu](https://steelreed.com/learn/sao-luu-va-khoi-phuc/) | Bản chép ở nơi khác, và đã khôi phục thử. |
| [AI agent](https://steelreed.com/learn/lam-viec-voi-ai/) | Mô hình ngôn ngữ được dùng công cụ. Nó viết, bạn đặt luật, giữ test và đọc diff. |

## Kể lại từ file ci.yml

Đọc từ trên xuống. Ở mỗi job, tự nói nó chạy ở máy nào, và nếu nó hỏng thì cái gì dừng lại. Phần dưới file là để so.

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

- `test` và `image` chạy trên hai runner khác nhau. `deploy` cũng ở một runner, và nó chỉ ra lệnh cho server.
- `needs`: khúc trước đỏ thì khúc sau không chạy.
- `if`: pull request chỉ chạy test, không đưa gì lên server.
- `pull` lấy image mới. `up` thay container. `--wait` đợi app báo khoẻ, không khoẻ thì job đỏ.
- `.env` không có mặt ở đây, vì nó chỉ nằm trên server.

## Dễ nhầm

| Tưởng | Thật ra |
| --- | --- |
| Test xanh là app đúng | Test chỉ biết điều nó hỏi. Phá một dòng code, xem có test nào đỏ không |
| `localhost` trong container là máy của bạn | Là chính container đó. Gọi database bằng tên service, `db` |
| `docker compose down` xoá dữ liệu | Không. Thêm `-v` mới xoá |
| Volume là bản sao lưu | Xoá nhầm một dòng thì volume cũng mất dòng đó |
| `ufw` chặn được cổng Docker mở | Không. Đừng ghi `ports` cho database |
| Xoá bí mật ở commit sau là xong | Lịch sử Git vẫn còn. Phải đổi bí mật |
| Chạy lại image cũ là lùi được hết | Migration đã chạy thì vẫn còn đó |

## Tự hỏi mình

::::deep[Một luật tính tiền, một câu SQL, một luật "chỉ chủ mới xem được". Mỗi thứ bạn test bằng cách nào?]
Luật tính tiền: unit test. Câu SQL: test với PostgreSQL thật. Luật về chủ: test cả app với hai tài khoản, vì nó đi qua token, service và câu truy vấn.
::::

::::deep[App trên server trả 502 hoặc không vào được. Bạn xem gì, theo thứ tự nào?]
`docker compose -f compose.prod.yaml ps` xem container nào không khoẻ. Rồi `logs` của container đó, đọc `Caused by` cuối cùng. App khoẻ mà vẫn không vào được thì xem `caddy`, rồi DNS và tường lửa.
::::

::::deep[Vì sao build image một lần rồi mang đi khắp nơi, không build lại trên server?]
Thứ chạy trên server phải là thứ được đóng gói từ đúng code đã qua test. Server cũng không cần có JDK, Maven và source code.
::::

::::deep[Bí mật của dự án nằm ở những đâu, và không được nằm ở đâu?]
Mật khẩu database và khoá JWT nằm trong `.env` trên server. Khoá SSH để deploy nằm trong Secrets của GitHub. Không được nằm trong Git, trong image, hay trong log.
::::

::::deep[Vì sao phải trỏ DNS trước khi bật Caddy?]
Let's Encrypt gọi tới tên miền để kiểm tra bạn làm chủ nó. Tên chưa trỏ tới server thì không ai trả lời, và không có chứng chỉ.
::::

::::deep[Server mất hẳn. Bạn dựng lại từ những gì?]
Code và image ở GitHub, `.env` bạn cất riêng ở nơi an toàn, và bản sao lưu nằm ngoài server. Thiếu một trong ba thì không dựng lại đủ.
::::

## Đi tiếp khi nào

Tắt Wi-Fi trên điện thoại, dùng mạng di động mở API của bạn bằng `https://`. Sửa một câu chữ, merge, thấy nó đổi mà không đụng vào server. Khôi phục được một bản sao lưu, đếm dòng thấy khớp. Làm được cả ba thì đi tiếp. Chặng sau là kể về sản phẩm này cho người chưa từng thấy nó.
