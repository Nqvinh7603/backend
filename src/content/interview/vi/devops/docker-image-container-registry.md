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

Image là gói chỉ đọc gồm nhiều layer, chứa app. Container là một lần chạy image, kèm layer ghi riêng. Registry (Docker Hub, GHCR, ECR) là nơi `push` image lên cho máy khác `pull` về.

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

## 1. Image chỉ đọc, container có layer ghi riêng

Vào container bằng `docker exec`, sửa một file cấu hình, app chạy đúng ý. Hôm sau chạy container mới từ cùng image thì file lại như cũ.

Lý do là image không bao giờ bị ghi. Mỗi lần `docker run`, Docker đặt thêm một layer ghi lên trên các layer của image, và bản sửa chỉ nằm ở layer đó. `docker rm` xoá container cùng layer ghi, còn image vẫn nguyên cho tới khi bạn `docker rmi`. Muốn thay đổi còn mãi thì sửa Dockerfile và build lại.

## 2. Registry, repository, tag và digest trong tên image

```text
ghcr.io/shop/order-service:1.4.0
└registry┘ └repository──────┘ └tag┘
```

Bỏ phần registry thì Docker hiểu là Docker Hub. Tag chỉ là cái nhãn, đẩy image khác lên cùng tag là nhãn chuyển sang image mới. Digest (`@sha256:…`) tính từ nội dung, nên cùng digest thì chắc chắn cùng một image.

## 3. Đưa image lên server bằng push và pull

Tag phải mang tên registry, vì `docker push` nhìn vào đó để biết đẩy đi đâu. Trên server chỉ cần `docker pull` đúng tên này.

```bash
docker login ghcr.io
docker build -t ghcr.io/shop/order-service:1.4.0 .
docker push ghcr.io/shop/order-service:1.4.0
```

## Câu hỏi nối tiếp

- **Dữ liệu ghi trong container có còn không?** Còn khi container dừng, mất khi xoá container. Dữ liệu cần giữ thì đặt trong volume.
- **Vì sao tránh tag `latest`?** Không biết đang chạy bản nào, rollback khó; production dùng version cụ thể hoặc digest.
- **Build trên Mac chip M, lên server báo `exec format error`?** Sai kiến trúc CPU (arm64 với amd64); build bằng `docker buildx build --platform linux/amd64`.
- **Bẫy:** Vá lỗi production bằng `docker exec` rồi quên sửa Dockerfile thì lần deploy sau lỗi quay lại, vì container mới tạo từ image cũ.
