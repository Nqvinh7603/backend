---
title: "Dự án: trò đoán số"
goal: Ghép biến, rẽ nhánh, vòng lặp và hàm thành một trò chơi hoàn chỉnh.
minutes: 45
kind: project
---

Từ đầu chặng tới giờ, mỗi bài là một mảnh riêng. Dự án này ghép các mảnh lại thành một trò chơi mà bạn có thể đưa cho người khác chơi thử.

## Bạn sẽ làm ra gì

Máy giữ một số bí mật từ 1 đến 100. Người chơi đoán, máy trả lời cao quá hay thấp quá. Có tối đa 7 lượt. Một ván trông như sau, dòng có dấu `>` là người chơi gõ:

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

Số 200 nằm ngoài khoảng nên không bị tính là một lượt.

## Chia nhỏ việc

Đừng viết cả trò chơi một lần. Mỗi bước dưới đây là một chương trình chạy được, bước sau chỉ thêm một ý:

1. Đoán đúng một lần, máy trả lời.
2. Đoán tiếp tới khi đúng, có đếm lượt.
3. Tách phần gợi ý ra thành hàm.
4. Thêm giới hạn 7 lượt và chặn số ngoài khoảng.
5. Cho máy tự nghĩ ra số bí mật.

Tới bước 4, số bí mật vẫn được **gõ vào ở dòng đầu tiên**. Làm vậy thì chạy lại bao nhiêu lần cũng ra cùng kết quả, nên bạn dễ kiểm tra và máy chấm cũng chấm được.

## Bước 1: đoán một lần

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

Chạy thử ba lần, mỗi lần cho một nhánh: đoán 50, đoán 80, đoán 63. Cả ba đúng rồi hãy đi tiếp.

## Bước 2: đoán tới khi đúng

Không biết trước người chơi đoán mấy lần, nên dùng `while`. Biến `turns` đếm số lượt, phải tạo ở ngoài vòng lặp để không bị tạo lại mỗi vòng.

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

Đoán đúng thì `break` thoát vòng lặp ngay. Vì vậy phần `if` bên dưới chỉ còn hai khả năng: thấp hoặc cao.

## Bước 3: tách hàm gợi ý

Thân vòng lặp đang làm hai việc: điều khiển ván chơi và chọn câu gợi ý. Đưa việc thứ hai ra một hàm.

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

Kết quả giống hệt bước 2, và đó là điều cần có. Sửa cách viết mà không đổi việc chương trình làm gọi là **refactor**. Sửa xong thì chạy lại đầu vào cũ để chắc là chưa làm hỏng gì.

## Bước 4: luật chơi đầy đủ

Bước này bạn tự viết, rồi nộp cho máy chấm. Còn hai luật:

- **Số ngoài khoảng 1 đến 100**: in `Chỉ đoán từ 1 đến 100` và không tính lượt. Vì vậy phải kiểm tra **trước** khi `turns++`.
- **Tối đa 7 lượt**: đoán sai lượt thứ bảy thì vẫn in gợi ý, rồi in `Hết lượt, số cần tìm là 63` và dừng. Nghĩ xem điều kiện của `while` nên đổi thành gì, hay thêm một `break` nữa ở đâu.

Thêm từng luật một. Chạy lại sau mỗi luật.

## Bước 5: máy tự nghĩ số

Khi chạy trên máy của mình, thay dòng đọc `secret` bằng hai dòng này:

```java
Random random = new Random();
int secret = random.nextInt(1, 101);
```

`new Random()` tạo một bộ sinh số ngẫu nhiên. `nextInt(1, 101)` trả ra một số từ 1 tới **trước** 101, tức là 1 đến 100. Cách tính này giống `substring`: lấy số bên trái, bỏ số bên phải.

File viết gọn, chỉ có `void main()`, thì dùng được `Random` ngay. Nếu bạn viết dạng `public class Main`, thêm dòng `import java.util.Random;` ở đầu file để Java biết `Random` nằm ở đâu.

Người chơi không thấy số bí mật nữa, nên hãy in một câu mời đoán ở đầu ván. Bản nộp cho máy chấm thì giữ nguyên cách đọc số từ dòng đầu, và không in thêm câu nào.

## Tự kiểm tra

Ván chơi của bạn đã đúng khi cả bốn trường hợp này đúng, với số bí mật là 63:

- Đoán 63 ngay lần đầu: `Đúng rồi, 1 lượt`.
- Đoán 0, 101 rồi 63: hai câu nhắc, sau đó vẫn là `Đúng rồi, 1 lượt`.
- Đoán sai sáu lần, lượt thứ bảy đúng: vẫn thắng, `Đúng rồi, 7 lượt`.
- Đoán sai bảy lần: bảy câu gợi ý, rồi câu hết lượt.

::::deep[Vì sao 7 lượt là đủ để luôn đoán được, nếu chơi khéo?]
Mỗi lần đoán số ở giữa, bạn loại được khoảng một nửa. Từ 100 số còn nhiều nhất 50, rồi 25, 12, 6, 3, 1. Vậy tới lượt thứ bảy chỉ còn một số. Cách này tên là tìm kiếm nhị phân (binary search).
::::

::::deep[Nếu viết `turns++` trước khi kiểm tra số ngoài khoảng thì sao?]
Người gõ nhầm 200 bị mất một lượt. Chương trình không báo lỗi gì, chỉ sai luật chơi. Loại lỗi này chỉ lộ ra khi bạn thử đúng trường hợp đó.
::::

::::deep[Vì sao bản nộp phải đọc số bí mật từ đầu vào, không dùng `Random`?]
Máy chấm so kết quả của bạn với một đáp án cố định. Số ngẫu nhiên thì mỗi lần chạy ra một kết quả khác. Khi viết test ở công ty cũng vậy: phần ngẫu nhiên được đưa từ ngoài vào để test điều khiển được.
::::

## Làm thêm

Chọn một ý bạn thích, làm trên máy của mình:

- Hết ván thì hỏi có chơi nữa không. Người chơi gõ `co` thì bắt đầu ván mới. Nhớ so chuỗi bằng `equals`.
- Lưu các số đã đoán vào một mảng 7 ô, cuối ván in lại.
- Đổi vai: bạn nghĩ một số, máy đoán. Bạn trả lời `cao`, `thap` hoặc `dung`, máy luôn đoán số ở giữa.
