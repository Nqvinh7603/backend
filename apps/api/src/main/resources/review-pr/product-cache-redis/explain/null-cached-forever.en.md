# The "does not exist" marker is cached forever

Caching empty results is a defence against cache penetration, but here `NOT_FOUND` has no TTL. If anyone opens `/products/1201` before that product exists (a bot, a preview link, sequential ids), the product keeps returning 404 after it is created, because the create path never deletes the key. An attacker sending random ids turns each id into a key that lives forever, slowly filling Redis memory.

Fix: give the marker a short TTL (30–60 seconds) and delete the key when a product is created. Against large volumes of random ids, reject them up front with a format check or a Bloom filter instead of caching each id.
