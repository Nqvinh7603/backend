import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.StringTokenizer;

public class Main {

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        int n = Integer.parseInt(in.readLine().strip());
        StringTokenizer tokens = new StringTokenizer(in.readLine());
        // Sửa: từng giao dịch vừa int nhưng tổng thì không (2 giao dịch 2 tỷ đã vượt 2^31 - 1), int tràn số thì quay
        // vòng sang âm mà không báo lỗi. Cộng dồn và chia trên long.
        long sum = 0;
        for (int i = 0; i < n; i++) {
            int value = Integer.parseInt(tokens.nextToken());
            sum += value;
        }
        long average = sum / n;
        System.out.println("sum " + sum);
        System.out.println("average " + average);
    }
}
