---
title: "`helm upgrade` hỏng giữa chừng thì sao? Dùng `--atomic`, `--wait`, hook và `helm rollback` thế nào?"
level: mid
access: pro
order: 1130
subtopic: gitops-helm
tags: [helm, kubernetes, ci-cd, rollback]
posts: [kubernetes-cho-backend-dev-phan-2, ci-cd-pipeline-cho-backend]
related: [helm-charts-values-per-env, helm-vs-kustomize, db-migration-during-rolling-deploy]
quiz:
  question: "Release `api` đang ở revision 12. Chạy `helm upgrade --install api ./chart --atomic --timeout 5m`. Pod mới không qua readiness trong 5 phút. Kết quả?"
  options:
    - "Release ở trạng thái failed, phải sửa tay"
    - "Helm xoá cả release"
    - "Helm tự rollback về revision trước"
    - "Helm bỏ qua, coi như thành công"
  answer: 2
  why: "`--atomic` bật luôn `--wait`: chờ resource sẵn sàng, quá timeout thì tự rollback về revision trước. Không có nó, Helm báo xong ngay khi gửi YAML lên, dù pod đang crash."
  wrong:
    - "Đó là kết quả khi chỉ có `--wait`; thêm `--atomic` thì Helm tự rollback thay vì để release ở failed."
    - "`--atomic` chỉ xoá release khi lần cài đầu tiên hỏng; ở đây đã có revision 12 để quay về."
    - "`--atomic` kéo theo `--wait`, nên Helm chờ pod ready và coi quá timeout là thất bại."
---

## Trả lời ngắn

Mặc định Helm báo xong khi API server nhận YAML, chưa cần pod chạy. `--wait` chờ pod ready, `--atomic` tự rollback khi quá `--timeout`. Hook chạy Job như migration.

| Lệnh, cờ | Làm gì |
|---|---|
| `helm upgrade --install` | chưa có thì cài, có rồi thì nâng cấp |
| `--wait --timeout 5m` | chờ pod ready |
| `--atomic` | hỏng thì rollback |
| `helm history api` | xem các revision |
| `helm rollback api 12` | về revision 12 |

**3 ý phải nói:**

1. Không chờ thì pipeline xanh mà pod đang crash.
2. `--atomic` để CI tự rollback.
3. Migration chạy bằng hook phải tương thích ngược.

## 1. Phát hiện deploy lỗi bằng `--wait` và `--atomic`

`helm upgrade` không có `--wait` gửi YAML xong là thoát với mã 0. CI thấy thành công, còn pod mới có thể đang crash vì thiếu biến môi trường. Lệnh nên là:

```bash
helm upgrade --install api ./chart \
  -f values-prod.yaml --set image.tag="$GIT_SHA" \
  --atomic --timeout 5m
```

Giả sử release đang ở revision 12, lần này thành 13. Pod không qua readiness trong 5 phút thì Helm quay về nội dung của 12, ghi lại thành revision 14, và lệnh trả lỗi để pipeline đỏ. Chỉ có `--wait` thì pipeline cũng đỏ, nhưng release nằm lại ở failed.

## 2. Chạy migration bằng hook `pre-upgrade`

```yaml
metadata:
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

Job này chạy trước cả ConfigMap và Secret mới của chart, nên nó đọc cấu hình cũ, trừ khi chúng cũng là hook. `pre-upgrade` cũng không chạy ở lần cài đầu tiên; cần thì khai thêm `pre-install`.

Nếu sau đó pod mới hỏng, Helm lùi Deployment nhưng database vẫn giữ schema mới. Code cũ phải còn chạy được: thêm cột ở bản này, xoá cột cũ ở bản sau.

## Câu hỏi nối tiếp

- **Helm 4 thì sao?** `--atomic` đổi tên thành `--rollback-on-failure`, cách dùng giữ nguyên.
- **Lần cài đầu tiên hỏng với `--atomic`?** Không có revision trước để lùi, nên Helm gỡ luôn release.
- **Release kẹt `pending-upgrade`?** Lần trước bị ngắt giữa chừng; `helm rollback` về revision tốt rồi chạy lại.
- **Bẫy:** Coi `--atomic` như transaction của cả hệ thống. Dữ liệu đã migrate và message đã gửi đi không quay lại.
