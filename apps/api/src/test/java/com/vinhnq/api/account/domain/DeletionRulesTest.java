package com.vinhnq.api.account.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class DeletionRulesTest {

	@Test
	void givenTypedConfirmation_whenXoaOrDeleteInAnyCaseOrAccent_thenConfirmed_otherwiseNot() {
		assertThat(DeletionRules.confirmed("XOA")).isTrue();
		assertThat(DeletionRules.confirmed(" xoá ")).isTrue();
		assertThat(DeletionRules.confirmed("XÓA")).isTrue();
		assertThat(DeletionRules.confirmed("delete")).isTrue();
		assertThat(DeletionRules.confirmed("XOA TAI KHOAN")).isFalse();
		assertThat(DeletionRules.confirmed("")).isFalse();
		assertThat(DeletionRules.confirmed(null)).isFalse();
	}

	@Test
	void givenRole_thenOnlyOwnerAndAdminAreStaff() {
		assertThat(DeletionRules.isStaff("OWNER")).isTrue();
		assertThat(DeletionRules.isStaff("ADMIN")).isTrue();
		assertThat(DeletionRules.isStaff("EDITOR")).isFalse();
		assertThat(DeletionRules.isStaff("MEMBER")).isFalse();
	}

}
