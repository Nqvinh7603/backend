---
title: Giải bài code trước mặt người khác
goal: Có một quy trình để đi từ đề bài tới code chạy đúng, và nói ra được mình đang nghĩ gì.
minutes: 35
---

Ở nhà bạn viết được, có người ngồi nhìn thì có khi đầu trống rỗng. Lúc ấy bạn cần một thứ tự việc phải làm, đã tập đủ nhiều để không phải nghĩ tới nó.

## Nói dễ hiểu

Buổi giải bài cho người hỏi thấy **cách bạn làm việc**, và code chỉ là một phần. Giống khi đi sửa xe: người thợ nói "tôi nghi chỗ này, để tôi thử" làm bạn yên tâm hơn người im lặng tháo máy.

Bảy bước:

1. **Nói lại đề** bằng lời của mình.
2. **Hỏi về dữ liệu vào**: có thể rỗng không, lớn cỡ nào, có trùng không.
3. **Làm tay một ví dụ nhỏ.**
4. **Viết cách thẳng nhất**, dù nó chậm. Vừa viết vừa nói.
5. **Nói giá của nó**: dữ liệu dài gấp 10 thì việc tăng mấy lần.
6. **Cải tiến** nếu cần.
7. **Tự thử** vài trường hợp khó, thành tiếng.

## Viết thử

Đề: "Cho danh sách số tiền đã chi và một ngân sách. Tìm hai khoản cộng lại đúng bằng ngân sách."

**Bước 1 và 2.** "Em cần trả về vị trí của hai khoản khác nhau, đúng không ạ? Có nhiều cặp thì trả cặp nào cũng được? Không có cặp nào thì trả gì? Danh sách dài cỡ nào?" Giả sử câu trả lời là: đúng, cặp nào cũng được, mảng rỗng, và có thể rất dài.

**Bước 3.** Số tiền tính bằng nghìn đồng: `120, 45, 80, 35`, ngân sách `125`. Thử 120 với từng số sau nó: 165, 200, 155, đều trượt. Thử 45 với 80: 125. Vậy là vị trí 1 và 2.

**Bước 4.** Việc vừa làm bằng tay chính là hai vòng lặp lồng nhau:

```java run
import java.util.Arrays;

public class Main {
    static int[] findPair(int[] amounts, int budget) {
        for (int i = 0; i < amounts.length; i++) {
            for (int j = i + 1; j < amounts.length; j++) {
                if (amounts[i] + amounts[j] == budget) {
                    return new int[] {i, j};
                }
            }
        }
        return new int[0];
    }

    public static void main(String[] args) {
        int[] amounts = {120, 45, 80, 35};
        System.out.println(Arrays.toString(findPair(amounts, 125)));
    }
}
```

```output
[1, 2]
```

`j` bắt đầu từ `i + 1` nên không khoản nào bị ghép với chính nó.

## Bên trong máy

**Bước 5.** Đếm số cặp phải thử khi không có đáp án:

| Số khoản | Hai vòng lặp | Một vòng với `HashMap` |
| --- | --- | --- |
| 10 | 45 cặp | 10 lượt |
| 1.000 | 499.500 cặp | 1.000 lượt |
| 10.000 | khoảng 50 triệu cặp | 10.000 lượt |

Danh sách dài gấp 10 thì hai vòng lặp tốn gấp khoảng 100. Cách viết gọn là **O(n²)**. Một vòng thì dài gấp 10 tốn gấp 10, viết là **O(n)**.

**Bước 6.** Đứng ở 80, ta cần số 45, vì `125 - 80 = 45`. "Có 45 chưa, ở đâu?" là câu mà `HashMap` trả lời không cần dò. Vậy đi một vòng, tới đâu nhớ tới đó:

```java trace
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

public class Main {
    static int[] findPair(int[] amounts, int budget) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < amounts.length; i++) {
            Integer other = seen.get(budget - amounts[i]);
            if (other != null) {
                return new int[] {other, i};
            }
            seen.put(amounts[i], i);
        }
        return new int[0];
    }

    public static void main(String[] args) {
        int[] amounts = {120, 45, 80, 35};
        System.out.println(Arrays.toString(findPair(amounts, 125)));
    }
}
```

```output
[1, 2]
```

Khoá của `seen` là số tiền, giá trị là vị trí. Giá phải trả là bộ nhớ: map có thể giữ gần hết danh sách.

**Bước 7.** Tự thử thành tiếng: "Danh sách rỗng thì vòng lặp không chạy, trả mảng rỗng. Hai khoản 50 và 50 với ngân sách 100 thì khoản sau thấy khoản trước. Một khoản 50 duy nhất thì không được tự ghép với nó."

## Chỗ hay sai

**Ghi vào map trước khi tra.** Trường hợp cuối ở trên bắt được lỗi này:

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    public static void main(String[] args) {
        int[] amounts = {50, 20};
        int budget = 100;
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < amounts.length; i++) {
            seen.put(amounts[i], i);
            Integer other = seen.get(budget - amounts[i]);
            if (other != null) {
                System.out.println(other + " và " + i);
            }
        }
    }
}
```

```output
0 và 0
```

Khoản 50 tự ghép với chính nó. Phải tra trước, ghi sau.

**Lao vào viết code ngay.** Viết xong mới biết hiểu sai đề.

**Im lặng khi kẹt.** Hãy nói mình đang kẹt ở đâu: "Em cần biết số này đã gặp chưa mà không phải dò lại". Có vậy người hỏi mới gợi ý được.

## Tự làm

Đề: "Tìm trong danh sách mã chuyển khoản mã đầu tiên bị ghi lần thứ hai." Với `A7, B2, C9, B2, A7` thì đáp án là `B2`. Không có mã trùng thì trả `null`.

1. Đặt giờ 25 phút, bật ghi âm, đi đủ bảy bước và nói thành tiếng.
2. Viết cách hai vòng lặp trước, chạy đúng rồi mới viết cách dùng `Set`. Nhớ rằng `add` trả về `false` khi phần tử đã có.
3. Thử danh sách rỗng, một mã, và không mã nào trùng.
4. Nghe lại và tìm đoạn im lặng quá 30 giây.

Bạn đã xong khi hai cách cho cùng kết quả và bạn nói được giá của từng cách. Hôm sau làm lại từ trang trắng, rồi sang [Luyện tập](https://steelreed.com/practice/).

## Tự kiểm tra

::::deep[Vì sao nên nói cách chậm ra trước, dù bạn đã nghĩ tới cách nhanh?]
Nó cho thấy bạn hiểu đề, và là chỗ lùi về nếu cách nhanh bị kẹt.
::::

::::deep[Danh sách có hai khoản cùng 45. Lần `put` thứ hai ghi đè vị trí cũ. Có làm sai kết quả không?]
Với đề này thì không, vì cặp nào cũng được. Nếu đề đòi cặp đứng sớm nhất thì có, lúc đó chỉ ghi khi chưa có khoá.
::::

::::deep[Hết giờ mà cách nhanh chưa xong. Nên làm gì?]
Nói rõ: cách chậm đã chạy đúng, cách nhanh còn thiếu gì. Chậm mà đúng tốt hơn nhanh mà dở dang.
::::

## Khi phỏng vấn hỏi

:::interview[Cách của bạn tốn bao nhiêu thời gian và bộ nhớ?]{level=junior}
**Em đi qua danh sách một lần, mỗi lần tra map trung bình tốn như nhau, nên thời gian là O(n). Map có thể giữ tới n phần tử, nên bộ nhớ cũng là O(n).**

Cách hai vòng lặp thì ngược lại: O(n²) thời gian nhưng gần như không tốn thêm bộ nhớ.
:::
