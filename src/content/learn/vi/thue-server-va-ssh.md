---
title: Thuê server và SSH
goal: Có một máy Linux trên mạng, chỉ khoá của bạn mở được, sẵn Docker để chạy app.
minutes: 50
---

App đang chạy trên laptop của bạn. Tối bạn gập máy đi ngủ, Lan mở điện thoại ghi tiền ăn khuya thì không vào được. Bạn cần thuê một máy luôn bật, có địa chỉ cố định.

Máy ảo thuê theo tháng, đặt trong trung tâm dữ liệu, gọi là VPS (virtual private server). Bạn gõ lệnh trên máy đó từ xa bằng SSH (secure shell), một cách kết nối có mã hoá.

## Tạo cặp khoá SSH bằng ssh-keygen

Server vừa lên mạng là có chương trình tự động dò mật khẩu. Mật khẩu có thể bị đoán trúng, còn cặp khoá SSH thì trên thực tế là không, nên ta đăng nhập bằng khoá. Tạo cặp khoá trên máy bạn (Windows: trong PowerShell):

```bash
ssh-keygen -t ed25519
```

Nhấn Enter để lưu khoá ở thư mục mặc định. Nếu được hỏi có ghi đè (overwrite) không, trả lời `n` và dùng khoá đã có. Đặt một mật khẩu cho khoá (passphrase), để người lấy được laptop chưa dùng được khoá.

Lệnh đó tạo ra hai file. File có đuôi `.pub` là khoá công khai, sẽ đặt trên server, ai thấy cũng không sao. File kia là khoá riêng, chỉ để trên máy bạn, không gửi cho ai. In khoá công khai ra, lát nữa cần dán:

```bash
cat ~/.ssh/id_ed25519.pub
```

Khoá riêng cũng không đi qua mạng lúc đăng nhập. Máy bạn dùng nó ký lên một đoạn dữ liệu chỉ có ở lần kết nối này, server kiểm tra chữ ký bằng khoá công khai:

```java run
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.Signature;

public class Main {
    static boolean opens(PublicKey onServer, byte[] session, byte[] signature) throws Exception {
        Signature check = Signature.getInstance("Ed25519");
        check.initVerify(onServer);
        check.update(session);
        return check.verify(signature);
    }

    public static void main(String[] args) throws Exception {
        KeyPair mine = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        byte[] today = "phiên số 1".getBytes();

        Signature signer = Signature.getInstance("Ed25519");
        signer.initSign(mine.getPrivate());
        signer.update(today);
        byte[] signature = signer.sign();

        System.out.println("Phiên này: " + opens(mine.getPublic(), today, signature));
        System.out.println("Dùng lại cho phiên khác: " + opens(mine.getPublic(), "phiên số 2".getBytes(), signature));
    }
}
```

```output
Phiên này: true
Dùng lại cho phiên khác: false
```

Khoá ở bài JWT vừa ký vừa kiểm tra được. Ở đây server chỉ có khoá công khai nên kiểm tra được chữ ký mà không ký thay bạn được. Chữ ký bị chép trộm cũng không dùng được cho lần kết nối khác.

## Thuê VPS, đăng nhập SSH và tạo user deploy

Ở trang của nhà cung cấp, chọn:

- Hệ điều hành Ubuntu Server 26.04 LTS.
- 2 GB RAM, ở nơi gần người dùng.
- Mục SSH key: dán dòng vừa in, bắt đầu bằng `ssh-ed25519`.

Xem giá trước khi bấm. Tắt máy thường vẫn bị tính tiền, phải xoá máy thì mới thôi tính. Dưới đây địa chỉ máy là `203.0.113.10`, hãy thay bằng của bạn.

```bash
ssh root@203.0.113.10
```

Lần đầu, SSH in fingerprint, chuỗi ngắn để nhận ra đúng server đó, và hỏi bạn có tin không. So với chuỗi trên trang của nhà cung cấp nếu có, rồi gõ `yes`. Nếu báo `Permission denied (publickey)` thì server không nhận khoá nào của bạn, thường do sai tên user hoặc dán thiếu khoá.

Bạn đang là `root`, user có mọi quyền, gõ nhầm một lệnh có thể hỏng cả máy. Vì vậy hãy tạo một user thường tên `deploy` và dùng nó từ đây. Nếu nhà cung cấp tạo sẵn user `ubuntu` thì đăng nhập bằng tên đó, bỏ qua các lệnh dưới đây, và dùng `ubuntu` thay cho `deploy`.

```bash
adduser deploy
adduser deploy sudo
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
install -m 600 -o deploy -g deploy ~/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
```

`adduser` hỏi mật khẩu mới, dùng cho `sudo`, lệnh chạy một việc bằng quyền `root`. Hai dòng `install` chép khoá công khai sang cho `deploy`.

## Tắt đăng nhập bằng mật khẩu, bật tường lửa ufw và cài Docker

Giữ cửa sổ dòng lệnh này mở. Mở cửa sổ thứ hai, đăng nhập bằng `ssh deploy@203.0.113.10`. Đăng nhập được rồi mới làm tiếp, ở cửa sổ thứ hai. Nếu đóng cửa sổ cũ sớm mà cấu hình sai thì chỉ còn cách vào bằng console, màn hình điều khiển máy trên trang của nhà cung cấp.

Tắt đăng nhập SSH bằng mật khẩu và bằng `root`: gõ `sudo nano /etc/ssh/sshd_config.d/00-hardening.conf`, ghi ba dòng, lưu bằng Ctrl+O và Enter, thoát bằng Ctrl+X.

```text
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
```

Kiểm tra cú pháp, nếu đúng thì cho SSH đọc lại cấu hình:

```bash
sudo sshd -t && sudo systemctl reload ssh
```

Rồi bật tường lửa (firewall), chương trình chặn kết nối vào các cổng không được phép, và chỉ mở SSH với hai cổng web. Dòng đầu phải chạy trước `enable`, nếu không tường lửa chặn luôn SSH:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
```

`ufw` không chặn được cổng mà Docker mở bằng `ports`. Vì vậy `compose.prod.yaml` không ghi `ports` cho database.

Cuối cùng, cập nhật máy và cài Docker:

```bash
sudo apt update && sudo apt upgrade
sudo apt install docker.io docker-compose-v2
sudo usermod -aG docker deploy
```

Dòng cuối cho `deploy` gõ `docker` không cần `sudo`. Ai dùng được Docker thì có thể lấy được quyền `root`, nên hãy giữ khoá của `deploy` cẩn thận như khoá của `root`. Gõ `exit` rồi vào lại để quyền mới có hiệu lực.

## Tự làm

1. Làm hết các phần trên với máy của bạn.
2. Từ máy bạn, thử vào bằng `root`. Phải bị từ chối:

```text
root@203.0.113.10: Permission denied (publickey).
```

3. Vào bằng `deploy`, rồi chạy:

```bash
sudo ufw status
docker run --rm hello-world
```

Bạn đã đúng khi `ufw` ghi `Status: active` với `OpenSSH` và `80,443/tcp`, còn Docker in `Hello from Docker!` mà không cần `sudo`.

## Tự kiểm tra

::::deep[Ai đó chép được file `authorized_keys` trên server. Họ vào được máy không?]
Không. File đó chỉ có khoá công khai, dùng để kiểm tra chữ ký. Muốn ký thì phải có khoá riêng trên máy bạn.
::::

::::deep[Vì sao phải thử ở cửa sổ thứ hai trước khi đóng cửa sổ thứ nhất?]
Phiên đang mở không bị ngắt khi SSH đọc lại cấu hình, nên cấu hình sai thì vẫn còn chỗ để sửa.
::::

::::deep[Đã tắt mật khẩu, chỉ dùng khoá. Laptop bị mất thì sao?]
Người lấy được laptop còn phải biết mật khẩu của khoá. Dù vậy, hãy vào bằng console và xoá khoá đó trong `authorized_keys` ngay.
::::

## Khi phỏng vấn hỏi

:::interview[Nhận một server Linux mới, bạn làm gì trước khi đưa app lên?]{level=junior}
**Em tạo user thường, chỉ cho đăng nhập SSH bằng khoá, cấm `root` đăng nhập qua SSH, và bật tường lửa chỉ mở SSH, 80 và 443.**

Em luôn thử đăng nhập ở cửa sổ thứ hai trước khi đóng cửa sổ đang mở. Cổng Docker mở ra không bị `ufw` chặn, nên database không được mở cổng.
:::
