import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class Main {

    // Phí rút tiền theo hạng khách; -1 nếu hạng không có trong bảng phí.
    static long fee(String tier) {
        long fee;
        switch (tier) {
            case "PLATINUM":
            case "GOLD":
                fee = 0;
                break;
            case "SILVER":
                fee = 1_100;
                // Sửa: thiếu break nên SILVER chạy tiếp xuống nhánh BASIC (fall-through) và nhận phí 3300.
                break;
            case "BASIC":
                fee = 3_300;
                break;
            default:
                fee = -1;
        }
        return fee;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) continue;
            String[] parts = line.strip().split("\\s+");
            String tier = parts[0];
            long amount = Long.parseLong(parts[1]);
            long fee = fee(tier);
            if (fee < 0) {
                out.append(tier).append(" unknown\n");
            } else {
                out.append(tier).append(' ').append(amount).append(" fee=").append(fee)
                    .append(" total=").append(amount + fee).append('\n');
            }
        }
        System.out.print(out);
    }
}
