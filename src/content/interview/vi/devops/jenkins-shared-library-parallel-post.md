---
title: "Jenkins: shared library dùng khi nào? Viết `parallel` và `post` trong Jenkinsfile thế nào?"
level: mid
access: pro
order: 1070
subtopic: ci-servers
tags: [jenkins, ci-cd, pipeline]
posts: [ci-cd-pipeline-cho-backend]
related: [jenkins-declarative-pipeline-basics, jenkins-agents-kubernetes-pods, jenkins-to-github-actions-migration]
quiz:
  question: "30 repo có Jenkinsfile gần giống nhau, sửa một bước phải sửa 30 chỗ. Cách đúng?"
  options:
    - "Để Jenkinsfile mẫu trên wiki cho mọi người tự cập nhật"
    - "Đưa bước chung vào shared library, Jenkinsfile gọi `@Library('ci-lib@v1')`"
    - "Gộp 30 repo thành một repo"
    - "Viết một job freestyle chạy cho cả 30 repo"
  answer: 1
  why: "Shared library là repo Groovy dùng chung; Jenkinsfile chỉ gọi hàm. Sửa một chỗ, ghim phiên bản theo tag để thay đổi không làm hỏng cả 30 repo cùng lúc."
  wrong:
    - "Vẫn là 30 bản copy. Mỗi lần sửa phải trông vào từng người tự cập nhật repo của mình."
    - "Đổi cả cách tổ chức code chỉ để dùng chung pipeline là quá tay. Shared library làm được mà repo giữ nguyên."
    - "Job freestyle cấu hình trên UI, không được version cùng code, và mất pipeline theo nhánh của từng repo."
---

## Trả lời ngắn

**Shared library**: repo Groovy chung, nhiều Jenkinsfile gọi lại. **`parallel`** chạy nhiều stage cùng lúc. **`post`** chạy sau cùng theo kết quả: `always`, `success`, `failure`, rồi `cleanup` ở cuối.

| Khối | Dùng cho |
|---|---|
| `@Library('ci-lib@v1.2') _` | nạp thư viện, ghim phiên bản |
| `parallel { ... }` | test, lint, scan cùng lúc |
| `failFast true` | một nhánh hỏng thì dừng nhánh khác |
| `post { failure { ... } }` | báo chat khi hỏng |
| `post { cleanup { ... } }` | dọn workspace sau cùng |

**3 ý phải nói:**

1. Logic chung vào library, ghim tag.
2. `parallel` rút ngắn pipeline.
3. `post` báo kết quả và dọn dẹp.

## 1. Ví dụ

Shared library như công thức chung của chuỗi quán: đổi một lần, mọi chi nhánh làm theo.

```groovy
@Library('ci-lib@v1.2') _
pipeline {
  agent any
  stages {
    stage('Checks') {
      failFast true
      parallel {
        stage('Unit') { steps { sh './mvnw -B test' } }
        stage('Lint') { steps { sh './mvnw -B checkstyle:check' } }
      }
    }
    stage('Deploy') { steps { deployApp(env: 'staging') } } // vars/deployApp.groovy
  }
  post {
    failure { slackSend channel: '#ci', message: "Hỏng: ${env.JOB_NAME} #${env.BUILD_NUMBER}" }
    cleanup { cleanWs() }
  }
}
```

## 2. Lưu ý gì?

- Ghim tag, đừng dùng `@main`: sửa thư viện không làm đỏ mọi repo cùng lúc.
- Thư viện global chạy ngoài sandbox: chỉ người tin cậy được merge.
- Hai nhánh `parallel` dùng chung workspace: đừng cùng ghi một file.

## Câu hỏi nối tiếp

- **Test shared library thế nào?** JenkinsPipelineUnit chạy test Groovy không cần Jenkins.
- **`parallel` có luôn nhanh hơn?** Chỉ khi đủ executor và CPU; thiếu thì vẫn xếp hàng.
- **Bẫy:** `cleanWs()` trong `always` rồi đọc báo cáo test trong `failure`: `always` chạy trước nên file đã mất; dọn trong `cleanup`.
