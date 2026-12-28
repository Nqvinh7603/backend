---
title: "Bộ nhớ ảo, page fault và page cache là gì? free báo còn ít RAM có đáng lo không?"
level: mid
access: pro
order: 210
subtopic: os-under-jvm
tags: [virtual-memory, page-cache, linux]
posts: [bo-nho-ao-page-cache-va-jvm, io-model-epoll-va-file-descriptor]
related: [jvm-rss-vs-xmx-kubernetes-memory, file-descriptor-too-many-open-files]
quiz:
  question: "Máy 16 GB, `free -h` báo cột `free` còn 200 MB nhưng `available` là 11 GB. Có đáng lo không?"
  options:
    - "Không: phần lớn RAM là page cache thu hồi được"
    - "Có: máy sắp hết RAM, cần nâng cấp ngay"
    - "Có: Linux không bao giờ tự trả lại page cache"
    - "Có: nên chạy `drop_caches` định kỳ để giải phóng RAM"
  answer: 0
  why: "Linux dùng RAM trống làm page cache và trả lại khi process cần, nên `free` thấp là bình thường. `available` mới ước lượng đúng lượng RAM còn dùng được; xoá cache chỉ làm I/O chậm đi."
  wrong:
    - "`available` còn 11 GB nghĩa là process vẫn lấy thêm được chừng đó RAM; cột `free` thấp là bình thường."
    - "Kernel tự thu hồi page cache ngay khi process cần thêm bộ nhớ."
    - "Xoá cache chỉ làm lần đọc file sau phải ra đĩa lại nên chậm hơn; kernel đã tự trả cache khi cần."
---

## Trả lời ngắn

Bộ nhớ ảo cho mỗi process vùng địa chỉ riêng. Chạm trang chưa ánh xạ là page fault: có sẵn trong RAM thì rẻ, phải đọc đĩa thì rất chậm. RAM trống làm page cache.

```mermaid
flowchart TD
  A["Process đọc địa chỉ ảo"] --> T{"Page table<br/>đã ánh xạ?"}
  T -->|"Có"| R["MMU dịch<br/>sang RAM"]
  T -->|"Chưa, trang có trong RAM"| Mi["Minor fault<br/>rẻ"]
  T -->|"Chưa, phải đọc đĩa"| Ma["Major fault<br/>chậm hàng nghìn lần"]
```

**3 ý phải nói:**

1. Bộ nhớ ảo cô lập process.
2. RAM trống làm cache; xem `available`.
3. `write()` chưa bền tới khi `fsync`.

## 1. Đọc `free -h`: xem cột `available`

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```

Nhìn cột `free` thì tưởng sắp hết RAM. Thật ra 18 GiB đang giữ nội dung các file vừa đọc ghi, để lần sau khỏi ra đĩa. Process nào cần thêm bộ nhớ, kernel lấy lại từ đây.

Đáng lo là khi `available` xuống thấp, hoặc cột `si`, `so` trong `vmstat 1` cứ khác 0, tức máy đang swap. Chạy `drop_caches` chỉ làm các lần đọc sau chậm đi.

## 2. PostgreSQL và Kafka tận dụng page cache

PostgreSQL thường đặt `shared_buffers` khoảng 25% RAM. Trang không có trong đó vẫn có thể nằm ở page cache, khỏi phải đọc đĩa.

Kafka ghi nối vào cuối log và consumer thường đọc đúng đoạn vừa ghi, còn nằm trong page cache. Vì vậy heap của broker để vừa phải, chừa RAM cho kernel.

## 3. `write()` chỉ bền sau khi `fsync`

`write()` trả về khi dữ liệu mới vào page cache. App chết lúc này thì không sao, kernel vẫn ghi tiếp xuống đĩa. Cả máy mất điện thì đoạn đó mất.

Muốn chắc phải gọi `fsync`, trong Java là `FileChannel.force(true)`. Database mặc định fsync log khi commit.

## Câu hỏi nối tiếp

- **Process xin 10 GB mà chỉ dùng 1 GB RAM?** Kernel mới cấp địa chỉ ảo. Trang chỉ được cấp RAM khi bị chạm tới lần đầu.
- **JVM với swap có sao không?** Có. GC chạm trang nào đã ra đĩa là phải đọc lại, pause từ mili giây có thể thành giây.
- **Bẫy:** Đặt cảnh báo theo cột `free` thì gần như lúc nào cũng có cảnh báo, vì Linux cố tình dùng hết RAM trống. Đặt theo `available`.
