---
title: "Dự án: trò đoán số"
goal: Ghép biến, rẽ nhánh, vòng lặp và hàm thành một trò chơi hoàn chỉnh.
minutes: 45
kind: project
---

Bạn đã có biến, `if`, vòng lặp, hàm, và một cái máy chạy được Java. Ghép lại thì đủ cho một trò chơi: máy nghĩ một số từ 1 đến 100, người chơi đoán, máy trả lời cao quá hay thấp quá, có tối đa 7 lượt.

## Một ván trông thế này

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

Số 200 nằm ngoài khoảng nên máy chỉ nhắc, không tính là một lượt.

## Năm bước, bước nào cũng chạy được

Viết hết rồi mới chạy thì khó biết hỏng ở đâu. Mỗi bước dưới đây là một chương trình chạy được, và chỉ thêm một ý so với bước trước:

1. Đoán một lần, máy trả lời.
2. Đoán tiếp tới khi đúng, có đếm lượt.
3. Tách phần gợi ý ra thành hàm.
4. Thêm giới hạn 7 lượt và chặn số ngoài khoảng.
5. Cho máy tự nghĩ ra số bí mật.

Tới hết bước 4, số bí mật vẫn được gõ vào ở dòng đầu tiên. Nhờ vậy chạy lại bao nhiêu lần cũng ra cùng kết quả, bạn dễ kiểm tra và máy chấm cũng chấm được.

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

Chạy ba lần, mỗi lần cho một nhánh: đoán 50, đoán 80, đoán 63. Cả ba đúng rồi hãy đi tiếp.

## Bước 2: đoán tới khi đúng

Không biết trước người chơi cần mấy lần, nên đây là việc của `while`. Biến `turns` đếm lượt, tạo ở ngoài để không bị tạo lại mỗi vòng.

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

Đoán đúng thì `break` thoát ngay. Nhờ vậy cái `if` nằm dưới chỉ còn hai khả năng, thấp hoặc cao.

## Bước 3: tách hàm gợi ý

Thân vòng lặp giờ vừa điều khiển ván chơi vừa chọn câu gợi ý. Bước sau còn thêm hai luật vào đó, nên dọn bớt từ bây giờ:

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

Kết quả giống hệt bước 2, đúng như ý muốn. Sửa cách viết mà không đổi việc chương trình làm gọi là refactor. Sửa xong, chạy lại đầu vào cũ để chắc là chưa làm hỏng gì.

## Bước 4: hai luật còn lại

Bước này bạn tự viết rồi nộp cho máy chấm. Thêm từng luật một, chạy lại sau mỗi luật.

Luật thứ nhất: số ngoài khoảng 1 đến 100 thì in `Chỉ đoán từ 1 đến 100` và không tính lượt. Muốn không tính thì phải kiểm tra trước khi `turns++`.

Luật thứ hai: tối đa 7 lượt. Đoán sai lượt thứ bảy thì vẫn in gợi ý, rồi in `Hết lượt, số cần tìm là 63` và dừng. Bạn có thể đổi điều kiện của `while`, hoặc thêm một `break` nữa. Cách nào thì cũng phải tính xem sau vòng lặp, làm sao biết người chơi thắng hay thua.

## Bước 5: máy tự nghĩ số

Ở bản trên máy của mình, thay dòng đọc `secret` bằng hai dòng này:

```java
Random random = new Random();
int secret = random.nextInt(1, 101);
```

`new Random()` tạo một bộ sinh số ngẫu nhiên. `nextInt(1, 101)` trả ra một số từ 1 tới trước 101, tức là 1 đến 100. Cách tính này giống `substring`: lấy số bên trái, bỏ số bên phải.

File viết gọn, chỉ có `void main()`, thì dùng được `Random` ngay. Viết dạng `public class Main` thì thêm dòng `import java.util.Random;` ở đầu file để Java biết tìm `Random` ở đâu.

Người chơi giờ không thấy số bí mật nữa, nên in thêm một câu mời đoán ở đầu ván. Riêng bản nộp cho máy chấm thì giữ nguyên cách đọc số từ dòng đầu, và không in thêm câu nào.

## Tự kiểm tra

Cho số bí mật là 63 rồi chơi thử bốn ván:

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
