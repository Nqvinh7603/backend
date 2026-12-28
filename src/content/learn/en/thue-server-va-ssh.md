---
title: Renting a server and SSH
goal: Have a Linux machine on the internet that only your key can open, with Docker ready to run your app.
minutes: 50
---

Your app runs on your laptop. At night you close the lid and go to bed, and when Lan picks up a phone to note down a late snack, nothing answers. You need a machine that is always on and has a fixed address, so you rent one.

A virtual machine rented by the month in a data centre is called a VPS (virtual private server). You type commands on it from a distance with SSH (secure shell).

## Make the key before you have a door

As soon as a machine is online, programs start trying passwords on it. A password can be guessed, so we get in with a key pair instead, which in practice cannot. Create one on your own machine (Windows: in PowerShell):

```bash
ssh-keygen -t ed25519
```

Press Enter to accept the usual place. If you already have a key, answer `n`. Give the key a passphrase, so that losing your laptop does not mean losing your server.

The command made two files. The one ending in `.pub` is the public key. It goes on the server and does no harm if others see it. The other one is the private key. It stays on your machine and goes to nobody. Print the public key, you will paste it shortly:

```bash
cat ~/.ssh/id_ed25519.pub
```

The private key does not travel over the network when you log in, either. Your machine uses it to sign some data that belongs to this one connection, and the server checks the signature with the public key:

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
        byte[] today = "session 1".getBytes();

        Signature signer = Signature.getInstance("Ed25519");
        signer.initSign(mine.getPrivate());
        signer.update(today);
        byte[] signature = signer.sign();

        System.out.println("This session: " + opens(mine.getPublic(), today, signature));
        System.out.println("Reused for another one: " + opens(mine.getPublic(), "session 2".getBytes(), signature));
    }
}
```

```output
This session: true
Reused for another one: false
```

Your JWT key can both sign and check. Here the two jobs are split: the server can check but cannot sign in your place. And a stolen signature is of no use for the next connection.

## Rent the machine and log in

On your provider's site, choose:

- The operating system Ubuntu Server 26.04 LTS.
- 2 GB of memory, in a place close to your users.
- Under SSH keys, paste the line you just printed. It starts with `ssh-ed25519`.

Check the price before you click. A machine that is switched off usually still costs money; you have to delete it to stop paying. Below, the address is `203.0.113.10`. Use your own instead.

```bash
ssh root@203.0.113.10
```

The first time, SSH prints the fingerprint of the machine and asks whether you trust it. Compare it with the one on your provider's site, if it shows one, then type `yes`. If you get `Permission denied (publickey)`, the server accepts none of your keys, usually because the user name is wrong or the key was not pasted in full.

You are now `root`, the user who may do anything, and one mistyped command can break the whole machine. So create an ordinary user called `deploy` and use it from here on. If your provider gives you a user called `ubuntu`, log in with that name, skip this part, and use it wherever you read `deploy`.

```bash
adduser deploy
adduser deploy sudo
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
install -m 600 -o deploy -g deploy ~/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
```

`adduser` asks for a new password. It is for `sudo`, the command that borrows the rights of `root` for one task. The two `install` lines copy the public key over to `deploy`.

## Lock the door without locking yourself out

Keep this window open. Open a second one and log in with `ssh deploy@203.0.113.10`. Go on only once that works, in the second window. If you close the old window too early and the settings are wrong, the only way left is the console on your provider's site.

Turn off logging in with a password and as `root`: type `sudo nano /etc/ssh/sshd_config.d/00-hardening.conf`, write these three lines, save with Ctrl+O and Enter, leave with Ctrl+X.

```text
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
```

Check the syntax and, if it is right, make SSH read its settings again:

```bash
sudo sshd -t && sudo systemctl reload ssh
```

Then turn on the firewall, with only SSH and the two web ports open. The first line has to come before `enable`, or you lose SSH as well:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
```

This firewall has a hole: a port that Docker opens with `ports` goes around `ufw`. That is why `compose.prod.yaml` gives the database no `ports`.

Now update the machine and install Docker:

```bash
sudo apt update && sudo apt upgrade
sudo apt install docker.io docker-compose-v2
sudo usermod -aG docker deploy
```

The last line lets `deploy` type `docker` without `sudo`. Whoever may use Docker can take over `root`, so guard the key of `deploy` as you would the key of `root`. Type `exit` and log in again for the new right to take effect.

## Your turn

1. Do everything above on a machine of your own.
2. From your own machine, try to log in as `root`. You must be refused:

```text
root@203.0.113.10: Permission denied (publickey).
```

3. Log in as `deploy` and run:

```bash
sudo ufw status
docker run --rm hello-world
```

You got it right when `ufw` says `Status: active` and lists `OpenSSH` and `80,443/tcp`, and Docker prints `Hello from Docker!` without `sudo`.

## Check yourself

::::deep[Somebody copies the file `authorized_keys` from your server. Can they log in?]
No. It holds only public keys, which check signatures. To sign, they would need the private key on your machine.
::::

::::deep[Why test in a second window before closing the first?]
An open session is not cut off when SSH reads its settings again. If the settings are wrong, you still have that window to repair them.
::::

::::deep[Passwords are off and only keys work. What if your laptop is stolen?]
The thief still needs its passphrase. Log in through the console and delete that key from the server right away.
::::

## When an interviewer asks

:::interview[You are given a new Linux server. What do you do before putting an app on it?]{level=junior}
**I create an ordinary user with `sudo`, allow SSH by key only, forbid `root`, and turn on a firewall that opens only SSH, 80 and 443.**

I always test the login in a second window before closing the first. `ufw` does not block ports opened by Docker, so the database must not publish one.
:::
