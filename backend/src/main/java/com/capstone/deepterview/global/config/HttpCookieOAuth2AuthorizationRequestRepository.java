package com.capstone.deepterview.global.config;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.stereotype.Component;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;

import java.util.Base64;
import java.util.Optional;
import java.util.Map;
import java.util.HashMap;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

@Component
@RequiredArgsConstructor
public class HttpCookieOAuth2AuthorizationRequestRepository
		implements AuthorizationRequestRepository<OAuth2AuthorizationRequest> {
	private final ObjectMapper objectMapper;
	@Value("${jwt.secret}") private String jwtSecret;

	private static final String COOKIE_NAME = "oauth2_auth_request";
	private static final int COOKIE_EXPIRE_SECONDS = 180;

	@Override
	public OAuth2AuthorizationRequest loadAuthorizationRequest(HttpServletRequest request) {
		return getCookie(request, COOKIE_NAME)
				.map(cookie -> deserialize(cookie.getValue()))
				.orElse(null);
	}

	@Override
	public void saveAuthorizationRequest(OAuth2AuthorizationRequest authorizationRequest,
										 HttpServletRequest request, HttpServletResponse response) {
		if (authorizationRequest == null) {
			deleteCookie(request, response);
			return;
		}
		response.addHeader("Set-Cookie", cookieHeader(serialize(authorizationRequest), COOKIE_EXPIRE_SECONDS, request));
	}

	@Override
	public OAuth2AuthorizationRequest removeAuthorizationRequest(
			HttpServletRequest request, HttpServletResponse response) {
		OAuth2AuthorizationRequest authorizationRequest = loadAuthorizationRequest(request);
		deleteCookie(request, response);
		return authorizationRequest;
	}

	private Optional<Cookie> getCookie(HttpServletRequest request, String name) {
		Cookie[] cookies = request.getCookies();
		if (cookies != null) {
			for (Cookie cookie : cookies) {
				if (cookie.getName().equals(name)) {
					return Optional.of(cookie);
				}
			}
		}
		return Optional.empty();
	}

	private void deleteCookie(HttpServletRequest request, HttpServletResponse response) {
		response.addHeader("Set-Cookie", cookieHeader("", 0, request));
	}

	private String cookieHeader(String value, int maxAge, HttpServletRequest request) {
		String header = COOKIE_NAME + "=" + value
				+ "; Path=/; HttpOnly; Max-Age=" + maxAge + "; SameSite=Lax";
		return isSecureRequest(request) ? header + "; Secure" : header;
	}

	private boolean isSecureRequest(HttpServletRequest request) {
		if (request.isSecure()) {
			return true;
		}
		String forwardedProto = request.getHeader("X-Forwarded-Proto");
		return forwardedProto != null && "https".equalsIgnoreCase(forwardedProto.split(",")[0].trim());
	}

	private String serialize(OAuth2AuthorizationRequest request) {
		try {
			Map<String, Object> fields = new HashMap<>();
			fields.put("authorizationUri", request.getAuthorizationUri());
			fields.put("clientId", request.getClientId());
			fields.put("redirectUri", request.getRedirectUri());
			fields.put("scopes", request.getScopes());
			fields.put("state", request.getState());
			fields.put("additionalParameters", request.getAdditionalParameters());
			fields.put("authorizationRequestUri", request.getAuthorizationRequestUri());
			fields.put("attributes", request.getAttributes());
			String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(objectMapper.writeValueAsBytes(fields));
			return payload + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(sign(payload));
		} catch (Exception e) { throw new IllegalStateException("Could not encode OAuth authorization request", e); }
	}

	private OAuth2AuthorizationRequest deserialize(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		try {
			String[] parts = value.split("\\.", -1);
			if (parts.length != 2 || !MessageDigest.isEqual(sign(parts[0]), Base64.getUrlDecoder().decode(parts[1]))) return null;
			Map<String, Object> fields = objectMapper.readValue(Base64.getUrlDecoder().decode(parts[0]),
					new com.fasterxml.jackson.core.type.TypeReference<>() {});
			OAuth2AuthorizationRequest.Builder builder = OAuth2AuthorizationRequest.authorizationCode()
					.authorizationUri((String) fields.get("authorizationUri"))
					.clientId((String) fields.get("clientId"))
					.redirectUri((String) fields.get("redirectUri"))
					.state((String) fields.get("state"));
			if (fields.get("authorizationRequestUri") instanceof String authRequestUri) {
				builder.authorizationRequestUri(authRequestUri);
			}
			if (fields.get("scopes") instanceof java.util.Collection<?> rawScopes) {
				java.util.Set<String> scopes = new java.util.LinkedHashSet<>();
				for (Object scope : rawScopes) {
					if (scope != null) {
						scopes.add(String.valueOf(scope));
					}
				}
				builder.scopes(scopes);
			}
			if (fields.get("additionalParameters") instanceof Map<?, ?> rawAdditional) {
				Map<String, Object> additional = new HashMap<>();
				rawAdditional.forEach((k, v) -> {
					if (k != null) {
						additional.put(String.valueOf(k), v);
					}
				});
				builder.additionalParameters(additional);
			}
			if (fields.get("attributes") instanceof Map<?, ?> rawAttrs) {
				builder.attributes(attrs -> rawAttrs.forEach((k, v) -> {
					if (k != null) {
						attrs.put(String.valueOf(k), v);
					}
				}));
			}
			return builder.build();
		} catch (Exception ignored) {
			return null;
		}
	}

	private byte[] sign(String payload) throws Exception {
		byte[] key;
		try { key = java.util.Base64.getDecoder().decode(jwtSecret); }
		catch (IllegalArgumentException e) { key = jwtSecret.getBytes(StandardCharsets.UTF_8); }
		Mac mac = Mac.getInstance("HmacSHA256");
		mac.init(new SecretKeySpec(key, "HmacSHA256"));
		return mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
	}
}
