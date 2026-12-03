package com.capstone.deepterview.domain.member.dto.request;

import jakarta.validation.constraints.NotBlank;

public record OAuth2ExchangeRequest(
		@NotBlank(message = "code는 필수입니다.")
		String code
) {
}
