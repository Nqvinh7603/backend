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

Code nằm ở đâu thì dùng CI ở đó: GitHub thì GitHub Actions, GitLab thì GitLab CI. Jenkins hợp khi công ty đã có sẵn và có người vận hành nó.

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

## 1. Cùng một lệnh `./mvnw verify`

Push một commit lên, cả ba làm gần như nhau: đọc file cấu hình trong repo, giao job cho một máy (runner, Jenkins gọi là agent), máy đó kéo code về rồi chạy `./mvnw verify`. Cả ba đều có chỗ cất secret và bước chờ duyệt trước production.

## 2. Repo ở GitLab nội bộ, code không được ra ngoài

GitLab CI có sẵn trong GitLab, chỉ cần cài thêm runner trong mạng là chạy. Jenkins cũng chạy được ở đó, nhưng bạn phải dựng và nuôi thêm một server.

Repo trên GitHub thì cùng lý do đó chọn GitHub Actions.

## 3. Chỗ Jenkins còn hợp lý

Công ty đã có nhiều job Jenkins chạy tốt, hoặc cần plugin mà chỉ Jenkins có. Đổi lại, nâng cấp, plugin và backup đều do bạn lo.

## 4. Để logic trong script của repo

Pipeline chỉ gọi `./mvnw verify` và `./deploy.sh` thì đổi công cụ là viết lại vài chục dòng cấu hình. Nhồi logic vào YAML thì phải viết lại cả logic.

## Câu hỏi nối tiếp

- **Runner tự host khi nào?** Khi job cần vào mạng nội bộ, cần máy mạnh, hoặc phút cloud quá đắt.
- **Jenkins đã lỗi thời chưa?** Chưa, ngân hàng còn dùng nhiều; dự án mới ít chọn.
- **Bẫy:** Chọn cái nhiều tính năng nhất mà không ai biết vận hành, CI hỏng là cả team ngừng deploy.
