// Lời hứa chung: nhận số tiền, trả về số tiền sau khi giảm.
interface Discount {
    int apply(int total);
}

// Giảm theo phần trăm: đã viết sẵn, bạn xem làm mẫu.
record PercentOff(int percent) implements Discount {
    @Override
    public int apply(int total) {
        return total - total * percent / 100;
    }
}

// Giảm theo phần trăm, nhưng số tiền giảm không vượt quá max.
record CappedPercentOff(int percent, int max) implements Discount {
    @Override
    public int apply(int total) {
        int off = total * percent / 100;
        if (off > max) {
            off = max;
        }
        return total - off;
    }
}

// Phần dưới đọc các kiểu giảm giá rồi áp dụng lần lượt. Bạn không cần sửa.
void main() {
    int total = Integer.parseInt(IO.readln());
    int count = Integer.parseInt(IO.readln());
    Discount[] discounts = new Discount[count];
    for (int i = 0; i < count; i++) {
        String kind = IO.readln();
        int percent = Integer.parseInt(IO.readln());
        if (kind.equals("PHANTRAM")) {
            discounts[i] = new PercentOff(percent);
        } else {
            int max = Integer.parseInt(IO.readln());
            discounts[i] = new CappedPercentOff(percent, max);
        }
    }
    for (int i = 0; i < count; i++) {
        total = discounts[i].apply(total);
        IO.println("Còn lại: " + total);
    }
}
