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

Jenkins tự host nên team phải lo nâng cấp, plugin, backup. Actions và GitLab CI có runner sẵn, nằm cạnh PR. Chuyển từng nhóm, chạy song song rồi mới tắt.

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
3. So kết quả hai bên trước khi tắt.

## 1. Chi phí vận hành Jenkins controller

Một plugin Jenkins có bản vá bảo mật. Phải có người xem bản vá hợp với phiên bản controller không, hẹn giờ restart, rồi xem job nào lỗi. Đĩa đầy hay backup hỏng cũng là việc của team. Dùng Actions hay GitLab CI bản cloud thì nhà cung cấp lo phần đó.

## 2. Bốn bước chuyển pipeline sang GitHub Actions

1. Kiểm kê job còn dùng, plugin, secret, agent đặc biệt. Job không ai cần thì bỏ luôn.
2. Làm thử một hai repo điển hình, viết reusable workflow cho phần chung.
3. Cho Actions build và test cùng commit với Jenkins, so artifact và thời gian. Jenkins vẫn giữ deploy.
4. Chuyển deploy, tắt job Jenkins của nhóm đó. Xong nhóm cuối mới tắt controller.

GitHub Actions Importer chỉ cho bản nháp. Secret, agent đặc biệt và bước deploy phải soát tay.

## 3. Pipeline nên giữ trên Jenkins

Build cần máy đặc biệt trong mạng nội bộ không ra Internet thì chuyển đi được lợi ít. Pipeline nhiều logic Groovy mà team đã quen cũng vậy: ước công viết lại trước, lớn hơn công vận hành Jenkins thì ở lại.

## Câu hỏi nối tiếp

- **Secret chuyển sao?** Không copy key dài hạn; deploy lên cloud đổi sang OIDC.
- **So ba công cụ?** Xem [GitLab CI, GitHub Actions hay Jenkins](https://steelreed.com/interview/devops/gitlab-ci-vs-github-actions-vs-jenkins/).
- **Bẫy:** Tính Actions là miễn phí rồi bất ngờ với hoá đơn. Repo private hết số phút tặng kèm là trả theo phút.
