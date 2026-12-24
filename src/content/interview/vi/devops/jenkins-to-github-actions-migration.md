---
title: "Vì sao nhiều team chuyển từ Jenkins sang GitHub Actions hoặc GitLab CI? Chuyển thế nào cho an toàn?"
level: senior
access: pro
order: 1090
subtopic: ci-servers
tags: [jenkins, github-actions, gitlab-ci, ci-cd, migration]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-vs-github-actions-vs-jenkins, jenkins-shared-library-parallel-post, github-actions-spring-boot-pipeline]
quiz:
  question: "Team chuyển 40 pipeline Jenkins sang GitHub Actions. Cách ít rủi ro nhất?"
  options:
    - "Tắt Jenkins cuối tuần, viết lại tất cả trong một PR lớn"
    - "Chạy công cụ chuyển đổi tự động rồi tắt Jenkins ngay"
    - "Giữ Jenkins mãi, chỉ dùng Actions cho repo mới"
    - "Chuyển từng nhóm repo, chạy song song hai bên một thời gian, so kết quả rồi mới tắt job Jenkins"
  answer: 3
  why: "Chạy song song chứng minh pipeline mới cho cùng kết quả trước khi bỏ cái cũ. Công cụ như GitHub Actions Importer chỉ cho bản nháp; secret, agent đặc biệt và bước deploy vẫn phải soát tay."
  wrong:
    - "Viết lại 40 pipeline một lần thì không có gì để so kết quả, và hỏng là không còn Jenkins để quay về."
    - "Bản chuyển tự động chỉ là bản nháp: secret, agent đặc biệt, bước deploy hay sai, mà Jenkins đã tắt thì hết đường lui."
    - "An toàn trước mắt, nhưng không phải là chuyển: 40 pipeline cũ vẫn ở Jenkins và team nuôi hai hệ thống CI mãi."
---

## Trả lời ngắn

Jenkins **tự host**: tự lo nâng cấp, plugin, bảo mật, backup. Actions, GitLab CI có runner sẵn, gắn với PR. Cách chuyển: **từng nhóm**, **chạy song song**, rồi mới tắt.

| Jenkins | GitHub Actions |
|---|---|
| Jenkinsfile (Groovy) | `.github/workflows/*.yml` |
| agent, label | `runs-on`, self-hosted runner |
| stage | job |
| shared library | reusable workflow, composite action |
| Credentials | secrets, OIDC |
| `input` | environment có người duyệt |

**3 ý phải nói:**

1. Lý do chính: chi phí vận hành.
2. Ánh xạ khái niệm, không dịch từng dòng.
3. Chạy song song, chuyển dần.

## 1. Kế hoạch chuyển

Như chuyển nhà: chuyển từng phòng, ở nhà mới thấy ổn mới trả nhà cũ.

1. Kiểm kê: job nào còn dùng, plugin, secret, agent đặc biệt.
2. Làm mẫu 1–2 repo điển hình, viết reusable workflow cho phần chung.
3. Chạy song song: Actions build và test, Jenkins vẫn deploy; so artifact và thời gian.
4. Chuyển deploy, tắt job Jenkins, cuối cùng tắt controller.

## 2. Khi nào nên ở lại Jenkins?

- Build cần máy đặc biệt trong mạng nội bộ không ra Internet.
- Pipeline nhiều logic Groovy mà team đã quen, chi phí viết lại lớn hơn lợi ích.

## Câu hỏi nối tiếp

- **Secret chuyển sao?** Không copy key dài hạn; deploy lên cloud đổi sang OIDC.
- **So ba công cụ?** Xem [GitLab CI, GitHub Actions hay Jenkins](https://steelreed.com/interview/devops/gitlab-ci-vs-github-actions-vs-jenkins/).
- **Bẫy:** "Actions miễn phí nên rẻ hơn." Repo private tính theo phút; build nặng vẫn tốn, có khi phải tự host runner.
