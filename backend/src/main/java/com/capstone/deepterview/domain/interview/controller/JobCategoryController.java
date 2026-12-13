package com.capstone.deepterview.domain.interview.controller;

import com.capstone.deepterview.domain.interview.dto.response.JobCategoryResponse;
import com.capstone.deepterview.domain.interview.service.InterviewService;
import com.capstone.deepterview.global.common.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.context.request.WebRequest;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;

@Tag(name = "직무 카테고리 컨트롤러")
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/job-categories")
public class JobCategoryController {

	private final InterviewService interviewService;

	@GetMapping
	@Operation(
			summary = "직무 카테고리 조회 API",
			description = "직무 카테고리를 리스트 형태로 반환합니다. lang 파라미터로 번역 언어를 지정할 수 있습니다 (en, vi)."
	)
	public ResponseEntity<ApiResponse<List<JobCategoryResponse>>> getJobCategories(
			@RequestParam(required = false) String lang,
			WebRequest request) {
		String normalizedLang = (lang == null || lang.isBlank()) ? "ko" : lang.trim().toLowerCase(Locale.ROOT);
		List<JobCategoryResponse> categories = interviewService.getJobCategories(normalizedLang);
		String etag = computeWeakEtag(normalizedLang, categories);
		CacheControl cacheControl = CacheControl.maxAge(Duration.ofHours(1)).cachePrivate().mustRevalidate();

		if (request.checkNotModified(etag)) {
			return ResponseEntity.status(HttpStatus.NOT_MODIFIED)
					.cacheControl(cacheControl)
					.eTag(etag)
					.build();
		}

		return ResponseEntity.ok()
				.cacheControl(cacheControl)
				.eTag(etag)
				.body(ApiResponse.success(categories));
	}

	private static String computeWeakEtag(String normalizedLang, List<JobCategoryResponse> categories) {
		StringBuilder sb = new StringBuilder(2048);
		appendField(sb, normalizedLang);
		appendCategories(sb, categories);
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256")
					.digest(sb.toString().getBytes(StandardCharsets.UTF_8));
			return "W/\"" + HexFormat.of().formatHex(digest, 0, 16) + "\"";
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 algorithm unavailable", e);
		}
	}

	private static void appendCategories(StringBuilder sb, List<JobCategoryResponse> categories) {
		if (categories == null) {
			sb.append("null;");
			return;
		}
		sb.append('[').append(categories.size()).append(':');
		for (JobCategoryResponse category : categories) {
			appendField(sb, category.id() != null ? category.id().toString() : null);
			appendField(sb, category.name());
			appendField(sb, category.type() != null ? category.type().name() : null);
			appendField(sb, category.description());
			appendCategories(sb, category.children());
		}
		sb.append(']');
	}

	private static void appendField(StringBuilder sb, String value) {
		if (value == null) {
			sb.append("null;");
		} else {
			sb.append(value.length()).append(':').append(value).append(';');
		}
	}
}

