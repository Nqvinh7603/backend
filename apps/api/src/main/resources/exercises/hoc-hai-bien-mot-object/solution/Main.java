class Order {
    String customer;
    int price;
    int quantity;

    Order(String customer, int price, int quantity) {
        this.customer = customer;
        this.price = price;
        this.quantity = quantity;
    }

    String describe() {
        return customer + ": " + price * quantity;
    }
}

// Trả về một đơn riêng để tính thử, nội dung giống hệt đơn được đưa vào.
Order copyOf(Order order) {
    return new Order(order.customer, order.price, order.quantity);
}

// Phần dưới tính giá thử rồi in đơn gốc. Bạn không cần sửa.
void main() {
    String customer = IO.readln();
    int price = Integer.parseInt(IO.readln());
    int quantity = Integer.parseInt(IO.readln());
    Order order = new Order(customer, price, quantity);

    int tries = Integer.parseInt(IO.readln());
    for (int i = 0; i < tries; i++) {
        int percent = Integer.parseInt(IO.readln());
        Order trial = copyOf(order);
        trial.price = trial.price - trial.price * percent / 100;
        IO.println("Thử giảm " + percent + "% -> " + trial.describe());
    }
    IO.println("Đơn gốc -> " + order.describe());
}
