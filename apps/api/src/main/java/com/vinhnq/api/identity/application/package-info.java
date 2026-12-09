/**
 * Identity module API (Spring Modulith named interface): linked sign-in identities, today GitHub. Other modules read a
 * member's GitHub username through {@link com.vinhnq.api.identity.application.Identities#githubUsername(long)}.
 */
@NamedInterface("application")
package com.vinhnq.api.identity.application;

import org.springframework.modulith.NamedInterface;
