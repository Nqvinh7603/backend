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

Key mặc định của `@Cacheable` chỉ dựng từ tham số. Method không tham số, lấy user từ `SecurityContext`, thì mọi người chung một key.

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

## 1. `myProfile()` không tham số nên key là `SimpleKey.EMPTY`

`myProfile()` tự lấy user đang đăng nhập từ `SecurityContext` ở bên trong. Spring dựng key trước khi chạy method và chỉ nhìn tham số, mà ở đây không có tham số nào. User A gọi đầu tiên, hồ sơ của A được cất dưới `SimpleKey.EMPTY`. User B gọi sau, trúng đúng key đó và nhận hồ sơ của A, cho tới khi cache hết hạn.

Header hay tenant đọc từ ThreadLocal trong thân method cũng bị bỏ sót y như vậy.

## 2. Đưa user id thành tham số

```java
@Cacheable(cacheNames = "profile", key = "#userId")
public Profile profileOf(long userId) { ... }

// controller
profileService.profileOf(currentUser.id());
```

Controller lấy id từ phiên đăng nhập, đừng nhận id do client gửi lên. Hệ nhiều tenant thì thêm tenant vào key: `key = "#tenantId + ':' + #userId"`.

Khi deploy bản sửa, nhớ xoá luôn cache `profile`, vì các entry sai vẫn còn nằm trong đó.

## 3. Duyệt code AI viết có `@Cacheable`

Đọc thân method và tìm xem kết quả có đổi theo người gọi không. Có đổi mà key không chứa người gọi thì chặn PR. Sau đó yêu cầu thêm một test: A gọi trước, B gọi sau, và B phải nhận dữ liệu của B. Test này phải chạy với cache bật thật; gọi thẳng vào object tự `new` thì `@Cacheable` không có tác dụng.

## Câu hỏi nối tiếp

- **Có nên cache dữ liệu theo user không?** Ít khi đáng: tỉ lệ trúng thấp, rủi ro lộ cao; cache dữ liệu dùng chung trước.
- **Còn cấu hình `@Cacheable` cơ bản?** Xem [Spring Cache với Redis](https://steelreed.com/interview/caching-redis/spring-cache-cacheable-redis/).
- **Bẫy:** Bộ test chỉ đăng nhập một user thì luôn xanh, và lỗi này đi thẳng lên prod.
