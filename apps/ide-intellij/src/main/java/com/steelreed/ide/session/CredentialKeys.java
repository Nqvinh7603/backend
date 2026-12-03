package com.steelreed.ide.session;

import com.intellij.credentialStore.CredentialAttributes;

/**
 * Builds the password-store key with the plain {@code CredentialAttributes(String)} constructor, which exists from
 * IntelliJ 2024.1 to 2026.x. From Kotlin the same call resolves to the default-arguments constructor, which newer IDEs
 * deprecate; Java picks the exact overload, so the Plugin Verifier sees no deprecated usage on any supported IDE.
 */
final class CredentialKeys {

	private CredentialKeys() {
	}

	static CredentialAttributes forService(String serviceName) {
		return new CredentialAttributes(serviceName);
	}

}
