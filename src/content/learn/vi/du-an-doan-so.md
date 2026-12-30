---
title: "Dự án: trò đoán số"
goal: Ghép biến, rẽ nhánh, vòng lặp và hàm thành một trò chơi hoàn chỉnh.
minutes: 45
kind: project
---

Biến, `if`, vòng lặp và hàm đủ để viết một trò chơi. Máy chọn một số bí mật từ 1 đến 100, người chơi đoán, máy trả lời cao quá hay thấp quá.

## Luật chơi và ví dụ một ván đoán số

**Người chơi có tối đa 7 lượt. Số nằm ngoài khoảng 1 đến 100 chỉ bị nhắc, không tính lượt.**

Dòng có dấu `>` là người chơi gõ:

```text
> 50
Thấp quá
> 75
Cao quá
> 200
Chỉ đoán từ 1 đến 100
> 63
Đúng rồi, 3 lượt
```

## Chia chương trình đoán số thành năm bước

**Mỗi bước là một chương trình chạy được, nên có lỗi thì bạn biết nó nằm ở phần vừa thêm.**

1. Đoán một lần, máy trả lời.
2. Đoán tiếp tới khi đúng, có đếm lượt.
3. Tách phần gợi ý ra thành hàm.
4. Thêm giới hạn 7 lượt và chặn số ngoài khoảng.
5. Cho máy tự chọn số bí mật.

Tới hết bước 4, số bí mật vẫn được gõ vào ở dòng đầu. Nhờ vậy lần chạy nào cũng ra cùng kết quả, máy chấm (hệ thống chấm bài tự động) mới chấm được.

## Bước 1: so sánh số đoán bằng if else

**So số đoán với số bí mật có ba kết quả, mỗi kết quả là một nhánh của `if`.**

```java run stdin="63\n50"
void main() {
    int secret = Integer.parseInt(IO.readln());
    int guess = Integer.parseInt(IO.readln());
    if (guess < secret) {
        IO.println("Thấp quá");
    } else if (guess > secret) {
        IO.println("Cao quá");
    } else {
        IO.println("Đúng rồi");
    }
}
```

```output
Thấp quá
```

Hãy chạy ba lần, đoán 50, 80 rồi 63. Cả ba đều đúng thì làm bước tiếp theo.

## Bước 2: đoán nhiều lần bằng vòng lặp while

**Không biết trước cần đoán mấy lần thì dùng `while`, và thoát bằng `break` khi đoán đúng.**

```java run stdin="63\n50\n75\n63"
void main() {
    int secret = Integer.parseInt(IO.readln());
    int turns = 0;
    while (true) {
        int guess = Integer.parseInt(IO.readln());
        turns++;
        if (guess == secret) {
            IO.println("Đúng rồi, " + turns + " lượt");
            break;
        }
        if (guess < secret) {
            IO.println("Thấp quá");
        } else {
            IO.println("Cao quá");
        }
    }
}
```

```output
Thấp quá
Cao quá
Đúng rồi, 3 lượt
```

- `turns` đếm số lượt, tạo ở ngoài vòng lặp để không bị đặt lại về 0 sau mỗi vòng.
- Sau `break`, câu `if` bên dưới chỉ còn hai khả năng, thấp quá hoặc cao quá.

## Bước 3: tách câu gợi ý thành hàm hint

**Tách phần chọn câu gợi ý ra hàm riêng, để vòng lặp chỉ điều khiển ván chơi.**

```java run stdin="63\n50\n75\n63"
String hint(int secret, int guess) {
    if (guess < secret) {
        return "Thấp quá";
    }
    return "Cao quá";
}

void main() {
    int secret = Integer.parseInt(IO.readln());
    int turns = 0;
    while (true) {
        int guess = Integer.parseInt(IO.readln());
        turns++;
        if (guess == secret) {
            IO.println("Đúng rồi, " + turns + " lượt");
            break;
        }
        IO.println(hint(secret, guess));
    }
}
```

```output
Thấp quá
Cao quá
Đúng rồi, 3 lượt
```

Kết quả phải giống hệt bước 2. Sửa cách viết code mà không đổi kết quả gọi là refactor. Lần nào refactor cũng chạy lại đầu vào cũ.

## Bước 4: giới hạn 7 lượt và chặn số ngoài khoảng

**Kiểm tra số ngoài khoảng trước khi `turns++`, và dừng ván sau lượt sai thứ bảy.**

Bạn tự viết bước này rồi nộp cho máy chấm. Thêm từng luật một, chạy lại sau mỗi luật.

1. Số ngoài khoảng 1 đến 100: in `Chỉ đoán từ 1 đến 100`, không tính lượt.
2. Đoán sai lượt thứ bảy: vẫn in gợi ý, rồi in `Hết lượt, số cần tìm là 63` và dừng.

Đổi điều kiện của `while` hoặc thêm một `break` đều được. Đoạn code sau vòng lặp phải biết người chơi thắng hay thua để in đúng câu.

## Bước 5: tạo số bí mật bằng Random

**`random.nextInt(1, 101)` trả về một số nguyên từ 1 đến 100, không bao giờ trả về 101.**

Ở bản trên máy của mình, thay dòng đọc `secret` bằng hai dòng này:

```java
Random random = new Random();
int secret = random.nextInt(1, 101);
```

`new Random()` tạo một bộ sinh số ngẫu nhiên. Khoảng tính giống `substring`, không lấy số bên phải.

- File chỉ có `void main()` dùng được `Random` ngay. File dạng `public class Main` cần thêm `import java.util.Random;` ở đầu.
- Người chơi không thấy số bí mật nữa, nên in thêm một câu mời đoán ở đầu ván.
- Bản nộp cho máy chấm thì giữ cách đọc số từ dòng đầu, không in thêm câu nào.

## Tự kiểm tra

Cho số bí mật là 63 rồi chơi thử bốn ván:

- Đoán 63 ngay lần đầu: `Đúng rồi, 1 lượt`.
- Đoán 0, 101 rồi 63: hai câu nhắc, sau đó vẫn là `Đúng rồi, 1 lượt`.
- Đoán sai sáu lần, lượt thứ bảy đúng: vẫn thắng, `Đúng rồi, 7 lượt`.
- Đoán sai bảy lần: bảy câu gợi ý, rồi câu hết lượt.

::::deep[Vì sao 7 lượt là đủ để luôn đoán được, nếu chơi khéo?]
Mỗi lần đoán số ở giữa, bạn loại được khoảng một nửa. Từ 100 số còn nhiều nhất 50, rồi 25, 12, 6, 3, 1. Vậy sau sáu lượt đoán sai chỉ còn một số, và lượt thứ bảy chắc chắn đúng. Cách này tên là tìm kiếm nhị phân (binary search).
::::

::::deep[Nếu viết `turns++` trước khi kiểm tra số ngoài khoảng thì sao?]
Người gõ nhầm 200 bị mất một lượt. Chương trình không báo lỗi gì, nhưng chạy sai luật chơi. Bạn chỉ phát hiện loại lỗi này khi thử đúng trường hợp đó.
::::

::::deep[Vì sao bản nộp phải đọc số bí mật từ đầu vào, không dùng `Random`?]
Máy chấm so kết quả của bạn với một đáp án cố định. Số ngẫu nhiên thì mỗi lần chạy ra một kết quả khác. Khi viết test ở công ty cũng vậy: phần ngẫu nhiên được đưa từ ngoài vào để test điều khiển được.
::::

## Tính năng làm thêm cho trò đoán số

**Chọn một tính năng bạn thích và làm trên máy của mình.**

- Hết ván thì hỏi có chơi nữa không. Người chơi gõ `co` thì bắt đầu ván mới. Nhớ so chuỗi bằng `equals`.
- Lưu các số đã đoán vào một mảng 7 ô, cuối ván in lại.
- Đổi vai: bạn nghĩ một số, máy đoán. Bạn trả lời `cao`, `thap` hoặc `dung`, máy luôn đoán số ở giữa.
