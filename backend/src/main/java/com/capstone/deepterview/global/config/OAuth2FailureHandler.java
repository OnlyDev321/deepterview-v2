package com.capstone.deepterview.global.config;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationFailureHandler;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;

@Slf4j
@Component
@RequiredArgsConstructor
public class OAuth2FailureHandler extends SimpleUrlAuthenticationFailureHandler {

	private final HttpCookieOAuth2AuthorizationRequestRepository authorizationRequestRepository;

	@Value("${app.oauth2.redirect-success-url:http://localhost:5173/oauth2/success}")
	private String redirectSuccessUrl;

	@Override
	public void onAuthenticationFailure(
			HttpServletRequest request,
			HttpServletResponse response,
			AuthenticationException exception
	) throws IOException, ServletException {
		log.warn("OAuth2 authentication failed: {}", exception.getMessage());
		authorizationRequestRepository.removeAuthorizationRequest(request, response);

		String targetUrl = UriComponentsBuilder.fromUriString(redirectSuccessUrl)
				.queryParam("error", "oauth2_failed")
				.build()
				.toUriString();

		response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
		response.setHeader(HttpHeaders.PRAGMA, "no-cache");
		getRedirectStrategy().sendRedirect(request, response, targetUrl);
	}
}
