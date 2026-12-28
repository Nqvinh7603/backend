---
title: "MongoDB: tìm field bằng null thì khớp những document nào? Schema validation chặn document sai ra sao?"
level: junior
access: pro
order: 820
subtopic: mongodb
tags: [mongodb, nosql, schema-validation, null]
posts: [chon-database-sql-nosql-newsql]
related: [database-constraints-vs-app-validation, json-column-vs-relational-columns, mongodb-embed-vs-reference]
quiz:
  question: "Collection `users` có document với `phone: null` và document không có field `phone`. `find({ phone: null })` trả về gì?"
  options:
    - "Chỉ document có `phone: null`"
    - "Chỉ document không có field `phone`"
    - "Không document nào, vì không so sánh được với null"
    - "Cả hai loại document"
  answer: 3
  why: "`{ phone: null }` khớp field là null hoặc field không tồn tại. Muốn tách riêng thì dùng `$type: 10` (chỉ null) hoặc `$exists: false` (chỉ thiếu field)."
  wrong:
    - "Muốn chỉ lấy null thì phải viết `{ phone: { $type: 10 } }`."
    - "Muốn chỉ lấy document thiếu field thì viết `{ phone: { $exists: false } }`."
    - "Đó là cách SQL xử lý `= NULL`. Trong MongoDB, filter này có khớp."
---

## Trả lời ngắn

`{ phone: null }` khớp cả document có `phone` là null lẫn document không có field `phone`. Muốn collection từ chối document sai thì bật schema validation với `$jsonSchema`.

| Filter | Khớp |
|---|---|
| `{ phone: null }` | null và thiếu field |
| `{ phone: { $type: 10 } }` | Chỉ null |
| `{ phone: { $exists: false } }` | Chỉ thiếu field |

**3 ý phải nói:**

1. `null` khớp cả field thiếu.
2. `$type` và `$exists` tách hai loại.
3. `$jsonSchema` chặn lúc ghi.

## 1. Lọc null mà ra cả document không có `phone`

Collection `users` không ép cấu trúc. Bản code đầu chưa ghi `phone`, bản sau có ghi, rồi một script nhập liệu ghi `null` cho người chưa có số. Ba kiểu document nằm lẫn với nhau, và `find({ phone: null })` lấy cả kiểu thứ nhất lẫn thứ ba.

```js
db.users.find({ phone: null })                // null + thiếu
db.users.find({ phone: { $type: 10 } })       // chỉ null
db.users.find({ phone: { $exists: false } })  // chỉ thiếu
```

Số 10 là mã của kiểu null trong BSON.

## 2. Bật schema validation bằng `$jsonSchema`

```js
db.runCommand({
  collMod: "users",
  validator: { $jsonSchema: {
    required: ["email", "phone"],
    properties: { phone: { bsonType: "string" } }
  } },
  validationLevel: "moderate"
})
```

Từ đây, insert thiếu `phone` bị từ chối. Script ghi `null` cũng vậy, vì null không phải string.

## 3. Chọn `validationLevel` khi đã có document sai

`validationLevel` mặc định là `strict`, kiểm mọi insert và update. Document cũ thiếu `phone` mà app chỉ sửa `email` cũng sẽ bị chặn. Đặt `moderate` thì những document vốn đã sai được để yên, bạn sửa dần rồi chuyển sang `strict`.

Còn `validationAction` quyết định gặp document sai thì làm gì: `error` (mặc định) từ chối, `warn` cho ghi và để lại log, `errorAndLog` (từ 8.1) từ chối kèm log.

## Câu hỏi nối tiếp

- **Tìm document có `phone` thật?** `{ phone: { $type: "string" } }`.
- **Kiểm ở app bằng Bean Validation đủ chưa?** Chưa. Script hay service khác ghi thẳng vào DB thì không đi qua app.
- **Bẫy:** Document sai từ trước vẫn nằm nguyên sau khi bật validation, vì nó chỉ kiểm lúc ghi. Bạn phải tự tìm và sửa chúng.
