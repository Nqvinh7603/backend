---
title: Going live with HTTPS
goal: Open your API at your own domain over HTTPS, and let every merge into main put the new version on the server.
minutes: 60
---

You have an image on GHCR and an empty server. What is missing is a name in place of an IP address, encryption, and a way to release a new version without typing it by hand.

## In plain words

- A **domain** is a name you rent by the year. An **A record** in DNS says at which IP address that name lives.
- **HTTPS** is HTTP inside a layer of encryption called **TLS**. Somebody in the middle, such as the owner of a café's Wi-Fi, can neither read nor change it.
- A **certificate** is a statement that "whoever holds this key controls this domain", signed by an organisation that browsers trust. Caddy gets one and renews it by itself, for free.
- To **deploy** is to put a new version on the server and start it.

## Try it

**Step 1: point the domain.** Where you bought the domain, add a record: type `A`, name `expenses`, value the IP address of your server. Wait a few minutes, then ask:

```bash
nslookup expenses.example.com
```

It must answer with the IP address of your server. Replace the name and the address in this lesson with yours. If your provider has a firewall of its own, open ports 80 and 443 there too.

**Step 2: copy the files to the server.** From the project folder (`scp` copies files over SSH):

```bash
ssh deploy@203.0.113.10 "mkdir -p expenses"
scp compose.prod.yaml Caddyfile deploy@203.0.113.10:expenses/
```

**Step 3: create `.env` on the server itself.** Log in, run the two `openssl` commands written in `.env.example` to get two **new** values, then type `nano expenses/.env`:

```text
SITE_ADDRESS=expenses.example.com
APP_IMAGE=ghcr.io/your-name/expense-tracker:latest
DB_PASSWORD=the-first-value
JWT_SECRET=the-second-value
```

In `APP_IMAGE`, what follows `ghcr.io/` is your name and the name of your repository, in lower case. Type `chmod 600 expenses/.env` so that only `deploy` can read it.

**Step 4: the first start.** Open the page of your image under **Packages** on GitHub. If it says **Private**, go to **Package settings**, **Change visibility**, and pick **Public** so that the server can download it. The image holds no secrets. Then, on the server:

```bash
cd expenses
docker compose -f compose.prod.yaml up -d --wait
```

From your own machine, this time **without** `-k`:

```bash
curl https://expenses.example.com/actuator/health
```

**Step 5: give GitHub a key of its own.** Create a new pair in a folder **outside** the project (Windows: Git Bash), without a passphrase, because nobody will be there to type it:

```bash
ssh-keygen -t ed25519 -N "" -C "github-actions" -f deploy-key
cat deploy-key.pub | ssh deploy@203.0.113.10 "cat >> ~/.ssh/authorized_keys"
ssh-keyscan 203.0.113.10 > known-hosts
```

`ssh-keyscan` fetches the public key of the server, so that GitHub notices an impostor. Put everything into the secret store of the repository:

```bash
gh secret set SSH_PRIVATE_KEY -R your-name/expense-tracker < deploy-key
gh secret set SSH_KNOWN_HOSTS -R your-name/expense-tracker < known-hosts
gh secret set SSH_HOST -R your-name/expense-tracker --body "203.0.113.10"
gh secret set SSH_USER -R your-name/expense-tracker --body "deploy"
gh variable set SITE_URL -R your-name/expense-tracker --body "https://expenses.example.com"
```

Then delete the file `deploy-key` from your machine.

**Step 6: add a `deploy` job** at the end of `ci.yml`, at the same level as `image`:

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

`image` runs only for a push to `main`, so `deploy` does too. `pull` downloads the new version. `up` replaces the `app` container and leaves the database alone.

## Inside the machine

```mermaid
flowchart LR
    A["Browser"] -->|"1. where is this name?"| D["DNS"]
    A -->|"2. TLS, port 443"| C["Caddy"]
    C -->|"3. HTTP, private network"| B["app"]
    L["Let's Encrypt"] -->|"checks the domain"| C
```

**How does Caddy get a certificate?** It tells Let's Encrypt that it controls `expenses.example.com`. Let's Encrypt hands out a puzzle, looks the name up in DNS itself and calls that address for the answer. Only the machine that DNS points to can reply. That is why DNS and the ports have to be ready **before** you start Caddy.

**When a browser connects**, Caddy sends the certificate and proves that it holds the matching key. The two sides agree on a key used only for this connection and encrypt everything with it.

HTTPS protects only the road. It does not repair mistakes in your app.

## Common mistakes

**Certificate errors.** Read `docker compose -f compose.prod.yaml logs caddy`. Most often DNS points to the wrong place, or port 80 or 443 is blocked. Fix the cause first, because Let's Encrypt allows only a few failures per hour.

**The new version is broken.** `--wait` turns the job red, but by then the server is already running the broken version. In `.env`, replace `latest` with the id of the last good commit and run `up -d --wait` again. Once the code is fixed, **change it back to `latest`**, or later deploys will keep using the old one. This does not undo a migration that has already run.

**You edit `Caddyfile` and nothing changes.** Caddy reads the file only when it starts. Run `docker compose -f compose.prod.yaml restart caddy`.

## Your turn

1. Do steps 1 to 4. `curl` without `-k` must answer `"status":"UP"`.
2. Type `curl -I http://expenses.example.com`. Caddy must send you on to the `https://` address.
3. Do steps 5 and 6 on a branch, open a pull request, merge it. `test`, `image` and `deploy` go green one after another.
4. Change one error message in the code, merge, then call the real API.

You got it right when the new message shows up at your domain and you typed nothing on the server.

## Check yourself

::::deep[Between Caddy and `app` it is plain HTTP. Is that a problem?]
Not here. The two containers talk over a private network on one machine, and nothing goes out to the internet.
::::

::::deep[Why make a separate key for GitHub Actions instead of using yours?]
If that key leaks, you delete one line on the server and you can still log in yourself.
::::

::::deep[Does the app stop answering during a deploy?]
Yes, while the old container has stopped and the new one is still starting.
::::

## When an interviewer asks

:::interview[What happens between merging your code and users seeing the new version?]{level=junior}
**GitHub Actions runs the tests, builds the image and pushes it to the registry, then uses SSH to make the server download the new image and restart the app.**

If the app is not healthy, the job is red. Secrets live in `.env` on the server, not in the image. To go back, I start the image tagged with an older commit id.
:::
