package com.capstone.deepterview.domain.member.service;

import com.capstone.deepterview.domain.member.domain.OAuthProvider;
import com.capstone.deepterview.domain.member.domain.User;
import com.capstone.deepterview.domain.member.domain.UserOauth;
import com.capstone.deepterview.domain.member.dto.response.TokenResponse;
import com.capstone.deepterview.domain.member.dto.request.RegisterRequest;
import com.capstone.deepterview.domain.member.dto.request.LoginRequest;
import com.capstone.deepterview.domain.member.repository.UserOauthRepository;
import com.capstone.deepterview.domain.member.repository.UserRepository;
import com.capstone.deepterview.global.config.JwtTokenProvider;
import com.capstone.deepterview.global.exception.CustomException;
import com.capstone.deepterview.global.exception.ErrorCode;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.Duration;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

	private final JwtTokenProvider jwtTokenProvider;
	private final UserRepository userRepository;
	private final UserOauthRepository userOauthRepository;
	private final PasswordEncoder passwordEncoder;
	private final OAuth2CodeStore oAuth2CodeStore;

	@Transactional
	public void register(RegisterRequest request) {
		String resolvedEmail = request.id().contains("@") ? request.id() : request.id() + "@local.deepterview.org";
		if (userRepository.existsByEmail(resolvedEmail)) throw new CustomException(ErrorCode.CONFLICT, "이미 등록된 이메일입니다.");
		if (userRepository.existsByLoginId(request.id())) {
			throw new CustomException(ErrorCode.CONFLICT, "이미 존재하는 아이디입니다.");
		}

		String encodedPassword = passwordEncoder.encode(request.password());
		User user = User.ofLocal(request.id(), encodedPassword, "사용자_" + request.id());
		userRepository.save(user);
	}

	@Transactional
	public TokenResponse login(LoginRequest request) {
		User user = userRepository.findByLoginId(request.id())
				.filter(u -> u.getDeletedAt() == null)
				.orElseThrow(() -> new CustomException(ErrorCode.UNAUTHORIZED, "아이디 또는 비밀번호가 일치하지 않습니다."));

		if (user.getPassword() == null || !passwordEncoder.matches(request.password(), user.getPassword())) {
			throw new CustomException(ErrorCode.UNAUTHORIZED, "아이디 또는 비밀번호가 일치하지 않습니다.");
		}

		return issueTokensAndSaveRefresh(user.getId(), OAuthProvider.LOCAL, "local-" + user.getId());
	}

	@Transactional
	public TokenResponse exchangeOAuth2Code(String code) {
		OAuth2CodeStore.PendingOAuth2Login pending = oAuth2CodeStore.consume(code)
				.orElseThrow(() -> new CustomException(ErrorCode.UNAUTHORIZED, "유효하지 않거나 만료된 OAuth2 인증 코드입니다."));
		return issueTokensAndSaveRefresh(pending.userId(), pending.provider(), pending.providerId());
	}

	@Transactional
	public TokenResponse issueTokensAndSaveRefresh(Long userId, OAuthProvider provider, String providerId) {
		log.debug("issueTokensAndSaveRefresh 진입 - userId: {}, provider: {}", userId, provider);

		User user = userRepository.findById(userId)
				.filter(u -> u.getDeletedAt() == null)
				.orElseThrow(() -> new CustomException(ErrorCode.UNAUTHORIZED, "유효하지 않은 사용자입니다."));

		UserOauth userOauth = userOauthRepository.findByProviderAndProviderId(provider, providerId)
				.orElseGet(() -> userOauthRepository.save(
						UserOauth.of(user, provider, providerId, null, null, null)
				));

		String accessToken = jwtTokenProvider.createAccessToken(user.getId(), user.getEmail());
		String refreshToken = jwtTokenProvider.createRefreshToken(user.getId());
		LocalDateTime expiresAt = LocalDateTime.now().plus(Duration.ofMillis(jwtTokenProvider.getRefreshTokenExpirationMs()));

		userOauth.updateTokens(null, hash(refreshToken), expiresAt);
		log.debug("issueTokensAndSaveRefresh - 토큰 저장 완료 - userId: {}", userId);

		return new TokenResponse(accessToken, refreshToken);
	}

	@Transactional
	public TokenResponse reissue(String refreshToken) {
		if (!jwtTokenProvider.validateToken(refreshToken)) {
			throw new CustomException(ErrorCode.UNAUTHORIZED, "유효하지 않은 refreshToken 입니다.");
		}

		Claims claims = jwtTokenProvider.parseClaims(refreshToken);
		String type = (String) claims.get("type");
		if (!"REFRESH".equals(type)) {
			throw new CustomException(ErrorCode.UNAUTHORIZED, "refreshToken이 아닙니다.");
		}

		UserOauth userOauth = userOauthRepository.findByRefreshTokenAndTokenExpiresAtAfter(hash(refreshToken), LocalDateTime.now())
				.orElseThrow(() -> new CustomException(ErrorCode.UNAUTHORIZED, "만료되었거나 로그아웃된 refreshToken 입니다."));

		User user = userOauth.getUser();
		if (user.getDeletedAt() != null) {
			throw new CustomException(ErrorCode.UNAUTHORIZED, "탈퇴한 사용자입니다.");
		}
		String newAccessToken = jwtTokenProvider.createAccessToken(user.getId(), user.getEmail());
		String newRefreshToken = jwtTokenProvider.createRefreshToken(user.getId());
		LocalDateTime expiresAt = LocalDateTime.now().plus(Duration.ofMillis(jwtTokenProvider.getRefreshTokenExpirationMs()));
		userOauth.updateTokens(null, hash(newRefreshToken), expiresAt);

		return new TokenResponse(newAccessToken, newRefreshToken);
	}

	@Transactional
	public void logout(String refreshToken) {
		UserOauth userOauth = userOauthRepository.findByRefreshToken(hash(refreshToken))
				.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "존재하지 않는 refreshToken 입니다."));
		userOauth.clearTokens();
	}

	@Transactional
	public TokenResponse testLogin(String email) {
		User user = userRepository.findByEmail(email)
				.orElseGet(() -> userRepository.save(
						User.of(email, "테스트 유저", null)
				));

		UserOauth userOauth = userOauthRepository.findFirstByUser_Id(user.getId())
				.orElseGet(() -> userOauthRepository.save(
						UserOauth.of(user, OAuthProvider.KAKAO, "local-" + user.getId(), null, null, null)
				));

		String accessToken = jwtTokenProvider.createAccessToken(user.getId(), user.getEmail());
		String refreshToken = jwtTokenProvider.createRefreshToken(user.getId());
		LocalDateTime expiresAt = LocalDateTime.now().plus(Duration.ofMillis(jwtTokenProvider.getRefreshTokenExpirationMs()));
		userOauth.updateTokens(null, hash(refreshToken), expiresAt);

		return new TokenResponse(accessToken, refreshToken);
	}

	private String hash(String token) {
		try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))); }
		catch (Exception e) { throw new IllegalStateException(e); }
	}
}

