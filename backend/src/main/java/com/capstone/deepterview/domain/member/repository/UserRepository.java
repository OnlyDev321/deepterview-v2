package com.capstone.deepterview.domain.member.repository;

import com.capstone.deepterview.domain.member.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
	Optional<User> findByEmail(String email);
	boolean existsByEmail(String email);
	Optional<User> findByLoginId(String loginId);
	boolean existsByLoginId(String loginId);
}


