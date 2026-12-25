---
title: "Vì sao nên ghim GitHub Action bên thứ ba theo commit SHA thay vì `@v4`?"
level: mid
access: pro
order: 970
subtopic: delivery
tier: extended
tags: [github-actions, supply-chain, ci, security]
posts: [ci-cd-pipeline-cho-backend]
related: [github-actions-spring-boot-pipeline, secrets-management-ci-kubernetes, merge-queue-two-green-prs-break-main]
quiz:
  question: "Workflow dùng `uses: some-org/changed-files@v45`. Kẻ tấn công chiếm repo action và trỏ tag `v45` sang commit độc. Lần chạy CI kế tiếp?"
  options:
    - "Chạy code độc với quyền và secret của job, vì tag đổi được còn workflow không đổi"
    - "GitHub chặn vì tag đã bị đổi"
    - "Vẫn chạy bản cũ vì GitHub cache action theo tag"
    - "Không sao nếu repo của mình để private"
  answer: 0
  why: "Tag Git chỉ là con trỏ, chủ repo action (hoặc kẻ chiếm được nó) trỏ lại lúc nào cũng được. Sự cố tj-actions/changed-files tháng 3/2025 đúng như vậy: hơn 23.000 repo dùng action này và secret bị in ra log CI. Commit SHA thì không đổi được."
  wrong:
    - "Tag Git trỏ lại được là chuyện bình thường; mặc định GitHub không chặn việc đó."
    - "Mỗi job tải action theo ref ngay lúc chạy, nên tag trỏ đâu thì chạy code đó."
    - "Repo private vẫn tải action từ repo bị chiếm và chạy nó với secret của mình."
---

## Trả lời ngắn

Tag `@v4` là **con trỏ đổi được**: ai chiếm repo action là trỏ sang code độc, chạy với **secret của job**. **Commit SHA** không đổi được.

| Cách ghim | Đổi được sau khi bạn duyệt? | Dùng khi |
| --- | --- | --- |
| `@main` | có, mỗi commit | không bao giờ |
| `@v4` (tag) | có, ai có quyền ghi | action chính chủ GitHub (`actions/*`) nếu chấp nhận rủi ro |
| `@<SHA 40 ký tự>` | không | action bên thứ ba, mặc định |

**3 ý phải nói:**

1. Tag đổi được, SHA thì không.
2. Action chạy với token và secret của job.
3. Ghim SHA, cập nhật bằng Dependabot.

## 1. Viết thế nào?

Giống ký hợp đồng theo bản đã đọc, không theo "bản mới nhất bên kia gửi".

```yaml
permissions:
  contents: read      # quyền tối thiểu cho GITHUB_TOKEN
steps:
  - uses: some-org/changed-files@9f3c2e1b7a4d5c6e8f0a1b2c3d4e5f6a7b8c9d0e # v46.0.1
```

Ghi chú `# v46.0.1` để người đọc biết bản nào; Dependabot (`package-ecosystem: github-actions`) mở PR khi có bản mới.

## 2. Thêm lớp chặn

- Bật tuỳ chọn **chỉ cho phép action đã ghim SHA** trong Settings của tổ chức hoặc repo.
- Secret deploy để trong **environment** có người duyệt, job test không đọc được.
- Thay access key dài hạn bằng **OIDC** để token hết hạn sau vài phút.
- Ghim SHA chỉ khoá action bạn gọi: action đó gọi action khác theo tag, hoặc kéo image Docker theo tag, thì phần đó vẫn đổi được.

## Câu hỏi nối tiếp

- **AI viết workflow dùng `@main`?** Trả lại; đó là chạy code người khác sửa lúc nào cũng được.
- **Pipeline đầy đủ cho Spring Boot?** Xem [Pipeline GitHub Actions cho Spring Boot](https://steelreed.com/interview/devops/github-actions-spring-boot-pipeline/).
- **Ví dụ thật?** tj-actions/changed-files, tháng 3/2025: tag bị trỏ sang commit in secret ra log CI ([báo cáo của StepSecurity](https://www.stepsecurity.io/blog/harden-runner-detection-tj-actions-changed-files-action-is-compromised)).
- **Bẫy:** "Ghim SHA rồi thì không phải cập nhật." Vẫn phải nâng bản để nhận bản vá, qua PR có duyệt.
