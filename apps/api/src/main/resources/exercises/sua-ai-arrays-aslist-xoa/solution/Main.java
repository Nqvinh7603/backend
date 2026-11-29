import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Main {

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String[] recipientLine = in.readLine().strip().split("\\s+");
        String[] blockedLine = in.readLine().strip().split("\\s+");

        // Sửa: Arrays.asList (và subList của nó) có kích thước cố định, removeIf ném UnsupportedOperationException ngay
        // khi có tài khoản bị chặn. Chép sang ArrayList để xoá được.
        List<String> recipients = new ArrayList<>(Arrays.asList(recipientLine).subList(1, recipientLine.length));
        Set<String> blocked = new HashSet<>(Arrays.asList(blockedLine).subList(1, blockedLine.length));

        int before = recipients.size();
        recipients.removeIf(blocked::contains);

        StringBuilder out = new StringBuilder();
        for (String id : recipients) {
            out.append("pay ").append(id).append('\n');
        }
        out.append("skipped ").append(before - recipients.size()).append('\n');
        System.out.print(out);
    }
}
