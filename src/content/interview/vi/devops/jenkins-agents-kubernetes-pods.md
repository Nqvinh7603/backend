---
title: "Jenkins: controller, agent và executor là gì? Vì sao chạy agent dạng pod trên Kubernetes?"
level: mid
access: pro
order: 1060
subtopic: ci-servers
tags: [jenkins, ci-cd, kubernetes]
posts: [ci-cd-pipeline-cho-backend, kubernetes-cho-backend-dev]
related: [jenkins-declarative-pipeline-basics, jenkins-shared-library-parallel-post, gitlab-runner-executors-tags]
quiz:
  question: "Jenkins có 2 agent cố định, mỗi agent 2 executor. Giờ cao điểm 15 build xếp hàng, ban đêm máy rảnh. Cách hợp lý?"
  options:
    - "Tăng executor trên controller lên 10"
    - "Mua thêm 5 agent chạy 24/7"
    - "Dùng Kubernetes plugin: mỗi build một pod agent, xong thì xoá"
    - "Cho build chạy tuần tự để đỡ tốn máy"
  answer: 2
  why: "Agent pod co giãn theo số build: có build thì tạo pod, xong thì xoá, môi trường sạch mỗi lần. Chạy build trên controller làm nó nặng và đọc được secret của Jenkins."
  wrong:
    - "Build trên controller giành CPU, RAM với chính Jenkins và chạm được secret của nó; controller nên để 0 executor."
    - "Hết hàng chờ giờ cao điểm, nhưng ban đêm càng nhiều máy rảnh mà vẫn trả tiền."
    - "Chạy tuần tự làm hàng chờ dài thêm, trong khi vấn đề là thiếu chỗ chạy lúc cao điểm."
---

## Trả lời ngắn

**Controller** điều phối. **Agent** là máy chạy build. **Executor** là một chỗ chạy build trên agent. Agent cố định tốn tiền lúc rảnh, thiếu lúc đông; **agent pod** trên Kubernetes tạo khi cần, xoá khi xong.

| | Agent cố định | Agent pod |
|---|---|---|
| Lúc rảnh | vẫn trả tiền | gần như 0 |
| Môi trường | dùng lâu, dễ bẩn | sạch mỗi build |
| Tool | cài sẵn trên máy | mỗi container một tool |
| Hợp với | build cần máy đặc biệt | đa số build Java, Node |

**3 ý phải nói:**

1. Controller để 0 executor.
2. Executor là số build chạy song song.
3. Agent pod co giãn và sạch.

## 1. Jenkinsfile dùng agent pod

Như gọi xe công nghệ thay vì nuôi đội xe riêng: cần thì gọi, xong thì trả.

```groovy
pipeline {
  agent {
    kubernetes {
      yaml '''
        spec:
          containers:
          - name: maven
            image: maven:3.9-eclipse-temurin-21
            command: [sleep]
            args: [infinity]
      '''
    }
  }
  stages {
    stage('Build') {
      steps { container('maven') { sh 'mvn -B verify' } }
    }
  }
}
```

## 2. Cần để ý gì?

- Pod mới không có cache Maven: dùng Nexus làm proxy hoặc mount volume.
- Đặt requests/limits cho pod build, không thì build ăn hết node.
- Agent phải kết nối được về controller.

## Câu hỏi nối tiếp

- **Vì sao controller 0 executor?** Build chạy trên controller đọc được file cấu hình và secret của Jenkins.
- **Label để làm gì?** `agent { label 'docker' }` chọn nhóm agent có đúng tool.
- **Bẫy:** "Thêm executor là nhanh hơn." Agent 4 CPU mà 10 executor thì các build tranh CPU, cùng chậm.
