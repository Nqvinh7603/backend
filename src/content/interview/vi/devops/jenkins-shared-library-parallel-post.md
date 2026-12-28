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

Shared library là repo Groovy chứa các bước chung, Jenkinsfile của từng repo gọi lại. `parallel` chạy nhiều stage cùng lúc. `post` chạy sau cùng, chọn khối theo kết quả build.

| Khối | Dùng cho |
|---|---|
| `@Library('ci-lib@v1.2') _` | nạp thư viện, ghim phiên bản |
| `parallel { ... }` | test, lint, scan cùng lúc |
| `failFast true` | một nhánh hỏng thì dừng nhánh khác |
| `post { failure { ... } }` | báo chat khi hỏng |
| `post { cleanup { ... } }` | dọn workspace sau cùng |

**3 ý phải nói:**

1. Bước chung đưa vào library, ghim tag.
2. `parallel` rút ngắn pipeline khi đủ executor.
3. `post` báo kết quả, dọn ở `cleanup`.

## 1. Dùng chung bước deploy bằng shared library

Ba mươi repo chép cùng một Jenkinsfile thì đổi bước deploy là ba mươi pull request. Đưa bước đó vào `vars/deployApp.groovy` của repo `ci-lib`, mỗi Jenkinsfile chỉ còn một dòng gọi:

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

`Unit` và `Lint` chạy cùng lúc, một bên đỏ thì `failFast` dừng bên kia. Build hỏng ở stage nào thì `post` cũng gửi tin rồi dọn workspace.

## 2. Ghim phiên bản shared library bằng tag

Trỏ vào `main` của thư viện thì một commit lỗi ở đó làm đỏ cả 30 repo ở lần build kế tiếp. Ghim tag thì mỗi repo tự chọn lúc nâng cấp, đổi lại phải đi nâng từng repo.

Thư viện global chạy ngoài sandbox của Jenkins, nên chỉ cho người tin cậy merge vào.

## 3. Xung đột workspace khi chạy `parallel`

Hai nhánh trong ví dụ nằm trên cùng agent nên chung workspace. Ghi khác file thì không sao. Cùng ghi một file, hoặc một nhánh chạy `clean`, thì build đỏ lúc có lúc không. Khi đó cho mỗi nhánh một `agent` riêng.

## Câu hỏi nối tiếp

- **Test shared library thế nào?** JenkinsPipelineUnit chạy test Groovy không cần Jenkins.
- **`parallel` có luôn nhanh hơn?** Chỉ khi đủ executor và CPU; thiếu thì vẫn xếp hàng.
- **Bẫy:** Để `cleanWs()` trong `always` thì khối `failure` chạy sau không còn báo cáo test để đọc. Dọn trong `cleanup`, khối luôn chạy cuối.
