package com.capstone.deepterview.domain.member.dto.request;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

@Schema(description = "프로필 업데이트 요청 DTO")
public record UpdateProfileRequest(
		@Schema(description = "이름")
		@Size(max = 100) String name,

		@Schema(description = "소개글")
		@Size(max = 255) String bio,

		@Schema(description = "프로필 이미지 URL")
		@Size(max = 500) String profileImageUrl
) {
}
