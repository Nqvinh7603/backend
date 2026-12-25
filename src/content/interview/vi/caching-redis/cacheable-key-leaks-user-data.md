---
title: "AI thêm `@Cacheable` cho API “hồ sơ của tôi”, sau deploy có người thấy hồ sơ của người khác. Lỗi ở đâu?"
level: mid
access: pro
order: 160
subtopic: cache-basics
tier: extended
tags: [spring-cache, cacheable, cache-key, data-leak, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, cache-aside-va-invalidation]
related: [spring-cache-cacheable-redis, idor-object-level-authorization, cache-invalidation-delete-vs-update]
quiz:
  question: "`@Cacheable(\"profile\") public Profile myProfile()` lấy user từ `SecurityContext`, method không có tham số. Cache key là gì?"
  options:
    - "Spring tự thêm id user đang đăng nhập vào key"
    - "Mỗi phiên đăng nhập có cache riêng"
    - "Một key chung `SimpleKey.EMPTY`: ai gọi đầu tiên thì mọi người nhận hồ sơ của người đó"
    - "Không cache gì, vì method không có tham số"
  answer: 2
  why: "Key mặc định chỉ dựng từ tham số method. Không có tham số thì mọi lời gọi chung một key, nên hồ sơ của người gọi đầu tiên được trả cho tất cả tới khi hết hạn."
  wrong:
    - "Key mặc định chỉ dựng từ tham số method. Muốn có id user thì phải tự khai trong `key`."
    - "Cache `profile` là một cache chung cho cả ứng dụng, không biết gì về phiên đăng nhập."
    - "Method không tham số vẫn được cache, dưới key `SimpleKey.EMPTY`."
---

## Trả lời ngắn

Key mặc định của `@Cacheable` **chỉ dựng từ tham số**. Method không tham số, lấy user từ `SecurityContext`, thì **mọi người chung một key**.

```mermaid
flowchart TD
  A["User A gọi myProfile()"] --> K["key = SimpleKey.EMPTY"]
  K --> W["Cache lưu hồ sơ của A"]
  B["User B gọi myProfile()"] --> K2["key = SimpleKey.EMPTY"]
  K2 --> H["Trúng cache: trả hồ sơ của A"]
```

**3 ý phải nói:**

1. Key không chứa user.
2. Dữ liệu theo người dùng: user id (và tenant) phải vào key.
3. Test hai user gọi lần lượt.

## 1. Sửa thế nào?

Giống tủ gửi đồ chỉ có một ngăn: ai đến sau cũng mở ra đồ của người trước.

Đưa user id vào tham số để key tự đúng:

```java
@Cacheable(cacheNames = "profile", key = "#userId")
public Profile profileOf(long userId) { ... }

// controller
profileService.profileOf(currentUser.id());
```

Hệ nhiều tenant thì key gồm cả tenant: `key = "#tenantId + ':' + #userId"`.

## 2. Bắt lỗi này khi duyệt code AI viết

- Thấy `@Cacheable` thì hỏi: **kết quả có khác nhau theo người gọi không?** Có mà key không chứa người gọi là lỗi.
- Method đọc `SecurityContext`, header, tenant từ ThreadLocal bên trong: key mặc định không thấy chúng.
- Test: user A gọi, rồi user B gọi, kết quả của B phải là của B.

## Câu hỏi nối tiếp

- **Có nên cache dữ liệu theo user không?** Ít khi đáng: tỉ lệ trúng thấp, rủi ro lộ cao; cache dữ liệu dùng chung trước.
- **Còn cấu hình `@Cacheable` cơ bản?** Xem [Spring Cache với Redis](https://steelreed.com/interview/caching-redis/spring-cache-cacheable-redis/).
- **Bẫy:** "Test xanh là an toàn." Test thường chỉ đăng nhập một user, nên không bao giờ thấy lỗi này.
