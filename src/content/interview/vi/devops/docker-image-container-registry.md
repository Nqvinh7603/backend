---
status: hidden
title: "Docker image khác container thế nào, và registry, tag, push/pull hoạt động ra sao?"
level: junior
access: pro
order: 320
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
  wrong:
    - "Image chỉ đọc; container ghi vào layer riêng của nó nên image không đổi."
    - "Hai container không dùng chung layer ghi, dù container cũ còn chạy hay đã dừng."
    - "Sửa file trong container không đụng tới image, nên digest giữ nguyên và container mới chạy bình thường."
---

## Trả lời ngắn

**Image** là **khuôn chỉ đọc** gồm nhiều lớp; **container** là **một lần chạy** của image, có thêm **lớp ghi tạm**. **Registry** (Docker Hub, GHCR, ECR) lưu và chia sẻ image, giống GitHub cho code.

```mermaid
flowchart TD
  D["Dockerfile"] -->|"docker build"| I["Image read-only<br/>nhiều layer"]
  I -->|"docker push"| R["Registry"]
  R -->|"docker pull"| I2["Image trên máy khác"]
  I2 -->|"docker run"| C1["Container 1 + layer ghi"]
  I2 -->|"docker run"| C2["Container 2 + layer ghi"]
```


**3 ý phải nói:**

1. Một image, nhiều container.
2. Sửa trong container không đổi image.
3. Tag đổi được, digest thì không.

## 1. Image và container khác nhau ở đâu?

Giống bộ cài IntelliJ và IntelliJ đang mở: một bộ cài mở được nhiều cửa sổ, đóng cửa sổ không làm hỏng bộ cài.

| | Image | Container |
|---|---|---|
| Bản chất | khuôn tĩnh, chỉ đọc | process đang chạy + lớp ghi |
| Tạo bằng | `docker build`, `docker pull` | `docker run <image>` |
| Xoá | `docker rmi` | `docker rm` |

Sửa file trong container chỉ đổi lớp ghi của container đó; container mới từ cùng image vẫn thấy file gốc. Muốn đổi lâu dài thì sửa Dockerfile và build lại.

## 2. Tên image gồm những gì?

```text
ghcr.io/shop/order-service:1.4.0
└registry┘ └repository──────┘ └tag┘
```

- Không ghi registry thì mặc định là Docker Hub.
- **Tag đổi được**: `1.4` hôm nay và tuần sau có thể là hai image khác nhau.
- **Digest** (`@sha256:…`) tính theo nội dung, **không đổi**.

## 3. Đẩy lên registry thế nào?

```bash
docker login ghcr.io
docker build -t ghcr.io/shop/order-service:1.4.0 .
docker push ghcr.io/shop/order-service:1.4.0
```

## Câu hỏi nối tiếp

- **Dữ liệu trong container có giữ lại không?** Không; xoá container là mất lớp ghi. Dữ liệu cần giữ đặt trong **volume**.
- **Vì sao tránh tag `latest`?** Không biết đang chạy bản nào, rollback khó; production dùng version cụ thể hoặc digest.
- **Build trên Mac chip M, lên server báo `exec format error`?** Sai kiến trúc CPU (arm64 với amd64); build bằng `docker buildx build --platform linux/amd64`.
- **Bẫy:** "Sửa file trong container đang chạy là sửa image." Image và các container khác không đổi.
