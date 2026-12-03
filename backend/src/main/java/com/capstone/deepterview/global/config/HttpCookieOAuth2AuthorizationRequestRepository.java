package com.capstone.deepterview.global.config;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.stereotype.Component;
import org.springframework.util.SerializationUtils;

import java.util.Base64;
import java.util.Optional;

@Component
public class HttpCookieOAuth2AuthorizationRequestRepository
		implements AuthorizationRequestRepository<OAuth2AuthorizationRequest> {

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
		return Base64.getUrlEncoder().encodeToString(
				SerializationUtils.serialize(request));
	}

	private OAuth2AuthorizationRequest deserialize(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		try {
			return (OAuth2AuthorizationRequest) SerializationUtils.deserialize(
					Base64.getUrlDecoder().decode(value));
		} catch (Exception ignored) {
			return null;
		}
	}
}
