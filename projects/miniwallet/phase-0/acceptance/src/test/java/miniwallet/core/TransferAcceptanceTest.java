package miniwallet.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import miniwallet.core.fee.Tier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Labs: exception-trong-java, ke-thua-dong-goi-va-da-hinh. */
class TransferAcceptanceTest {

	private TransferService wallet;

	@BeforeEach
	void setUp() {
		wallet = new TransferService();
		wallet.open("A", Tier.VIP, Money.vnd(1_000));
		wallet.open("B", Tier.VIP, Money.vnd(0));
	}

	@Test
	void transferMovesMoneyAndWritesTwoLedgerLines() {
		long id = wallet.transfer("A", "B", Money.vnd(300));
		assertThat(id).isPositive();
		assertThat(wallet.balance("A")).isEqualTo(Money.vnd(700));
		assertThat(wallet.balance("B")).isEqualTo(Money.vnd(300));
		assertThat(wallet.account("A").entries()).containsExactly(new LedgerEntry(id, "A", Money.vnd(-300)));
		assertThat(wallet.account("B").entries()).containsExactly(new LedgerEntry(id, "B", Money.vnd(300)));
	}

	@Test
	void insufficientFundsCarriesBalanceAndNeededAndChangesNothing() {
		assertThatThrownBy(() -> wallet.transfer("A", "B", Money.vnd(5_000)))
			.isInstanceOfSatisfying(InsufficientFundsException.class, e -> {
				assertThat(e.balance()).isEqualTo(Money.vnd(1_000));
				assertThat(e.needed()).isEqualTo(Money.vnd(5_000));
			})
			.isInstanceOf(WalletException.class);
		assertUnchanged();
	}

	@Test
	void sameAccountIsRejected() {
		assertThatThrownBy(() -> wallet.transfer("A", "A", Money.vnd(100))).isInstanceOf(SameAccountException.class);
		assertUnchanged();
	}

	@Test
	void nonPositiveAmountIsRejected() {
		assertThatThrownBy(() -> wallet.transfer("A", "B", Money.vnd(-1))).isInstanceOf(InvalidAmountException.class);
		assertThatThrownBy(() -> wallet.transfer("A", "B", Money.vnd(0))).isInstanceOf(InvalidAmountException.class);
		assertUnchanged();
	}

	@Test
	void unknownAccountIsRejected() {
		assertThatThrownBy(() -> wallet.transfer("A", "X", Money.vnd(100))).isInstanceOf(AccountNotFoundException.class);
		assertUnchanged();
	}

	@Test
	void ledgerCannotBeChangedFromOutside() {
		wallet.transfer("A", "B", Money.vnd(300));
		Account a = wallet.account("A");
		assertThatThrownBy(() -> a.entries().add(new LedgerEntry(99, "A", Money.vnd(1_000_000)))).isInstanceOf(UnsupportedOperationException.class);
		assertThat(a.ledgerBalance()).isEqualTo(a.balance());
	}

	@Test
	void feeDependsOnTierAndGoesToTheFeeAccount() {
		wallet.open("S", Tier.STANDARD, Money.vnd(1_000_000));
		wallet.open("P", Tier.PREMIUM, Money.vnd(1_000_000));
		wallet.open("V", Tier.VIP, Money.vnd(1_000_000));
		for (String sender : new String[] { "S", "P", "V" }) {
			wallet.transfer(sender, "B", Money.vnd(200_000));
		}
		assertThat(wallet.balance("S")).isEqualTo(Money.vnd(798_900));
		assertThat(wallet.balance("P")).isEqualTo(Money.vnd(799_000));
		assertThat(wallet.balance("V")).isEqualTo(Money.vnd(800_000));
		assertThat(wallet.balance(TransferService.FEE_ACCOUNT)).isEqualTo(Money.vnd(2_100));
		assertThat(wallet.balance("B")).isEqualTo(Money.vnd(600_000));
	}

	@Test
	void enoughForTheAmountButNotTheFeeIsRejected() {
		wallet.open("S", Tier.STANDARD, Money.vnd(200_000));
		assertThatThrownBy(() -> wallet.transfer("S", "B", Money.vnd(200_000)))
			.isInstanceOfSatisfying(InsufficientFundsException.class, e -> assertThat(e.needed()).isEqualTo(Money.vnd(201_100)));
		assertThat(wallet.balance("S")).isEqualTo(Money.vnd(200_000));
	}

	@Test
	void tierPoliciesComputeTheExpectedFee() {
		assertThat(Tier.STANDARD.policy().feeFor(Money.vnd(200_000))).isEqualTo(Money.vnd(1_100));
		assertThat(Tier.PREMIUM.policy().feeFor(Money.vnd(200_000))).isEqualTo(Money.vnd(1_000));
		assertThat(Tier.PREMIUM.policy().feeFor(Money.vnd("333"))).isEqualTo(Money.vnd("1.67"));
		assertThat(Tier.VIP.policy().feeFor(Money.vnd(200_000))).isEqualTo(Money.vnd(0));
	}

	private void assertUnchanged() {
		assertThat(wallet.balance("A")).isEqualTo(Money.vnd(1_000));
		assertThat(wallet.balance("B")).isEqualTo(Money.vnd(0));
		assertThat(wallet.account("A").entries()).isEmpty();
		assertThat(wallet.account("B").entries()).isEmpty();
	}
}
