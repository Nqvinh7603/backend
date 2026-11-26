---
title: "Vì sao nên build image một lần rồi promote qua các môi trường? Build, release, run khác nhau thế nào?"
level: mid
access: free
order: 130
tags: [ci-cd, artifact, twelve-factor]
posts: [ci-cd-pipeline-cho-backend, twelve-factor-app]
related: [ci-cd-pipeline-stages-spring-boot, twelve-factor-app-spring-boot, dockerfile-spring-boot-best-practices]
---

## Trả lời ngắn

Để thứ chạy ở production đúng là thứ đã được test ở staging. Build lại cho từng môi trường có thể ra image khác (dependency, base image, plugin đổi giữa hai lần build) và làm mất điểm tựa khi rollback. Theo 12-factor: build tạo artifact bất biến, release là artifact + config của một môi trường với id riêng, run là chạy release đó; config khác nhau, image giống hệt nhau.

## Giải thích sâu

### Luồng điển hình

1. CI build image một lần, tag bằng commit SHA (`order:3f9c2a1`), push lên registry, ghi lại digest `sha256:...`.
2. Deploy staging bằng đúng digest đó, chạy smoke test và integration test.
3. Promote: production tham chiếu cùng digest, chỉ đổi config (ConfigMap, Secret, biến môi trường). Tag `prod` hay semver chỉ là nhãn trỏ tới digest đã kiểm.
4. Rollback = deploy lại digest trước, tính bằng giây, không cần build.

### Điều kiện để làm được

- Image không chứa config theo môi trường: không `application-prod.yml` có URL/mật khẩu nhúng sẵn, không `-Pprod` lúc build.
- Tag bất biến: registry bật immutable tags; deploy theo digest để chắc chắn tuyệt đối.
- Ký và truy xuất nguồn gốc: cosign ký image, SBOM, provenance (SLSA) để biết image nào build từ commit nào.

### Vì sao tách build/release/run

Không sửa code lúc run (không SSH vào sửa file), mỗi release có id để audit và rollback, và bước run đơn giản đến mức scheduler (Kubernetes) tự restart được bất cứ lúc nào.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Frontend cần API URL lúc build thì sao?" — đưa config vào runtime (file `config.json` được serve theo môi trường) thay vì nhúng lúc build.
- GitOps (Argo CD, Flux): promote bằng PR đổi digest trong repo manifest, có lịch sử và review.
- Ý ghi điểm: nhắc reproducible build và việc pin base image theo digest để build có thể tái tạo.
- **Hiểu lầm thường gặp:** cùng commit thì build lại sẽ ra cùng image; không đúng nếu dependency dùng range hoặc base image tag bị cập nhật.
