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

Tag `@v4` trỏ lại được. Ai chiếm repo action có thể trỏ nó sang code độc chạy với secret của job. Commit SHA thì cố định.

| Cách ghim | Đổi được sau khi bạn duyệt? | Dùng khi |
| --- | --- | --- |
| `@main` | có, mỗi commit | không bao giờ |
| `@v4` (tag) | có, ai có quyền ghi | action chính chủ GitHub (`actions/*`) nếu chấp nhận rủi ro |
| `@<SHA 40 ký tự>` | không | action bên thứ ba, mặc định |

**3 ý phải nói:**

1. Tag đổi được, SHA thì không.
2. Action chạy với token và secret của job.
3. Ghim SHA, cập nhật bằng Dependabot.

## 1. Vụ tj-actions: tag trỏ sang commit in secret ra log

Tháng 3/2025, tag của action `tj-actions/changed-files` bị trỏ sang một commit in secret ra log CI, trong khi hơn 23.000 repo đang dùng nó. Workflow của họ không đổi, nhưng lần chạy nào runner cũng tải code mà tag đang trỏ tới ([báo cáo của StepSecurity](https://www.stepsecurity.io/blog/harden-runner-detection-tj-actions-changed-files-action-is-compromised)).

Repo private cũng bị, vì action vẫn được tải từ repo bị chiếm.

## 2. Ghim SHA đủ 40 ký tự và để Dependabot nâng bản

```yaml
permissions:
  contents: read      # quyền tối thiểu cho GITHUB_TOKEN
steps:
  - uses: some-org/changed-files@9f3c2e1b7a4d5c6e8f0a1b2c3d4e5f6a7b8c9d0e # v46.0.1
```

Ghi chú `# v46.0.1` cho biết SHA ứng với bản nào. Khai `package-ecosystem: github-actions` cho Dependabot để nó mở PR khi có bản mới. Trong Settings, bật thêm tuỳ chọn chỉ cho chạy action đã ghim SHA.

## 3. Phần mà ghim SHA không bảo vệ được

SHA chỉ khoá code của action bạn gọi. Nếu action đó gọi action khác hoặc kéo image Docker theo tag, phần bên trong vẫn đổi được. Vì vậy cần thêm hai việc:

- Để secret deploy trong environment có người duyệt.
- Thay access key dài hạn bằng OIDC, token sớm hết hạn.

## Câu hỏi nối tiếp

- **AI viết workflow dùng `@main` thì sao?** Yêu cầu sửa, vì commit mới nào của họ cũng chạy trong CI của bạn.
- **Pipeline đầy đủ cho Spring Boot?** Xem [Pipeline GitHub Actions cho Spring Boot](https://steelreed.com/interview/devops/github-actions-spring-boot-pipeline/).
- **Bẫy:** Ghim SHA rồi bỏ đó thì không nhận được bản vá bảo mật. Vẫn phải nâng bản qua PR được duyệt.
