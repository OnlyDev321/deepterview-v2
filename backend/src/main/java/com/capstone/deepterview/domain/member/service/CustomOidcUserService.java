package com.capstone.deepterview.domain.member.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.OidcUserInfo;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class CustomOidcUserService extends OidcUserService {

	private final CustomOAuth2UserService customOAuth2UserService;

	@Override
	public OidcUser loadUser(OidcUserRequest userRequest) throws OAuth2AuthenticationException {
		OidcUser oidcUser = super.loadUser(userRequest);
		String registrationId = userRequest.getClientRegistration().getRegistrationId();
		log.debug("OIDC loadUser 진입 - provider: {}", registrationId);

		Map<String, Object> mergedRawAttributes = new HashMap<>(oidcUser.getClaims());
		if (oidcUser.getUserInfo() != null) {
			mergedRawAttributes.putAll(oidcUser.getUserInfo().getClaims());
		}

		Map<String, Object> enrichedAttributes = customOAuth2UserService.upsertOAuthUser(
				registrationId,
				mergedRawAttributes
		);

		Map<String, Object> userInfoClaims = new HashMap<>(mergedRawAttributes);
		userInfoClaims.putAll(enrichedAttributes);

		return new DefaultOidcUser(
				Set.of(() -> "ROLE_USER"),
				oidcUser.getIdToken(),
				new OidcUserInfo(userInfoClaims),
				"email"
		);
	}
}
