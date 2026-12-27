record Order(String code, int total, String status) {
}

// Giữ lại các đơn mà rule trả về true.
List<Order> keep(List<Order> orders, Predicate<Order> rule) {
    List<Order> kept = new ArrayList<>();
    for (Order order : orders) {
        if (rule.test(order)) {
            kept.add(order);
        }
    }
    return kept;
}

// In một dòng gồm các mã đơn.
void print(String label, List<Order> orders) {
    String line = label + ":";
    for (Order order : orders) {
        line = line + " " + order.code();
    }
    if (orders.size() == 0) {
        line = line + " không có";
    }
    IO.println(line);
}

void main() {
    int count = Integer.parseInt(IO.readln());
    List<Order> orders = new ArrayList<>();
    for (int i = 0; i < count; i++) {
        String code = IO.readln();
        int total = Integer.parseInt(IO.readln());
        String status = IO.readln();
        orders.add(new Order(code, total, status));
    }

    // Viết code của bạn ở đây: sửa phần bên phải dấu = của ba dòng này
    Predicate<Order> isPaid = order -> false;
    Predicate<Order> isBig = order -> false;
    Comparator<Order> byTotal = (first, second) -> 0;

    print("Đã trả", keep(orders, isPaid));
    print("Đơn lớn", keep(orders, isBig));
    orders.sort(byTotal);
    print("Rẻ trước", orders);
}
