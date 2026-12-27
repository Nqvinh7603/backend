void main() {
    int n = Integer.parseInt(IO.readln());
    int[] scores = new int[n];
    for (int i = 0; i < n; i++) {
        scores[i] = Integer.parseInt(IO.readln());
    }

    int best = 0; // chỉ số của người đang dẫn đầu

    // Viết code của bạn ở đây

    IO.println(scores[best]);
    IO.println(best + 1);
}
