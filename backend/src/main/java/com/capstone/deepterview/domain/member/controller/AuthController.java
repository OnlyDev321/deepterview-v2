package com.capstone.deepterview.domain.member.controller;

import com.capstone.deepterview.domain.member.dto.request.LoginRequest;
import com.capstone.deepterview.domain.member.dto.request.LogoutRequest;
import com.capstone.deepterview.domain.member.dto.request.OAuth2ExchangeRequest;
import com.capstone.deepterview.domain.member.dto.request.RegisterRequest;
import com.capstone.deepterview.domain.member.dto.request.TokenReissueRequest;
import com.capstone.deepterview.domain.member.dto.response.TokenResponse;
import com.capstone.deepterview.domain.member.service.AuthService;
import com.capstone.deepterview.global.common.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "인증 컨트롤러")
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/auth")
public class AuthController {

	private final AuthService authService;

	@PostMapping("/register")
	@Operation(
			summary = "회원가입 API",
			description = "아이디와 비밀번호로 새로운 계정을 등록합니다."
	)
	public ApiResponse<Void> register(@Valid @RequestBody RegisterRequest request) {
		authService.register(request);
		return ApiResponse.successMessage("회원가입이 완료되었습니다.");
	}

	@PostMapping("/login")
	@Operation(
			summary = "로그인 API",
			description = "아이디와 비밀번호로 로그인하여 JWT 토큰을 발급받습니다."
	)
	public ResponseEntity<ApiResponse<TokenResponse>> login(@Valid @RequestBody LoginRequest request) {
		return noStoreOk(authService.login(request));
	}

	@PostMapping("/oauth2/exchange")
	@Operation(
			summary = "OAuth2 일회용 코드 교환 API",
			description = "OAuth2 로그인 리다이렉트 시 발급된 단기 일회용 코드를 JWT 토큰으로 교환합니다."
	)
	public ResponseEntity<ApiResponse<TokenResponse>> exchangeOAuth2Code(
			@Valid @RequestBody OAuth2ExchangeRequest request
	) {
		return noStoreOk(authService.exchangeOAuth2Code(request.code()));
	}

	@PostMapping("/reissue")
	@Operation(
			summary = "토큰 재발급 API",
			description = "리프레쉬 토큰으로 액세스 토큰을 재발급합니다."
	)
	public ResponseEntity<ApiResponse<TokenResponse>> reissue(@Valid @RequestBody TokenReissueRequest request) {
		return noStoreOk(authService.reissue(request.refreshToken()));
	}

	@PostMapping("/logout")
	@Operation(
			summary = "로그아웃 API",
			description = "리프레쉬 토큰을 삭제합니다."
	)
	public ApiResponse<Void> logout(@Valid @RequestBody LogoutRequest request) {
		authService.logout(request.refreshToken());
		return ApiResponse.successMessage("로그아웃 되었습니다.");
	}

	private ResponseEntity<ApiResponse<TokenResponse>> noStoreOk(TokenResponse tokens) {
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.header(HttpHeaders.PRAGMA, "no-cache")
				.body(ApiResponse.success(tokens));
	}
}
