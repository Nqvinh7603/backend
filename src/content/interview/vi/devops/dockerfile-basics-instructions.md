---
title: "Dockerfile là gì? Viết một Dockerfile cơ bản gồm những lệnh nào?"
level: junior
access: free
order: 240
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
---

## Trả lời ngắn

**Dockerfile** là công thức dựng image: image nền nào, copy gì, chạy lệnh gì lúc build, và chạy chương trình nào khi container khởi động. `docker build` đọc từ trên xuống, **mỗi lệnh là một bước có cache**.

```mermaid
flowchart TD
  F["FROM: image nền"] --> C["COPY: đưa file vào"]
  C --> R["RUN: chạy lúc build<br/>tạo layer"]
  R --> M["ENV, WORKDIR, USER<br/>chỉ đổi metadata"]
  M --> E["ENTRYPOINT / CMD<br/>chạy lúc start"]
```

**3 ý phải nói:**

1. Chỉ **`RUN`, `COPY`, `ADD`** tạo layer; lệnh nào đổi thì **nó và mọi lệnh sau** phải chạy lại.
2. **`RUN` chạy lúc build**, **`CMD`/`ENTRYPOINT` chạy lúc start**; dùng `COPY` thay `ADD`, `ENTRYPOINT` **dạng exec**.
3. **`.dockerignore`** và **thứ tự lệnh** (thứ ít đổi đặt trước) quyết định tốc độ build.

## 1. Một Dockerfile tối thiểu cho Spring Boot?

```dockerfile
# image nền có sẵn Java 25
FROM eclipse-temurin:25-jre
# thư mục làm việc, tự tạo nếu chưa có
WORKDIR /app
# copy jar từ build context vào image
COPY target/app.jar app.jar
# ghi chú cổng app lắng nghe
EXPOSE 8080
# chương trình chạy khi container start
ENTRYPOINT ["java", "-jar", "app.jar"]
```

```bash
docker build -t shop/order:1.0 .       # "." là build context
docker run -d -p 8080:8080 shop/order:1.0
```

## 2. Các lệnh hay dùng làm gì?

| Lệnh | Làm gì |
|---|---|
| `FROM` | Chọn image nền; có thể nhiều `FROM` (multi-stage) |
| `RUN` | Chạy lệnh **lúc build** (cài gói, build code), kết quả thành layer |
| `COPY` / `ADD` | Đưa file vào image; dùng `COPY`, `ADD` còn tự giải nén tar và tải URL |
| `ENV` / `ARG` | `ENV` có cả lúc chạy; `ARG` chỉ có lúc build |
| `USER` | Chạy bằng user không phải root |
| `CMD` / `ENTRYPOINT` | Chạy **lúc container start** |

## 3. `CMD` khác `ENTRYPOINT` thế nào?

- **`ENTRYPOINT`**: chương trình chính, khó ghi đè (`--entrypoint`).
- **`CMD`**: tham số mặc định; `docker run image <lệnh khác>` thay được ngay.
- Kết hợp: `ENTRYPOINT ["java","-jar","app.jar"]` + `CMD ["--server.port=8080"]`.
- Luôn dùng **dạng exec** (mảng JSON); dạng shell `ENTRYPOINT java -jar app.jar` chạy qua `/bin/sh`, JVM không nhận SIGTERM để tắt êm.

## 4. Build context và cache cần chú ý gì?

- `docker build .` gửi **cả thư mục** cho builder; thêm **`.dockerignore`** (`.git`, `target/` nếu không cần, `node_modules`) để build nhanh và không lọt secret.
- Đặt lệnh **ít thay đổi lên trước** (cài dependency), lệnh hay đổi (copy code) xuống cuối để tận dụng cache.

## Câu hỏi nối tiếp

- **`EXPOSE` có mở cổng ra máy host không?** Không, chỉ là ghi chú; mở bằng `-p` khi `docker run`.
- **Image Spring Boot cho production viết thế nào?** Multi-stage, tách layer, non-root: xem câu Dockerfile nâng cao.
- **Bẫy:** "Mỗi `RUN` riêng cho gọn." `RUN apt-get update` tách khỏi `RUN apt-get install` thì layer update bị cache cũ; gộp chung một `RUN` và dọn cache trong cùng lệnh.

::::deep[Vì sao xoá file ở layer sau không làm image nhỏ đi]
Layer chỉ chồng lên nhau: `RUN curl -o big.tar ...` rồi `RUN rm big.tar` thì file vẫn nằm trong layer đầu, image không nhỏ hơn. Tải, dùng và xoá phải nằm **trong cùng một `RUN`**, hoặc làm ở stage build rồi chỉ `COPY --from=build` kết quả sang stage chạy. Xem kích thước từng layer bằng `docker history <image>`.

Secret cần lúc build (token tải dependency riêng) cũng vậy: `ARG TOKEN` vẫn lộ trong `docker history`. Dùng **BuildKit secret mount**: `RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci`, build bằng `docker build --secret id=npmrc,src=$HOME/.npmrc .`.
::::
