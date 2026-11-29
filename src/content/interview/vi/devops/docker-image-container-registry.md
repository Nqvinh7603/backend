---
title: "Docker image khác container thế nào, và registry, tag, push/pull hoạt động ra sao?"
level: junior
access: free
order: 220
subtopic: docker
tags: [docker, image, container, registry]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, dockerfile-spring-boot-best-practices, ci-cd-pipeline-stages-spring-boot]
---

## Trả lời ngắn

**Image** là **khuôn đóng gói chỉ đọc**: hệ điều hành tối thiểu, runtime, thư viện, ứng dụng, xếp thành nhiều **layer**. **Container** là **một lần chạy** của image: image cộng thêm **một layer ghi tạm** và một process đang chạy. Một image tạo được nhiều container; xoá container không ảnh hưởng image. **Registry** (Docker Hub, GHCR, ECR, Harbor) là nơi lưu và chia sẻ image, giống GitHub cho source code: `docker push` đẩy lên, `docker pull` kéo về.

## 1. Image và container khác nhau ở đâu?

| Tiêu chí | Image | Container |
|---|---|---|
| Bản chất | Khuôn tĩnh, read-only | Process đang chạy + layer ghi |
| Tạo bằng | `docker build`, `docker pull` | `docker run <image>` |
| Số lượng | Một | Nhiều từ cùng một image |
| Xoá | `docker rmi` | `docker rm` |

Hình dung: image là **bộ cài** IntelliJ, container là IntelliJ **đang mở**; mở ba cửa sổ là ba container.

## 2. Lệnh hằng ngày?

```bash
docker pull postgres:18                     # kéo image về
docker run -d --name pg -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:18
docker ps -a                                # container đang chạy và đã dừng
docker logs -f pg                           # xem log
docker exec -it pg psql -U postgres         # chạy lệnh trong container
docker stop pg && docker rm pg              # dừng rồi xoá container
```

## 3. Tên image và tag gồm những gì?

```text
ghcr.io/shop/order-service:1.4.0
└registry┘ └repository──────┘ └tag┘
```

- Không ghi registry thì mặc định là **Docker Hub**.
- **Tag đổi được**: `1.4` hôm nay và tuần sau có thể là hai image khác nhau.
- **Digest** (`@sha256:…`) là định danh **không đổi** theo nội dung.

## 4. Push lên registry thế nào?

```bash
docker login ghcr.io
docker build -t ghcr.io/shop/order-service:1.4.0 .
docker push ghcr.io/shop/order-service:1.4.0
```

Tag sẵn đúng tên registry khi build, hoặc `docker tag` lại trước khi push.

## Tóm tắt

- Image: khuôn read-only nhiều layer; container: lần chạy có layer ghi.
- Một image, nhiều container.
- Tên = registry/repository:tag; digest mới là bất biến.
- Push/pull qua registry như git push/pull.

## Câu hỏi nối tiếp

- **Dữ liệu trong container có giữ lại không?** Không: layer ghi mất khi xoá container. Dữ liệu cần giữ đặt trong **volume**.
- **Vì sao không dùng tag `latest`?** Không biết đang chạy bản nào, rollback khó; production nên gắn version cụ thể hoặc digest.
- **Bẫy:** "Sửa file trong container đang chạy là sửa image." Thay đổi chỉ nằm ở layer ghi của container đó; image và container khác không đổi.

::::deep[Layer, cache khi build và chọn registry cho production]
Mỗi lệnh `COPY`, `RUN` trong Dockerfile tạo một layer; layer giống nhau được **dùng chung** giữa các image và được **cache** khi build lại, nên đặt thứ ít đổi (thư viện) trước thứ hay đổi (code). Khi pull, Docker chỉ tải layer máy chưa có.

Production thường dùng registry riêng (ECR, GCR/Artifact Registry, GHCR, Harbor) thay vì Docker Hub: gần cụm, có phân quyền theo đội, quét lỗ hổng, và không vướng **giới hạn số lần pull** của Docker Hub với client chưa đăng nhập. Image công khai hay dùng (postgres, redis) nên được mirror vào registry nội bộ.
::::
