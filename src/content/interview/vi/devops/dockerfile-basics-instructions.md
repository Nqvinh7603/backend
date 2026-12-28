---
status: hidden
title: "Dockerfile là gì? Viết một Dockerfile cơ bản gồm những lệnh nào?"
level: junior
access: pro
order: 340
subtopic: docker
tags: [docker, dockerfile, image]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, docker-image-container-registry, container-vs-virtual-machine]
quiz:
  question: "Dockerfile có `COPY . .` đặt trước bước tải dependency Maven. Sửa một dòng code là build lại tải hết thư viện. Sửa thế nào?"
  options:
    - "Đổi `COPY` thành `ADD`, vì `ADD` được cache tốt hơn"
    - "Gộp mọi lệnh vào một `RUN` duy nhất cho chỉ còn một layer"
    - "Copy `pom.xml` và tải dependency trước, rồi mới `COPY` code"
    - "Chuyển bước tải thư viện sang `CMD` để chạy lúc start"
  answer: 2
  why: "Lệnh nào đổi thì nó và mọi lệnh sau phải chạy lại, nên thứ hay đổi (code) đặt sau bước tải dependency. Đưa sang `CMD` thì tải lại mỗi lần container start, còn tệ hơn."
  wrong:
    - "`ADD` dùng cache giống `COPY`: file đổi là mất cache của nó và của mọi bước sau."
    - "Chỉ còn một layer thì đổi gì cũng chạy lại tất cả, kể cả bước tải thư viện."
    - "`CMD` chạy mỗi lần container start, nên thư viện bị tải lại ở mọi lần khởi động thay vì một lần lúc build."
---

## Trả lời ngắn

Dockerfile ghi các bước dựng image: image nền nào, chép gì vào, chạy gì lúc build và lúc container start. `docker build` làm từ trên xuống và cache từng bước.

```mermaid
flowchart TD
  F["FROM: image nền"] --> C["COPY: đưa file vào"]
  C --> R["RUN: chạy lúc build<br/>tạo layer"]
  R --> M["ENV, WORKDIR, USER<br/>chỉ đổi metadata"]
  M --> E["ENTRYPOINT / CMD<br/>chạy lúc start"]
```

**3 ý phải nói:**

1. Lệnh đổi thì các lệnh sau chạy lại.
2. `RUN` lúc build, `CMD` lúc start.
3. Thứ ít đổi đặt trước.

## 1. Năm lệnh đủ chạy một app Spring Boot

Sau `mvn package`, thư mục `target` có `app.jar`. Máy khác muốn chạy nó thì cần Java 25 và đúng câu lệnh, cả hai ghi vào Dockerfile:

```dockerfile
# image nền có Java 25
FROM eclipse-temurin:25-jre
WORKDIR /app
# chép jar vào image
COPY target/app.jar app.jar
# chỉ ghi chú cổng app nghe
EXPOSE 8080
# chạy khi container start
ENTRYPOINT ["java", "-jar", "app.jar"]
```

`ENTRYPOINT` nên viết dạng mảng như trên. Viết thành chuỗi thì Docker chạy qua shell, tín hiệu tắt có thể kẹt ở đó và JVM không kịp đóng êm.

## 2. Lệnh nào chạy lúc build, lệnh nào chạy lúc start

| Lệnh | Làm gì |
|---|---|
| `FROM` | chọn image nền |
| `RUN` | chạy lúc build: cài gói, build code |
| `COPY` | chép file vào image, dùng thay `ADD` |
| `ARG` | biến chỉ có lúc build |
| `ENV` | biến có cả lúc build và lúc chạy |
| `ENTRYPOINT` | chương trình chính khi container start |
| `CMD` | tham số mặc định, ghi đè được khi `docker run` |

## 3. Sửa một dòng code, Maven tải lại cả thư viện

Gặp khi build Maven trong Docker mà `COPY . .` đứng trước bước tải thư viện. Code đổi thì bước `COPY` mất cache, kéo theo mọi bước sau. Chép `pom.xml` và tải thư viện trước, rồi mới chép code, thì lần sau dùng lại được thư viện.

Thêm `.dockerignore` để `.git`, `node_modules` khỏi bị gửi vào build.

## Câu hỏi nối tiếp

- **`EXPOSE` có mở cổng ra host không?** Không, chỉ là ghi chú; mở bằng `-p`.
- **Xoá file ở lệnh sau có làm image nhỏ đi?** Không; tải, dùng, xoá phải nằm trong cùng một `RUN`.
- **Cần token lúc build (repo Maven riêng)?** `RUN --mount=type=secret`; `ARG` và `ENV` còn lại trong `docker history`.
- **Bẫy:** Đưa bước tải thư viện vào `CMD` thì build nhanh thật, nhưng mỗi lần container start lại tải từ đầu, và mất mạng là app không lên.
