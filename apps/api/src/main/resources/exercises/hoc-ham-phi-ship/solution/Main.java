int shippingFee(int km, int orderTotal) {
    // Mỗi trường hợp xong thì trả kết quả luôn, nên không cần else.
    if (orderTotal >= 300_000) {
        return 0;
    }
    if (km <= 3) {
        return 15_000;
    }
    return 15_000 + (km - 3) * 4_000;
}

void main() {
    int km = Integer.parseInt(IO.readln());
    int orderTotal = Integer.parseInt(IO.readln());
    IO.println(shippingFee(km, orderTotal));
}
