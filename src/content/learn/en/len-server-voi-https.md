---
title: Going live with HTTPS
goal: Open your API at your own domain over HTTPS, and let every merge into main put the new version on the server.
minutes: 60
---

Your image is on GHCR and your server has Docker. By the end of this lesson other people can open your API at an `https://` address, and every merge into `main` makes the server run the new version automatically.

You do it by hand once, to understand each step, and then let GitHub Actions do it automatically.

## Point a domain at your server with a DNS A record

A domain is a name such as `example.com` that you rent by the year. DNS is the system that turns a domain into an IP address. To make the domain lead to your server, go to the site where you bought it and add a DNS record: type `A`, name `expenses`, value the IP address of your server. Wait a few minutes, then ask:

```bash
nslookup expenses.example.com
```

It must answer with the IP address of your server. Replace the name and the address in this lesson with yours. If your provider has a firewall of its own, open ports 80 and 443 there too.

Do this before you start the app, because the domain has to point to your server before you can get an HTTPS certificate.

## Run Docker Compose on the server for the first time

From the project folder, copy two files to the server. `scp` copies files over SSH:

```bash
ssh deploy@203.0.113.10 "mkdir -p expenses"
scp compose.prod.yaml Caddyfile deploy@203.0.113.10:expenses/
```

The `.env` file is created on the server itself. Log in, run the two `openssl` commands written in `.env.example` to get two new values, and do not reuse the ones from your own machine. Then type `nano expenses/.env`:

```text
SITE_ADDRESS=expenses.example.com
APP_IMAGE=ghcr.io/your-name/expense-tracker:latest
DB_PASSWORD=the-first-value
JWT_SECRET=the-second-value
```

In `APP_IMAGE`, what follows `ghcr.io/` is your name and the name of your repository, in lower case. Type `chmod 600 expenses/.env` so that only `deploy` can read it.

The server also has to be able to download the image. Open the page of your image under Packages on GitHub, and if it says Private, go to Package settings, Change visibility, and pick Public. The image holds no secrets. Then, on the server:

```bash
cd expenses
docker compose -f compose.prod.yaml up -d --wait
```

Now call the API from your own machine, this time without `-k` (which ignores certificate errors):

```bash
curl https://expenses.example.com/actuator/health
```

## Get an HTTPS certificate from Let's Encrypt with Caddy

HTTPS is HTTP encrypted with a protocol called TLS, so whoever runs the Wi-Fi can neither read nor change what you send. The browser also needs to know that it is connected to the real `expenses.example.com`. A certificate is the file that proves it, signed by an organisation that browsers trust.

```mermaid
flowchart LR
    A["Browser"] -->|"1. where is this name?"| D["DNS"]
    A -->|"2. TLS, port 443"| C["Caddy"]
    C -->|"3. HTTP, private network"| B["app"]
    L["Let's Encrypt"] -->|"checks the domain"| C
```

Caddy is the web server that receives HTTPS requests and passes them on to `app`. It gets and renews its certificate automatically from Let's Encrypt, an organisation that issues certificates for free. Before issuing one, Let's Encrypt gives Caddy a test called a challenge, looks the domain up in DNS and calls that address for the answer. Only the machine that DNS points to can reply, which is why DNS and the ports have to be ready first.

If `curl` reports a certificate error, read `docker compose -f compose.prod.yaml logs caddy`. Most often DNS points to the wrong place, or port 80 or 443 is blocked. Fix the cause before you try again, because Let's Encrypt allows only a few failures per hour.

## Deploy automatically with GitHub Actions over SSH

Putting a new version on the server is called deploying. GitHub Actions needs an SSH key of its own to log in to the server. Create a new key pair in a folder outside the project (Windows: Git Bash), without a passphrase, because the job runs automatically:

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions" -f deploy-key
cat deploy-key.pub | ssh deploy@203.0.113.10 "cat >> ~/.ssh/authorized_keys"
ssh-keyscan 203.0.113.10 > known-hosts
```

`ssh-keyscan` fetches the public key of the server, so that GitHub Actions knows it is connecting to the right server. Save these values in GitHub Secrets, which holds the secret values of a repository. `SITE_URL` is not secret, so it is saved as a variable. Then delete the file `deploy-key` from your machine:

```bash
gh secret set SSH_PRIVATE_KEY -R your-name/expense-tracker < deploy-key
gh secret set SSH_KNOWN_HOSTS -R your-name/expense-tracker < known-hosts
gh secret set SSH_HOST -R your-name/expense-tracker --body "203.0.113.10"
gh secret set SSH_USER -R your-name/expense-tracker --body "deploy"
gh variable set SITE_URL -R your-name/expense-tracker --body "https://expenses.example.com"
```

At the end of `ci.yml`, add a `deploy` job at the same level as `image`:

```yaml file=".github/workflows/ci.yml"
  deploy:
    needs: image
    runs-on: ubuntu-latest
    timeout-minutes: 10
    # Two deploys never run at the same time.
    concurrency: deploy
    env:
      SSH_TARGET: ${{ secrets.SSH_USER }}@${{ secrets.SSH_HOST }}
    steps:
      - uses: actions/checkout@v7
      - name: Set up SSH
        env:
          SSH_PRIVATE_KEY: ${{ secrets.SSH_PRIVATE_KEY }}
          SSH_KNOWN_HOSTS: ${{ secrets.SSH_KNOWN_HOSTS }}
        run: |
          install -m 700 -d ~/.ssh
          printf '%s\n' "$SSH_PRIVATE_KEY" > ~/.ssh/id_ed25519
          printf '%s\n' "$SSH_KNOWN_HOSTS" > ~/.ssh/known_hosts
          chmod 600 ~/.ssh/id_ed25519
      # The .env file with the secrets already lives on the server and is never copied.
      - name: Copy the compose files
        run: scp -r compose.prod.yaml Caddyfile "$SSH_TARGET:expenses/"
      # --wait makes this step fail when the new version does not become healthy.
      - name: Start the new version
        run: |
          ssh "$SSH_TARGET" 'cd expenses \
            && docker compose -f compose.prod.yaml pull app \
            && docker compose -f compose.prod.yaml up -d --wait --wait-timeout 180'
      - name: Ask the live site
        env:
          SITE_URL: ${{ vars.SITE_URL }}
        run: curl --fail --silent --show-error --retry 5 "$SITE_URL/actuator/health"
```

`image` runs only for a push to `main`, so `deploy` does too. `up` replaces the `app` container and leaves the database alone. `.env` is not copied anywhere.

If the new version is broken, `--wait` makes the job fail (red), but by then the server is already running it. To go back, open `.env` on the server, replace `latest` with the id of the last good commit and run `up -d --wait` again. Once the code is fixed, change it back to `latest`, or later deploys will keep using the old one. This does not undo a migration that has already run.

After a change to `Caddyfile` you also have to run `docker compose -f compose.prod.yaml restart caddy`, because Caddy does not reread the file by itself when it changes.

## Your turn

1. Point the domain and start the app by hand. `curl` without `-k` must answer `"status":"UP"`.
2. Type `curl -I http://expenses.example.com`. Caddy must send you on to the `https://` address.
3. Create the key for GitHub, add the `deploy` job on a branch, open a pull request, merge it. `test`, `image` and `deploy` go green one after another.
4. Change one error message in the code, merge, then call the real API.

You got it right when the new message shows up at your domain and you typed nothing on the server.

## Check yourself

::::deep[Between Caddy and `app` it is plain HTTP. Is that a problem?]
Not here. The two containers talk over a private network on one machine, and nothing goes out to the internet.
::::

::::deep[Why make a separate key for GitHub Actions instead of using yours?]
If that key leaks, you delete its line from `authorized_keys`, and your own key keeps working.
::::

::::deep[Does the app stop answering during a deploy?]
Yes, while the old container has stopped and the new one is still starting.
::::

## When an interviewer asks

:::interview[What happens between merging your code and users seeing the new version?]{level=junior}
**GitHub Actions runs the tests, builds the image and pushes it to the registry, then uses SSH to make the server download the new image and restart the app.**

If the app is not healthy, the job is red. Secrets live in `.env` on the server, not in the image. To go back, I start the image tagged with an older commit id.
:::
