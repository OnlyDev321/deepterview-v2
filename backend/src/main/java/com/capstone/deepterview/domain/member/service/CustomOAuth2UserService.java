package com.capstone.deepterview.domain.member.service;

import com.capstone.deepterview.domain.member.domain.OAuthProvider;
import com.capstone.deepterview.domain.member.domain.User;
import com.capstone.deepterview.domain.member.domain.UserOauth;
import com.capstone.deepterview.domain.member.repository.UserOauthRepository;
import com.capstone.deepterview.domain.member.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class CustomOAuth2UserService extends DefaultOAuth2UserService {

	private final UserRepository userRepository;
	private final UserOauthRepository userOauthRepository;
	private final TransactionTemplate transactionTemplate;

	@Override
	public OAuth2User loadUser(OAuth2UserRequest userRequest) throws OAuth2AuthenticationException {
		try {
			String registrationId = userRequest.getClientRegistration().getRegistrationId();
			log.debug("OAuth2 loadUser 진입 - provider: {}", registrationId);

			OAuth2User oAuth2User = super.loadUser(userRequest);
			Map<String, Object> attributes = upsertOAuthUser(registrationId, oAuth2User.getAttributes());

			return new DefaultOAuth2User(
					Set.of(() -> "ROLE_USER"),
					attributes,
					"email"
			);
		} catch (Exception e) {
			log.error("OAuth2 loadUser 중 에러 발생", e);
			throw e;
		}
	}

	public Map<String, Object> upsertOAuthUser(String registrationId, Map<String, Object> rawAttributes) {
		OAuthUserInfo userInfo = extractUserInfo(registrationId, rawAttributes);
		if (userInfo.email() == null || userInfo.email().isBlank()
				|| userInfo.providerId() == null || userInfo.providerId().isBlank()) {
			throw new OAuth2AuthenticationException(
					new OAuth2Error("invalid_user_info", "OAuth2 필수 사용자 정보(email/id)가 누락되었습니다.", null)
			);
		}

		OAuthProvider provider;
		try {
			provider = OAuthProvider.valueOf(registrationId.toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException e) {
			throw new OAuth2AuthenticationException(
					new OAuth2Error("unsupported_provider", "지원하지 않는 OAuth provider 입니다.", null)
			);
		}

		String fallbackDisplayName = (userInfo.name() == null || userInfo.name().isBlank())
				? userInfo.email().split("@")[0]
				: userInfo.name();

		return transactionTemplate.execute(status -> {
			User user = userOauthRepository.findByProviderAndProviderId(provider, userInfo.providerId())
					.map(existingOauth -> {
						User linkedUser = existingOauth.getUser();
						preserveExistingProfile(linkedUser, fallbackDisplayName, userInfo.profileImageUrl());
						return linkedUser;
					})
					.orElseGet(() -> createOrRejectUnlinkedUser(provider, userInfo, fallbackDisplayName));

			log.debug("OAuth2 user 저장 완료 - userId: {}", user.getId());

			Map<String, Object> attributes = new HashMap<>();
			attributes.put("userId", user.getId());
			attributes.put("email", user.getEmail());
			attributes.put("name", user.getName());
			attributes.put("profileImageUrl", user.getProfileImageUrl());
			attributes.put("provider", provider.name());
			attributes.put("providerId", userInfo.providerId());
			return attributes;
		});
	}

	private User createOrRejectUnlinkedUser(OAuthProvider provider, OAuthUserInfo userInfo, String fallbackDisplayName) {
		Optional<User> existingByEmail = userRepository.findByEmail(userInfo.email());
		User user;
		if (existingByEmail.isPresent()) {
			User existingUser = existingByEmail.get();
			if (isLocalAccount(existingUser)) {
				throw new OAuth2AuthenticationException(
						new OAuth2Error("account_conflict", "이미 일반 계정으로 가입된 이메일입니다. 기존 계정으로 로그인해 주세요.", null)
				);
			}
			preserveExistingProfile(existingUser, fallbackDisplayName, userInfo.profileImageUrl());
			user = existingUser;
		} else {
			user = userRepository.save(User.of(userInfo.email(), fallbackDisplayName, userInfo.profileImageUrl()));
		}

		userOauthRepository.save(UserOauth.of(user, provider, userInfo.providerId(), null, null, null));
		return user;
	}

	private boolean isLocalAccount(User user) {
		if (user.getPassword() != null || (user.getLoginId() != null && !user.getLoginId().isBlank())) {
			return true;
		}
		return userOauthRepository.findFirstByUser_Id(user.getId())
				.map(oauth -> oauth.getProvider() == OAuthProvider.LOCAL)
				.orElse(false);
	}

	private void preserveExistingProfile(User user, String fallbackDisplayName, String fallbackImageUrl) {
		String nextName = (user.getName() == null || user.getName().isBlank())
				? fallbackDisplayName
				: user.getName();
		String nextImage = (user.getProfileImageUrl() == null || user.getProfileImageUrl().isBlank())
				? fallbackImageUrl
				: user.getProfileImageUrl();
		if (!Objects.equals(user.getName(), nextName) || !Objects.equals(user.getProfileImageUrl(), nextImage)) {
			user.updateProfile(nextName, nextImage);
		}
	}

	@SuppressWarnings("unchecked")
	private OAuthUserInfo extractUserInfo(String registrationId, Map<String, Object> attributes) {
		if ("google".equals(registrationId)) {
			String email = (String) attributes.get("email");
			String name = (String) attributes.get("name");
			String picture = (String) attributes.get("picture");
			Object sub = attributes.get("sub");
			return new OAuthUserInfo(email, name, picture, sub == null ? null : String.valueOf(sub));
		}

		if ("kakao".equals(registrationId)) {
			Map<String, Object> kakaoAccount = (Map<String, Object>) attributes.get("kakao_account");
			Map<String, Object> profile = kakaoAccount == null ? null : (Map<String, Object>) kakaoAccount.get("profile");
			String email = kakaoAccount == null ? null : (String) kakaoAccount.get("email");
			String name = profile == null ? "kakao-user" : (String) profile.get("nickname");
			String image = profile == null ? null : (String) profile.get("profile_image_url");
			Object id = attributes.get("id");
			return new OAuthUserInfo(email, name, image, id == null ? null : String.valueOf(id));
		}

		throw new OAuth2AuthenticationException("지원하지 않는 OAuth provider 입니다.");
	}

	private record OAuthUserInfo(
			String email,
			String name,
			String profileImageUrl,
			String providerId
	) {
	}
}
