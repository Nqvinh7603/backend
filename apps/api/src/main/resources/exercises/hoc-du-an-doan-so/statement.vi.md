Máy giữ một số bí mật từ 1 đến 100, người chơi có tối đa 7 lượt để đoán. Ở bản này, số bí mật được gõ vào ở dòng đầu để máy chấm biết trước đáp án.

**Yêu cầu**

Với mỗi số người chơi đoán, in một dòng:

| Trường hợp | In ra |
| --- | --- |
| Nhỏ hơn 1 hoặc lớn hơn 100 (không tính lượt) | `Chỉ đoán từ 1 đến 100` |
| Nhỏ hơn số bí mật | `Thấp quá` |
| Lớn hơn số bí mật | `Cao quá` |
| Đúng ở lượt thứ K, rồi dừng | `Đúng rồi, K lượt` |

Sai đủ 7 lượt thì in thêm `Hết lượt, số cần tìm là X` rồi dừng, với X là số bí mật.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số bí mật. Mỗi dòng sau là một số người chơi đoán, luôn đủ để ván chơi kết thúc.
- Đầu ra: các dòng như bảng trên. Hãy chép nguyên văn từ bảng.

**Giới hạn**

- Số bí mật từ 1 đến 100; số đoán từ -1.000 đến 1.000.
