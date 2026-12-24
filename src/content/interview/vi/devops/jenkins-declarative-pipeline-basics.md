---
status: hidden
title: "Jenkinsfile kiểu declarative gồm những gì: agent, stages, credentials và bước duyệt tay?"
level: mid
access: pro
order: 1050
subtopic: ci-servers
tags: [jenkins, ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-vs-github-actions-vs-jenkins, secret-committed-to-repo]
quiz:
  question: "Jenkinsfile cần mật khẩu registry để push image. Cách nào đúng?"
  options:
    - "Viết mật khẩu vào `environment { PASS = 'abc123' }` cho tiện đọc"
    - "Đặt mật khẩu trong file `.env` commit cùng repo, `sh 'source .env'`"
    - "Lưu trong Jenkins Credentials, gọi qua `withCredentials` hoặc `credentials()`"
    - "Truyền mật khẩu làm tham số build, người bấm tự gõ mỗi lần"
  answer: 2
  why: "Jenkins Credentials mã hoá secret, chỉ đưa vào biến môi trường trong khối cần và che trong log. Viết thẳng vào Jenkinsfile hay `.env` là lộ secret trong Git."
  wrong:
    - "Jenkinsfile nằm trong repo, nên mật khẩu viết ở đó ai đọc được repo cũng thấy, và nằm mãi trong lịch sử Git."
    - "File `.env` đã commit thì secret cũng nằm trong Git y như viết thẳng vào Jenkinsfile."
    - "Phải có người gõ thì pipeline không tự chạy được, và mật khẩu phải chia cho mọi người bấm build."
---

## Trả lời ngắn

**Jenkinsfile** nằm trong repo, mô tả pipeline. Khung declarative: **`agent`** (chạy trên máy nào), **`stages`** (các bước), **`steps`** (lệnh), **`post`** (việc sau cùng). Secret lấy từ **Jenkins Credentials**; **`input`** dừng chờ người duyệt.

| Khối | Làm gì |
|---|---|
| `agent { label 'linux' }` | chọn node chạy job |
| `environment` | biến, `credentials('id')` |
| `when { branch 'main' }` | chỉ chạy ở nhánh nào (multibranch pipeline) |
| `post { always { ... } }` | luôn chạy: báo cáo test, dọn dẹp |

**3 ý phải nói:**

1. Pipeline là code, nằm trong repo.
2. Secret ở Jenkins Credentials.
3. `input` chặn trước production.

## 1. Jenkinsfile tối thiểu?

Giống kịch bản buổi diễn: ai diễn (agent), mấy cảnh (stages), cảnh cuối phải đạo diễn gật đầu (input).

```groovy
pipeline {
  agent { label 'linux' }
  stages {
    stage('Test') { steps { sh './mvnw -B verify' } }
    stage('Deploy') {
      when { branch 'main' }
      steps {
        input message: 'Deploy lên production?'
        withCredentials([sshUserPrivateKey(credentialsId: 'prod-ssh', keyFileVariable: 'KEY')]) {
          sh 'ssh -i "$KEY" deploy@prod ./deploy.sh'
        }
      }
    }
  }
  post { always { junit 'target/surefire-reports/*.xml' } }
}
```

## 2. Declarative khác scripted?

- **Declarative**: khung cố định, dễ đọc, kiểm cú pháp trước khi chạy. Chọn mặc định.
- **Scripted**: Groovy tự do, linh hoạt nhưng khó đọc, dễ viết sai.
- Logic lặp lại giữa nhiều repo: đưa vào **shared library**.

## 3. Ai phải lo cho Jenkins?

Jenkins tự host: bạn lo nâng cấp, plugin, backup, bảo mật. Plugin cũ là nguồn lỗ hổng hay gặp. So với GitLab CI, GitHub Actions xem [câu so sánh](https://steelreed.com/interview/devops/gitlab-ci-vs-github-actions-vs-jenkins/).

## Câu hỏi nối tiếp

- **Build chạy trên controller được không?** Không nên; đặt 0 executor ở controller, job chạy trên agent.
- **Multibranch pipeline?** Jenkins tự tạo job cho mỗi nhánh có Jenkinsfile.
- **`input` chờ duyệt có giữ executor?** Có, nếu stage đang có agent: người duyệt đi vắng là mất một executor. Đặt `agent none` ở đầu, khai agent theo từng stage, bọc `timeout`.
- **Bẫy:** `sh "echo $PASS"` với nháy kép: Groovy chèn secret vào chuỗi trước khi Jenkins che; dùng nháy đơn.
