package com.capstone.deepterview.domain.member.service;

import com.capstone.deepterview.domain.member.domain.OAuthProvider;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class OAuth2CodeStore {

	private static final Duration CODE_TTL = Duration.ofSeconds(60);
	private static final int CODE_BYTE_LENGTH = 32;
	private static final int MAX_PENDING_CODES = 10_000;

	private final SecureRandom secureRandom = new SecureRandom();
	private final ConcurrentHashMap<String, PendingOAuth2Login> store = new ConcurrentHashMap<>();

	public String issueCode(Long userId, OAuthProvider provider, String providerId) {
		Instant now = Instant.now();
		purgeExpired(now);

		if (store.size() >= MAX_PENDING_CODES) {
			store.clear();
		}

		byte[] randomBytes = new byte[CODE_BYTE_LENGTH];
		secureRandom.nextBytes(randomBytes);
		String code = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);

		store.put(code, new PendingOAuth2Login(userId, provider, providerId, now.plus(CODE_TTL)));
		return code;
	}

	public Optional<PendingOAuth2Login> consume(String code) {
		if (code == null || code.isBlank()) {
			return Optional.empty();
		}
		Instant now = Instant.now();
		PendingOAuth2Login pending = store.remove(code.trim());
		purgeExpired(now);
		if (pending == null || !now.isBefore(pending.expiresAt())) {
			return Optional.empty();
		}
		return Optional.of(pending);
	}

	private void purgeExpired(Instant now) {
		store.entrySet().removeIf(entry -> !now.isBefore(entry.getValue().expiresAt()));
	}

	public record PendingOAuth2Login(
			Long userId,
			OAuthProvider provider,
			String providerId,
			Instant expiresAt
	) {
	}
}
