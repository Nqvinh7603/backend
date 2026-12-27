class Order {
    String customer;
    String code;

    Order(String customer) {
        this.customer = customer;
        // Viết code của bạn ở đây (có thể thêm trường ở phía trên)
        code = "DH";
    }
}

// Phần dưới tạo hết các đơn rồi mới in. Bạn không cần sửa.
void main() {
    int count = Integer.parseInt(IO.readln());
    Order[] orders = new Order[count];
    for (int i = 0; i < count; i++) {
        orders[i] = new Order(IO.readln());
    }
    for (int i = 0; i < count; i++) {
        IO.println(orders[i].code + " " + orders[i].customer);
    }
}
