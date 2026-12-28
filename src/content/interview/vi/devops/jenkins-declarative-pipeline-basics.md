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

Jenkinsfile nằm trong repo và mô tả pipeline: `agent` là chạy trên máy nào, `stages` là các chặng, `steps` là lệnh, `post` là việc làm sau cùng. Secret lấy từ Jenkins Credentials, `input` dừng lại chờ người duyệt.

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

## 1. Jenkinsfile có test và duyệt deploy

Với file dưới, Jenkins tìm agent có label `linux` và chạy `./mvnw -B verify`. Test xanh và nhánh là `main` thì sang `Deploy`, hiện nút duyệt và chờ người bấm.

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

SSH key được mã hoá trong Jenkins Credentials, chỉ hiện ra thành file tạm trong khối `withCredentials`. Repo chỉ chứa cái tên `prod-ssh`. Khối `post { always }` chạy cả khi test đỏ, nên vẫn có báo cáo test.

## 2. Declarative hay scripted pipeline

Chọn declarative. Khung cố định nên dễ đọc, Jenkins bắt lỗi cú pháp trước khi chạy. Scripted là Groovy tự do, linh hoạt nhưng dễ sai. Đoạn nào lặp ở nhiều repo thì đưa vào shared library.

## 3. Nâng cấp, backup và vá plugin Jenkins

Jenkins tự host nên nâng cấp, backup và vá plugin là việc của bạn; plugin cũ là nguồn lỗ hổng hay gặp. Chưa có Jenkins thì xem [câu so sánh](https://steelreed.com/interview/devops/gitlab-ci-vs-github-actions-vs-jenkins/) trước khi dựng.

## Câu hỏi nối tiếp

- **Multibranch pipeline là gì?** Jenkins tự tạo job cho mỗi nhánh có Jenkinsfile. `when { branch }` cần kiểu job này.
- **`input` chờ duyệt có giữ executor không?** Có, nếu stage đang có agent. Đặt `agent none` ở đầu, tách bước duyệt ra stage không có agent và bọc `timeout`.
- **Bẫy:** Viết `sh "echo $PASS | docker login ..."` với nháy kép. Groovy chèn mật khẩu thật vào lệnh trước khi giao cho shell, nên nó có thể lộ trên agent. Dùng nháy đơn để shell tự đọc biến.
