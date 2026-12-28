---
title: Giải bài code trước mặt người khác
goal: Có một quy trình để đi từ đề bài tới code chạy đúng, và nói ra được mình đang nghĩ gì.
minutes: 35
---

Ở nhà bạn viết được code. Khi có người ngồi nhìn, bạn không nghĩ ra gì, gõ rồi lại xoá. Chuyện này xảy ra với cả người giỏi. Cách khắc phục là làm theo các bước có thứ tự, và tập tới khi không cần nhớ lại từng bước.

Đề hôm nay: "Cho danh sách số tiền đã chi và một ngân sách. Tìm hai khoản cộng lại đúng bằng ngân sách."

## Hỏi lại đề và làm tay một ví dụ trước khi viết code

Nếu gõ code ngay, bạn dễ viết xong mới biết mình hiểu sai đề. Hãy nói lại đề bằng lời của bạn trước, và hỏi những gì đề chưa nói:

> Em cần trả về vị trí của hai khoản khác nhau, đúng không ạ? Có nhiều cặp thì trả cặp nào cũng được? Không có cặp nào thì trả gì? Danh sách dài cỡ nào?

Giả sử câu trả lời là: đúng, cặp nào cũng được, không có thì trả mảng rỗng, và danh sách có thể rất dài.

Rồi làm tay một ví dụ nhỏ. Tính bằng nghìn đồng: `120, 45, 80, 35`, ngân sách `125`. Cộng 120 với từng số sau nó ra 165, 200, 155, không có tổng nào bằng 125. Cộng 45 với 80 ra 125. Vậy đáp án là vị trí 1 và 2 (đếm từ 0).

## Viết cách dùng hai vòng lặp O(n²) trước

Việc vừa làm bằng tay chính là hai vòng lặp lồng nhau. Cách này chậm nhưng đúng, nên viết nó ra trước, vừa viết vừa nói:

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

Tiếp theo, nói cách này tốn bao nhiêu thời gian. Nếu không có đáp án thì phải thử mọi cặp: 10 khoản là 45 cặp, 1.000 khoản đã là 499.500 cặp. Danh sách dài gấp 10 thì số việc tăng khoảng 100 lần, viết gọn là O(n²). Đề nói danh sách có thể rất dài, nên cần cách khác.

## Dùng HashMap để giảm thời gian xuống O(n)

Khi xét số 80, bạn cần tìm số 45, vì `125 - 80 = 45`. `HashMap` cho biết ngay đã gặp số 45 chưa và ở vị trí nào, không phải dò lại danh sách. Vậy chỉ cần đi qua danh sách một lần, gặp số nào thì lưu vào map:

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

Khoá của `seen` là số tiền, giá trị là vị trí. Danh sách dài gấp 10 thì số việc cũng chỉ gấp 10, viết là O(n). Đổi lại là tốn thêm bộ nhớ, vì map có thể giữ gần hết danh sách.

Chạy đúng ví dụ rồi vẫn chưa xong. Hãy tự tìm trường hợp khó và nói thành tiếng. Danh sách rỗng thì vòng lặp không chạy, hàm trả mảng rỗng. Có hai khoản 50 với ngân sách 100 thì khi xét khoản sau, map đã có khoản trước. Trường hợp còn lại là chỉ có một khoản 50. Nếu bạn lỡ ghi vào map trước khi tra, khoản đó bị ghép với chính nó:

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

Vì vậy phải tra map trước, ghi vào map sau.

## Nói ra chỗ đang kẹt và làm theo bảy bước

Người phỏng vấn muốn thấy cách bạn làm việc, code chỉ là một phần. Nếu bạn im lặng, họ không biết bạn đang nghĩ gì để gợi ý. Khi kẹt, hãy nói đúng chỗ kẹt, ví dụ: "Em cần biết số này đã gặp chưa mà không phải dò lại".

Đây là bảy bước vừa làm trong bài, để bạn tập theo:

1. Nói lại đề.
2. Hỏi về dữ liệu vào: có rỗng không, lớn cỡ nào, có trùng không.
3. Làm tay một ví dụ nhỏ.
4. Viết cách đơn giản nhất.
5. Nói cách đó tốn bao nhiêu thời gian và bộ nhớ.
6. Cải tiến nếu cần.
7. Tự thử vài trường hợp khó.

## Tự làm

Đề: "Tìm trong danh sách mã chuyển khoản mã đầu tiên bị ghi lần thứ hai." Với `A7, B2, C9, B2, A7` thì đáp án là `B2`. Không có mã trùng thì trả `null`.

1. Đặt giờ 25 phút, bật ghi âm, đi đủ bảy bước thành tiếng.
2. Viết cách hai vòng lặp trước, chạy đúng rồi mới viết cách dùng `Set`, kiểu tập hợp không chứa phần tử trùng. Nhớ rằng `add` trả về `false` khi phần tử đã có.
3. Thử danh sách rỗng, một mã, và không mã nào trùng.
4. Nghe lại và tìm đoạn im lặng quá 30 giây.

Hôm sau làm lại từ trang trắng, rồi sang [Luyện tập](https://steelreed.com/practice/).

## Tự kiểm tra

::::deep[Vì sao nên nói cách chậm ra trước, dù bạn đã nghĩ tới cách nhanh?]
Nó cho thấy bạn hiểu đề, và nếu cách nhanh bị kẹt thì bạn vẫn có một lời giải chạy đúng.
::::

::::deep[Danh sách có hai khoản cùng 45. Lần `put` thứ hai ghi đè vị trí cũ. Có làm sai kết quả không?]
Với đề này thì không, vì cặp nào cũng được. Nếu đề đòi cặp đứng sớm nhất thì có, lúc đó chỉ ghi khi chưa có khoá.
::::

::::deep[Hết giờ mà cách nhanh chưa xong. Nên làm gì?]
Nói rõ: cách chậm đã chạy đúng, cách nhanh còn thiếu gì. Một lời giải chậm mà đúng tốt hơn một lời giải nhanh chưa chạy được.
::::

## Khi phỏng vấn hỏi

:::interview[Cách của bạn tốn bao nhiêu thời gian và bộ nhớ?]{level=junior}
**Em đi qua danh sách một lần, mỗi lần tra map trung bình tốn như nhau, nên thời gian là O(n). Map có thể giữ tới n phần tử, nên bộ nhớ cũng là O(n).**

Cách hai vòng lặp thì ngược lại: O(n²) thời gian nhưng gần như không tốn thêm bộ nhớ.
:::
