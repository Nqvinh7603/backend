# Chữ ký được so bằng String.equals

`String.equals` dừng ngay ở ký tự khác đầu tiên, nên thời gian từ chối phụ thuộc vào số ký tự đầu của chữ ký giả mà kẻ tấn công đoán đúng. Về lý thuyết có thể dò ra HMAC hợp lệ từng ký tự một bằng cách đo thời gian phản hồi. Qua mạng thì độ dao động thời gian làm việc khai thác rất khó, nên ở đây lỗi này nhỏ, nhưng đây là lỗi giáo khoa mà review bảo mật nào cũng bắt khi kiểm MAC, và sửa chỉ tốn một dòng.

Sửa: so sánh constant-time trên byte đã decode: `MessageDigest.isEqual(expectedBytes, Base64.getUrlDecoder().decode(actual))`. `isEqual` duyệt hết mọi byte bất kể input. Thư viện JWT được bảo trì (Nimbus, Spring Security dùng) đã làm sẵn việc này.
