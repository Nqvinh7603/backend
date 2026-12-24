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

**Dockerfile** là công thức dựng image: image nền, chép gì vào, chạy gì lúc build và lúc container start. `docker build` đọc từ trên xuống, **mỗi lệnh là một bước có cache**.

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

## 1. Dockerfile tối thiểu cho Spring Boot?

Giống công thức nấu ăn ghi từng bước: bước nào đổi nguyên liệu thì từ bước đó trở đi phải nấu lại.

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

## 2. Các lệnh hay dùng?

| Lệnh | Làm gì |
|---|---|
| `FROM` | chọn image nền |
| `RUN` | chạy lệnh **lúc build** (cài gói, build code) |
| `COPY` | chép file vào image (dùng thay `ADD`) |
| `ENV` / `ARG` | `ENV` có cả lúc chạy; `ARG` chỉ lúc build |
| `CMD` / `ENTRYPOINT` | chạy **lúc container start** |

`ENTRYPOINT` là chương trình chính; `CMD` là tham số mặc định, override dễ. Luôn viết **dạng mảng JSON**, nếu không JVM chạy qua shell và không nhận tín hiệu tắt.

## 3. Build nhanh thế nào?

- Thêm **`.dockerignore`** (`.git`, `node_modules`) để không gửi thừa file.
- Chép `pom.xml` và tải thư viện **trước**, chép code **sau**: sửa code không phải tải lại thư viện.

## Câu hỏi nối tiếp

- **`EXPOSE` có mở cổng ra host không?** Không, chỉ là ghi chú; mở bằng `-p`.
- **Xoá file ở lệnh sau có làm image nhỏ đi?** Không; tải, dùng, xoá phải nằm trong cùng một `RUN`.
- **Cần token lúc build (repo Maven riêng)?** `RUN --mount=type=secret`; `ARG` và `ENV` còn lại trong `docker history`.
- **Bẫy:** "Đặt `COPY . .` lên đầu cho gọn." Sửa một dòng code là mọi bước sau, kể cả tải thư viện, chạy lại.
