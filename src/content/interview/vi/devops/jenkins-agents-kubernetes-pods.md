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

Controller điều phối, agent là máy chạy build, executor là một chỗ chạy trên agent. Agent cố định lúc rảnh vẫn tốn tiền, lúc đông lại thiếu. Agent pod tạo khi có build, xong thì xoá.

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

## 1. Agent cố định thiếu executor lúc cao điểm

Hai agent, mỗi agent 2 executor, vậy cùng lúc chạy được 4 build. Giờ cao điểm có 15 build thì 11 cái đứng chờ. Mua thêm máy thì ban đêm chúng nằm không mà vẫn tốn tiền.

Kubernetes plugin tạo cho mỗi build một pod. Cluster còn chỗ thì cả 15 build cùng chạy, hết build thì hết pod.

## 2. Khai báo agent pod trong Jenkinsfile

```groovy
pipeline {
  agent {
    kubernetes {
      yaml '''
        spec:
          containers:
          - name: maven
            image: maven:3.9-eclipse-temurin-25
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

Plugin tự thêm một container để nối về controller. Container `maven` chỉ chạy `sleep` để giữ pod sống, còn lệnh `mvn` được đưa vào nhờ khối `container('maven')`. Cần thêm Node hay công cụ khác thì khai thêm container.

## 3. Cache thư viện Maven cho agent pod

Pod nào cũng bắt đầu với cache trống, nên build chậm hơn trên agent cố định. Đặt Nexus làm proxy trong mạng, hoặc mount một volume làm cache. Nhớ khai requests và limits cho container build, không thì một build nặng chiếm hết tài nguyên node.

## Câu hỏi nối tiếp

- **Vì sao controller để 0 executor?** Build chạy trên controller giành CPU với Jenkins và đọc được file cấu hình, secret của nó.
- **Label để làm gì?** `agent { label 'docker' }` chọn nhóm agent có đúng công cụ job cần.
- **Bẫy:** Thấy hàng chờ dài liền tăng executor. Agent 4 CPU mà đặt 10 executor thì các build tranh nhau CPU và cùng chậm.
