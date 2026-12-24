---
status: hidden
title: "GitLab CI, GitHub Actions hay Jenkins: khi nào chọn cái nào?"
level: mid
access: pro
order: 1080
subtopic: ci-servers
tags: [ci-cd, gitlab-ci, github-actions, jenkins]
posts: [gitlab-ci-cho-spring-boot, ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, github-actions-spring-boot-pipeline, jenkins-declarative-pipeline-basics]
quiz:
  question: "Công ty giữ code trên GitLab tự host trong mạng nội bộ, không được đưa code ra cloud. Team mới cần CI. Chọn gì hợp nhất?"
  options:
    - "GitHub Actions với runner do GitHub host, vì phổ biến nhất"
    - "GitLab CI với runner tự host, nằm sẵn cạnh repo"
    - "Dựng Jenkins mới vì chỉ Jenkins chạy được trong mạng nội bộ"
    - "Bỏ CI, build trên máy dev rồi copy jar lên server"
  answer: 1
  why: "CI nằm cùng chỗ với code là ít việc nhất: GitLab CI có sẵn, runner tự host giữ code trong mạng. Jenkins cũng chạy nội bộ được nhưng thêm một hệ thống phải vận hành."
  wrong:
    - "Runner do GitHub host chạy trên cloud của GitHub, tức code phải rời mạng nội bộ; mà code cũng không nằm trên GitHub."
    - "GitLab Runner tự host cũng chạy trong mạng nội bộ; Jenkins chỉ thêm một hệ thống phải nuôi."
    - "Không CI thì không ai chạy test tự động, và bản build phụ thuộc máy của từng dev."
---

## Trả lời ngắn

**CI đi theo nơi đặt code**: GitHub thì **GitHub Actions**, GitLab thì **GitLab CI**. **Jenkins** hợp khi công ty đã có sẵn, cần plugin đặc thù, và có người vận hành nó.

| | GitHub Actions | GitLab CI | Jenkins |
|---|---|---|---|
| Cấu hình | `.github/workflows/*.yml` | `.gitlab-ci.yml` | `Jenkinsfile` |
| Máy chạy | runner GitHub hoặc tự host | runner GitLab hoặc tự host | agent tự host |
| Mở rộng | Marketplace action | template, component | plugin |
| Ai vận hành | GitHub | GitLab (hoặc bạn nếu tự host) | bạn |

**3 ý phải nói:**

1. Chọn theo nơi đặt code.
2. Jenkins mạnh nhưng tốn công vận hành.
3. Khái niệm giống nhau: job, runner, secret.

## 1. Ba công cụ giống nhau ở đâu?

Giống ba hãng xe: đều có vô lăng, phanh, ga; khác ở chỗ bảo dưỡng. Cả ba có **job** chạy lệnh, **runner/agent** là máy chạy job, **secret** và bước duyệt trước production.

## 2. Khi nào chọn cái nào?

- **GitHub Actions**: repo trên GitHub, dự án mở, cần nhiều action có sẵn.
- **GitLab CI**: repo trên GitLab, tự host trong mạng nội bộ, muốn registry, CI, issue chung một chỗ.
- **Jenkins**: đã có nhiều job Jenkins, hệ thống cũ, cần plugin đặc thù; có người chịu trách nhiệm nâng cấp.

## 3. Đổi công cụ thì mất gì?

Ít, nếu pipeline gọi **script trong repo** (`./mvnw verify`, `./deploy.sh`) thay vì nhồi logic vào YAML. File CI chỉ còn là lớp gọi, đổi công cụ là viết lại vài chục dòng.

## Câu hỏi nối tiếp

- **Runner tự host khi nào?** Cần vào mạng nội bộ, máy mạnh hơn, hoặc phút chạy trên cloud quá đắt.
- **Jenkins đã lỗi thời?** Không; còn nhiều ở ngân hàng, nhưng dự án mới ít chọn.
- **Bẫy:** chọn công cụ theo "cái nào mạnh nhất" thay vì cái team vận hành được.
