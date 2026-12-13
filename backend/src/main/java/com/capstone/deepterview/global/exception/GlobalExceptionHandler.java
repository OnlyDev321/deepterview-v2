package com.capstone.deepterview.global.exception;

import com.capstone.deepterview.global.common.ApiResponse;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.stream.Collectors;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

	@ExceptionHandler(CustomException.class)
	public ResponseEntity<ApiResponse<Void>> handleCustomException(CustomException e) {
		ErrorCode errorCode = e.getErrorCode();
		return ResponseEntity
				.status(errorCode.getHttpStatus())
				.body(ApiResponse.failure(errorCode, e.getMessage()));
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<ApiResponse<Void>> handleMethodArgumentNotValidException(MethodArgumentNotValidException e) {
		String message = e.getBindingResult()
				.getFieldErrors()
				.stream()
				.map(this::formatFieldError)
				.collect(Collectors.joining(", "));

		return ResponseEntity
				.status(ErrorCode.VALIDATION_ERROR.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.VALIDATION_ERROR, message));
	}

	@ExceptionHandler(ConstraintViolationException.class)
	public ResponseEntity<ApiResponse<Void>> handleConstraintViolationException(ConstraintViolationException e) {
		return ResponseEntity
				.status(ErrorCode.VALIDATION_ERROR.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.VALIDATION_ERROR, e.getMessage()));
	}

	@ExceptionHandler(IllegalArgumentException.class)
	public ResponseEntity<ApiResponse<Void>> handleIllegalArgumentException(IllegalArgumentException e) {
		log.warn("Invalid argument: {}", e.getMessage());
		String message = (e.getMessage() == null || e.getMessage().isBlank())
				? "잘못된 요청 파라미터입니다."
				: e.getMessage();
		return ResponseEntity
				.status(ErrorCode.VALIDATION_ERROR.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.VALIDATION_ERROR, message));
	}

	@ExceptionHandler(EntityNotFoundException.class)
	public ResponseEntity<ApiResponse<Void>> handleEntityNotFoundException(EntityNotFoundException e) {
		log.warn("Entity not found: {}", e.getMessage());
		return ResponseEntity
				.status(ErrorCode.NOT_FOUND.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.NOT_FOUND, "요청한 리소스를 찾을 수 없습니다."));
	}

	@ExceptionHandler(DataIntegrityViolationException.class)
	public ResponseEntity<ApiResponse<Void>> handleDataIntegrityViolationException(DataIntegrityViolationException e) {
		log.warn("Data integrity violation: {}", e.getMessage());
		return ResponseEntity
				.status(ErrorCode.CONFLICT.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.CONFLICT, "이미 존재하는 데이터이거나 요청이 데이터 제약 조건에 위배됩니다."));
	}

	@ExceptionHandler(HttpMessageNotReadableException.class)
	public ResponseEntity<ApiResponse<Void>> handleHttpMessageNotReadableException(HttpMessageNotReadableException e) {
		log.warn("Unreadable HTTP message: {}", e.getMessage());
		return ResponseEntity
				.status(ErrorCode.VALIDATION_ERROR.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.VALIDATION_ERROR, "요청 본문을 읽을 수 없습니다. JSON 형식과 필드 타입을 확인해 주세요."));
	}

	@ExceptionHandler(MethodArgumentTypeMismatchException.class)
	public ResponseEntity<ApiResponse<Void>> handleMethodArgumentTypeMismatchException(MethodArgumentTypeMismatchException e) {
		log.warn("Method argument type mismatch: {}", e.getMessage());
		String name = e.getName();
		String message = (name == null || name.isBlank())
				? "요청 파라미터 형식이 올바르지 않습니다."
				: "요청 파라미터 '" + name + "'의 형식이 올바르지 않습니다.";
		return ResponseEntity
				.status(ErrorCode.VALIDATION_ERROR.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.VALIDATION_ERROR, message));
	}

	@ExceptionHandler(MissingServletRequestParameterException.class)
	public ResponseEntity<ApiResponse<Void>> handleMissingServletRequestParameterException(MissingServletRequestParameterException e) {
		log.warn("Missing servlet request parameter: {}", e.getMessage());
		String name = e.getParameterName();
		String message = (name == null || name.isBlank())
				? "필수 요청 파라미터가 누락되었습니다."
				: "필수 요청 파라미터 '" + name + "'이(가) 누락되었습니다.";
		return ResponseEntity
				.status(ErrorCode.VALIDATION_ERROR.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.VALIDATION_ERROR, message));
	}

	@ExceptionHandler(HttpRequestMethodNotSupportedException.class)
	public ResponseEntity<ApiResponse<Void>> handleHttpRequestMethodNotSupportedException(HttpRequestMethodNotSupportedException e) {
		log.warn("HTTP method not supported: {}", e.getMessage());
		String method = e.getMethod();
		String message = (method == null || method.isBlank())
				? "지원하지 않는 HTTP 메서드입니다."
				: "지원하지 않는 HTTP 메서드입니다: " + method;
		return ResponseEntity
				.status(ErrorCode.METHOD_NOT_ALLOWED.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.METHOD_NOT_ALLOWED, message));
	}

	@ExceptionHandler(MaxUploadSizeExceededException.class)
	public ResponseEntity<ApiResponse<Void>> handleMaxUploadSizeExceededException(MaxUploadSizeExceededException e) {
		log.warn("Max upload size exceeded: {}", e.getMessage());
		return ResponseEntity
				.status(ErrorCode.PAYLOAD_TOO_LARGE.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.PAYLOAD_TOO_LARGE, "업로드 파일 크기가 허용 한도를 초과했습니다."));
	}

	@ExceptionHandler(Exception.class)
	public ResponseEntity<ApiResponse<Void>> handleException(Exception e) {
		log.error("Unhandled server error", e);
		return ResponseEntity
				.status(ErrorCode.INTERNAL_SERVER_ERROR.getHttpStatus())
				.body(ApiResponse.failure(ErrorCode.INTERNAL_SERVER_ERROR, "서버 내부 오류가 발생했습니다."));
	}

	private String formatFieldError(FieldError fieldError) {
		String field = fieldError.getField();
		String defaultMessage = fieldError.getDefaultMessage();
		return field + ": " + (defaultMessage == null ? "유효하지 않은 값입니다." : defaultMessage);
	}
}
