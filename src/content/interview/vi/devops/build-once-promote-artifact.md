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

Để thứ chạy ở production **đúng là thứ đã test** ở staging. Build lại cho từng môi trường có thể ra image khác (dependency, base image, plugin đổi giữa hai lần build) và mất điểm tựa khi rollback. Theo **12-factor**: **build** tạo artifact bất biến, **release** là artifact + config của một môi trường với id riêng, **run** là chạy release đó; **config khác nhau, image giống hệt**.

## 1. Luồng điển hình thế nào?

1. CI build image **một lần**, tag bằng commit SHA (`order:3f9c2a1`), push, ghi lại **digest** `sha256:...`.
2. Deploy staging bằng **đúng digest đó**, chạy smoke test và integration test.
3. **Promote**: production tham chiếu cùng digest, chỉ đổi config (ConfigMap, Secret, biến môi trường). Tag `prod` hay semver chỉ là nhãn trỏ tới digest đã kiểm.
4. **Rollback** = deploy lại digest trước, tính bằng giây, không cần build.

## 2. Cần gì để làm được?

- Image **không chứa config theo môi trường**: không `application-prod.yml` nhúng URL/mật khẩu, không `-Pprod` lúc build.
- **Tag bất biến**: registry bật immutable tags; deploy theo digest để chắc tuyệt đối.
- **Ký và truy xuất nguồn gốc**: cosign ký image, SBOM, provenance (SLSA) để biết image nào từ commit nào.

## 3. Vì sao tách build, release, run?

- **Không sửa code lúc run** (không SSH vào sửa file).
- Mỗi release có **id** để audit và rollback.
- Bước run đơn giản tới mức scheduler (Kubernetes) **tự restart được bất cứ lúc nào**.

## Tóm tắt

- Build một lần, promote cùng digest qua các môi trường.
- Config tách khỏi image.
- Rollback = deploy lại digest cũ.
- Tag bất biến, ký image, SBOM.

## Câu hỏi nối tiếp

- **Frontend cần API URL lúc build?** Đưa config vào runtime (file `config.json` serve theo môi trường) thay vì nhúng lúc build.
- **Promote bằng gì?** GitOps (Argo CD, Flux): PR đổi digest trong repo manifest, có lịch sử và review.
- **Bẫy:** "Cùng commit thì build lại ra cùng image." Không đúng nếu dependency dùng range hoặc tag base image bị cập nhật.

::::deep[Reproducible build]
Muốn build lại cùng commit ra cùng kết quả: **pin base image theo digest** (`FROM eclipse-temurin:25-jre@sha256:...`), khoá version dependency (không dùng range, có lockfile/BOM), cố định timestamp trong JAR (`project.build.outputTimestamp` của Maven). Dù vậy, build once vẫn là nguyên tắc chính: reproducible build giúp kiểm chứng, không thay việc promote đúng artifact đã test.
::::
