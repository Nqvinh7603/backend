# The response tells anyone which emails have an account

A registered email gets `202`, an unknown one gets `404`. A script can test a leaked list of 100,000 emails and learn exactly who has an account here, then target them with credential stuffing or phishing ("we noticed a reset request on your account"). For a sensitive service, just having an account is private information.

Fix: always return the same `202` with the same body, for example "If this email is registered, a reset link has been sent". Make both paths take similar time too: send the mail asynchronously (or after commit through a queue) so a known email is not measurably slower than an unknown one. Rate-limit the endpoint per IP and per email.
