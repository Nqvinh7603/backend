---
title: "Canary tự động với Argo Rollouts: chia traffic theo bước và tự rollback theo metric thế nào?"
level: senior
access: pro
order: 1170
subtopic: gitops-helm
tags: [argo-rollouts, canary, kubernetes, prometheus, deployment]
posts: [gitops-va-argo-cd]
related: [blue-green-vs-canary-deployment, argocd-app-of-apps-sync-waves, promql-rate-irate-histogram-quantile]
quiz:
  question: "Rollout canary 10% → 50% → 100%, có phân tích tỉ lệ lỗi 5xx từ Prometheus, ngưỡng 1%. Ở bước 10%, lỗi lên 4%. Điều gì xảy ra?"
  options:
    - "Tiếp tục lên 50% vì chỉ 10% người dùng bị ảnh hưởng"
    - "Dừng lại chờ người xem log"
    - "Xoá toàn bộ pod cũ"
    - "Phân tích thất bại, Rollout abort: traffic về bản stable, canary về 0"
  answer: 3
  why: "AnalysisRun chạy query theo chu kỳ; vượt ngưỡng đủ số lần thì thất bại. Rollout abort, đưa toàn bộ traffic về bản stable mà không cần người trực bấm."
  wrong:
    - "Bước tiếp theo chỉ chạy khi phân tích đạt. 4% vượt ngưỡng 1% nên Rollout không lên 50%."
    - "Chờ người là việc của bước `pause` không đặt thời hạn. Phân tích thất bại thì Rollout tự abort, không cần ai bấm."
    - "Pod cũ là bản stable, được giữ lại để nhận toàn bộ traffic. Thứ bị thu về 0 là canary."
---

## Trả lời ngắn

Argo Rollouts thay Deployment bằng Rollout, tăng traffic cho bản mới theo từng bước. Giữa các bước nó chạy query Prometheus; số xấu thì tự abort.

| Thành phần | Vai trò |
|---|---|
| Rollout | như Deployment, thêm các bước canary |
| `setWeight`, `pause` | chia % traffic, chờ |
| AnalysisTemplate | query và ngưỡng đạt |
| Traffic router | Gateway API, Istio, ALB chia % thật |
| abort | quay về bản stable |

**3 ý phải nói:**

1. Mỗi bước canary có kiểm tra.
2. Rollback theo metric, không theo mắt người.
3. Cần traffic router để chia % chính xác.

## 1. AnalysisTemplate tự abort canary khi lỗi vượt ngưỡng

Rollout đang ở `setWeight: 10`, phân tích đạt thì mới lên 50%.

```yaml
strategy:
  canary:
    steps:
      - setWeight: 10
      - analysis: { templates: [{ templateName: error-rate }] }
      - setWeight: 50
      - pause: { duration: 10m }
```

Mỗi phút nó đo tỉ lệ 5xx một lần, ngưỡng 1%. `failureLimit: 2` bỏ qua hai lần xấu; lần thứ ba, khoảng 2 phút sau lần đo đầu, thì phân tích thất bại. Rollout abort: traffic về bản stable, canary về 0.

```yaml
kind: AnalysisTemplate
spec:
  metrics:
    - name: error-rate
      interval: 1m
      count: 5
      failureLimit: 2
      successCondition: result[0] < 0.01
      provider:
        prometheus:
          query: |
            (sum(rate(http_server_requests_seconds_count{app="api",track="canary",status=~"5.."}[2m])) or vector(0))
            / sum(rate(http_server_requests_seconds_count{app="api",track="canary"}[2m]))
```

Thiếu `count` thì phép đo chạy mãi, canary kẹt ở 10%. `or vector(0)` để query trả 0 khi chưa có lỗi 5xx nào.

## 2. Chia traffic bằng router hay bằng số pod

Không có traffic router, Rollout chia theo số pod: 1 trong 10 pod là 10%, còn 3 pod thì không chia nổi. Hai bản chạy cùng lúc trên một database nên migration phải tương thích ngược.

## 3. Phân tích canary khi service ít request

5 request mỗi phút thì cửa sổ `[2m]` có 10 request, một lỗi đã là 10%. Phải nới cửa sổ và kéo dài bước.

## Câu hỏi nối tiếp

- **Blue-green khác canary?** Xem [Blue-green và canary](https://steelreed.com/interview/devops/blue-green-vs-canary-deployment/).
- **Abort xong thì sao?** Rollout ở trạng thái `Degraded`, spec vẫn trỏ bản lỗi. Revert tag trong Git hoặc đẩy bản sửa; `retry` chỉ chạy lại đúng bản đó.
- **Bẫy:** Query gộp cả pod cũ. Canary lỗi 4% trên 10% traffic, tính chung còn 0,4% nên vẫn qua. Lọc theo nhãn của canary.
