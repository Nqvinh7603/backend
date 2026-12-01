---
title: "Docker image khác container thế nào, và registry, tag, push/pull hoạt động ra sao?"
level: junior
access: free
order: 220
subtopic: docker
tags: [docker, image, container, registry]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, dockerfile-spring-boot-best-practices, ci-cd-pipeline-stages-spring-boot]
quiz:
  question: "Bạn `docker exec` vào container và sửa một file cấu hình. Sau đó chạy một container mới từ cùng image. File trong container mới thế nào?"
  options:
    - "Đã có bản sửa, vì container ghi thẳng vào image"
    - "Đã có bản sửa, nếu container cũ vẫn còn đang chạy"
    - "Vẫn là bản gốc: thay đổi chỉ nằm ở layer ghi của container cũ"
    - "Container mới không chạy được vì image đã đổi digest"
  answer: 2
  why: "Image là read-only; mỗi container có layer ghi riêng, nên sửa trong container không đổi image. Muốn thay đổi bền thì sửa Dockerfile và build lại."
---

## Trả lời ngắn

**Image** là **khuôn read-only** nhiều **layer**; **container** là **một lần chạy** của image, có thêm **layer ghi tạm** và một process. **Registry** (Docker Hub, GHCR, ECR, Harbor) lưu và chia sẻ image, giống GitHub cho code.

```mermaid
flowchart TD
  D["Dockerfile"] -->|"docker build"| I["Image read-only<br/>nhiều layer"]
  I -->|"docker push"| R["Registry"]
  R -->|"docker pull"| I2["Image trên máy khác"]
  I2 -->|"docker run"| C1["Container 1 + layer ghi"]
  I2 -->|"docker run"| C2["Container 2 + layer ghi"]
```

**3 ý phải nói:**

1. **Một image, nhiều container**; sửa file trong container chỉ đổi **layer ghi** của nó, image không đổi.
2. Tên image = **`registry/repository:tag`**; tag đổi được, **digest** `sha256:...` mới là bất biến.
3. **Push/pull** qua registry giống `git push`/`git pull`; xoá container (`docker rm`) không ảnh hưởng image (`docker rmi`).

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

## Câu hỏi nối tiếp

- **Dữ liệu trong container có giữ lại không?** Không: layer ghi mất khi xoá container. Dữ liệu cần giữ đặt trong **volume**.
- **Vì sao không dùng tag `latest`?** Không biết đang chạy bản nào, rollback khó; production nên gắn version cụ thể hoặc digest.
- **Bẫy:** "Sửa file trong container đang chạy là sửa image." Thay đổi chỉ nằm ở layer ghi của container đó; image và container khác không đổi.

::::deep[Layer, cache khi build và chọn registry cho production]
Mỗi lệnh `COPY`, `RUN` trong Dockerfile tạo một layer; layer giống nhau được **dùng chung** giữa các image và được **cache** khi build lại, nên đặt thứ ít đổi (thư viện) trước thứ hay đổi (code). Khi pull, Docker chỉ tải layer máy chưa có.

Production thường dùng registry riêng (ECR, GCR/Artifact Registry, GHCR, Harbor) thay vì Docker Hub: gần cụm, có phân quyền theo đội, quét lỗ hổng, và không vướng **giới hạn số lần pull** của Docker Hub với client chưa đăng nhập. Image công khai hay dùng (postgres, redis) nên được mirror vào registry nội bộ.
::::
