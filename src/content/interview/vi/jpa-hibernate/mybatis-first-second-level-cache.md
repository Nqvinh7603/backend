---
title: "L1 cache và L2 cache của MyBatis khác nhau thế nào? Có nên bật L2 cache trên production?"
level: mid
access: pro
order: 240
tags: [mybatis, cache, consistency]
posts: [orm-va-jpa, cache-aside-va-invalidation]
related: [mybatis-n-plus-one-nested-select, jpa-persistence-context-first-level-cache, cache-aside-pattern]
---

## Trả lời ngắn

**L1 cache** nằm trong **một `SqlSession`**, bật sẵn: cùng câu, cùng tham số chạy lần hai trong session thì lấy lại kết quả cũ. Với Spring, một session sống **trong một transaction**, nên L1 chỉ có tác dụng trong transaction đó. **L2 cache** chia sẻ giữa các session theo **namespace của mapper**, phải bật bằng `<cache/>`; bị xoá cả namespace mỗi khi namespace đó ghi, và **mỗi instance một bản riêng**. Production nhiều instance thường **không bật L2**, mà cache ở tầng service bằng Redis.

## 1. Hai tầng cache khác nhau ở đâu?

| Tiêu chí | L1 | L2 |
|---|---|---|
| Phạm vi | Một `SqlSession` | Một namespace mapper, mọi session |
| Mặc định | Bật | Tắt, cần `<cache/>` |
| Bị xoá khi | Insert/update/delete, commit, rollback, đóng session | Bất kỳ câu ghi nào trong namespace |
| Nhiều instance | Không liên quan | Mỗi JVM một bản, lệch nhau |

## 2. L1 có bẫy gì?

```java
@Transactional
void process(long id) {
    User a = mapper.findById(id);   // query DB
    a.setName("tạm");               // sửa object trả về
    User b = mapper.findById(id);   // lấy từ L1: chính object a, name = "tạm"
}
```

L1 trả **cùng một object**, nên sửa nó là sửa luôn "kết quả cache". Không có transaction thì mỗi lời gọi mapper là session mới, L1 gần như không có tác dụng. Đặt `localCacheScope=STATEMENT` để tắt hẳn khi cần.

## 3. Vì sao L2 dễ trả dữ liệu cũ?

- **Ghi từ namespace khác**: `OrderMapper` có câu JOIN bảng `users`; `UserMapper` cập nhật user nhưng chỉ xoá cache của `UserMapper`, cache của `OrderMapper` vẫn giữ tên cũ.
- **Nhiều instance**: instance A cập nhật, instance B vẫn trả cache cũ của nó.
- **Ghi ngoài MyBatis** (SQL tay, service khác): không ai xoá cache.
- **Bảng ghi nhiều**: cache bị xoá liên tục, chỉ thêm chi phí.

## 4. Vậy cache thế nào?

| Dữ liệu | Cách |
|---|---|
| Danh mục ít đổi (tỉnh thành, cấu hình) | L2 với TTL ngắn, hoặc cache trong bộ nhớ (Caffeine) có hết hạn |
| Dữ liệu nghiệp vụ, nhiều instance | Spring Cache + Redis ở tầng service, xoá theo key khi ghi |
| Cần đúng tuyệt đối (số dư, tồn kho) | Không cache; đọc DB |

## Tóm tắt

- L1: một session, bật sẵn, trả cùng object.
- Trong Spring, L1 chỉ sống trong một transaction.
- L2: theo namespace, xoá cả namespace khi ghi, mỗi instance một bản.
- Nhiều instance: cache ở service bằng Redis, không dùng L2.

## Câu hỏi nối tiếp

- **Vì sao entity cho L2 phải `Serializable`?** Mặc định `readOnly="false"`, MyBatis trả bản sao bằng serialize để người gọi không sửa nhầm bản trong cache.
- **Dùng L2 với Redis được không?** Có adapter (`mybatis-redis`), nhưng vẫn xoá theo cả namespace; cache ở service kiểm soát key và TTL tốt hơn.
- **L1 có giống first-level cache của Hibernate?** Gần giống về phạm vi, nhưng MyBatis không có dirty checking: sửa object không tự ghi xuống DB.
- **Bẫy:** "Bật L2 là giảm tải DB miễn phí." Đổi lại là dữ liệu cũ khó phát hiện.
