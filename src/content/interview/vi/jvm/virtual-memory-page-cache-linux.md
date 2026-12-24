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

**Bộ nhớ ảo** cho mỗi process vùng địa chỉ riêng. **Page fault** lấy trang từ RAM thì rẻ, từ đĩa thì rất chậm. RAM trống làm **page cache**, nên xem cột **`available`**.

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

## 1. `free` báo còn ít RAM có đáng lo không?

Giống tủ lạnh: ngăn trống được để tạm đồ ăn thừa (cache), cần chỗ thì dọn ra ngay.

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```

18 GiB đang làm cache nhưng kernel trả lại ngay khi process cần. Chỉ đáng lo khi `available` thấp hoặc máy bắt đầu swap (`si/so` trong `vmstat` khác 0).

## 2. Vì sao PostgreSQL và Kafka không chiếm hết RAM?

Mọi lần đọc ghi file đều đi qua page cache.

- **PostgreSQL**: tự cache khoảng 25% RAM, phần còn lại dựa vào page cache.
- **Kafka**: ghi log tuần tự, để page cache phục vụ consumer đọc dữ liệu mới.

## 3. `write()` xong rồi mất điện thì sao?

`write()` trả về khi dữ liệu **mới vào page cache**, chưa xuống đĩa; mất điện là mất. Muốn bền phải `fsync` (Java: `FileChannel.force(true)`). Database fsync log khi commit.

## Câu hỏi nối tiếp

- **Process xin 10 GB mà chỉ dùng 1 GB RAM?** Cấp phát lazy: trang chỉ thật sự có khi được chạm tới lần đầu.
- **JVM với swap có sao không?** GC chạm cả heap; trang bị swap ra đĩa làm pause từ mili giây thành giây.
- **Bẫy:** "RAM trống là RAM tốt." RAM không dùng làm cache là RAM lãng phí.
