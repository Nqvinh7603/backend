void main() {
    int n = Integer.parseInt(IO.readln());
    int[] scores = new int[n];
    for (int i = 0; i < n; i++) {
        scores[i] = Integer.parseInt(IO.readln());
    }

    int best = 0; // chỉ số của người đang dẫn đầu

    // Người đầu tiên đang dẫn đầu, nên so từ người thứ hai. Dấu > giữ người đứng trước khi bằng điểm.
    for (int i = 1; i < scores.length; i++) {
        if (scores[i] > scores[best]) {
            best = i;
        }
    }

    IO.println(scores[best]);
    IO.println(best + 1);
}
