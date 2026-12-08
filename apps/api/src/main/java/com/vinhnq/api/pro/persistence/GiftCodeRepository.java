package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.AdminGiftCode;
import com.vinhnq.api.pro.domain.GiftCode;
import com.vinhnq.api.pro.domain.GiftRedemption;
import com.vinhnq.api.pro.domain.GiftStats;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Gift codes and their redemptions. Slots are taken with one conditional update ({@link #takeSlot}), so concurrent
 * redemptions of the last slot cannot both win.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class GiftCodeRepository {

	private static final String CODE_SELECT = """
			select g.id, g.code, g.days, g.max_redemptions, g.valid_from, g.valid_until, g.unlock_after_cards,
			       g.new_members_only, g.campaign, g.note, g.active, g.slots_taken, g.created_at,
			       u.id as u_id, u.email as u_email, u.name as u_name, u.avatar_url as u_avatar, ur.rank as u_rank
			from pro_gift_code g
			left join app_user u on u.id = g.created_by
			left join role ur on ur.id = u.role_id
			""";

	private static final String REDEMPTION_SELECT = """
			select r.id, r.code_id, g.code, g.campaign, g.days, g.unlock_after_cards, r.user_id, r.status,
			       r.redeemed_at, r.hold_until, r.baseline_cards, r.unlocked_at, r.pro_until, r.expired_at
			from pro_gift_redemption r join pro_gift_code g on g.id = r.code_id
			""";

	private final JdbcClient jdbc;

	private final JsonMapper json;

	// --- codes ------------------------------------------------------------------------------------------------

	public Optional<GiftCode> findByCode(String code) {
		return jdbc.sql(CODE_SELECT + " where g.code = :code").param("code", code).query(GiftCodeRepository::code)
			.optional();
	}

	/** @return the new id, or empty when the code exists */
	public Optional<Long> insert(String code, int days, int maxRedemptions, Instant validFrom, Instant validUntil,
			int unlockAfterCards, boolean newMembersOnly, String campaign, String note, long createdBy) {
		return jdbc.sql("""
				insert into pro_gift_code (code, days, max_redemptions, valid_from, valid_until, unlock_after_cards,
				                           new_members_only, campaign, note, created_by)
				values (:code, :days, :max, :from, :until, :cards, :newOnly, :campaign, :note, :by)
				on conflict (code) do nothing returning id
				""")
			.param("code", code)
			.param("days", days)
			.param("max", maxRedemptions)
			.param("from", Rows.ts(validFrom))
			.param("until", Rows.ts(validUntil))
			.param("cards", unlockAfterCards)
			.param("newOnly", newMembersOnly)
			.param("campaign", campaign)
			.param("note", note)
			.param("by", createdBy)
			.query(Long.class)
			.optional();
	}

	public boolean deactivate(long id) {
		return jdbc.sql("update pro_gift_code set active = false where id = :id").param("id", id).update() == 1;
	}

	/** Takes one slot if one is left. The row lock makes a concurrent taker re-check after this commits. */
	public boolean takeSlot(long codeId) {
		return jdbc.sql("""
				update pro_gift_code set slots_taken = slots_taken + 1
				where id = :id and slots_taken < max_redemptions
				""").param("id", codeId).update() == 1;
	}

	public void releaseSlot(long codeId) {
		jdbc.sql("update pro_gift_code set slots_taken = slots_taken - 1 where id = :id and slots_taken > 0")
			.param("id", codeId)
			.update();
	}

	/** Newest first, with each code's counts. */
	public List<AdminGiftCode> page(long offset, int limit) {
		return jdbc.sql(adminSql(" order by g.id desc offset :offset limit :limit"))
			.param("offset", offset)
			.param("limit", limit)
			.query(GiftCodeRepository::admin)
			.list();
	}

	public Optional<AdminGiftCode> findAdmin(long id) {
		return jdbc.sql(adminSql(" where g.id = :id")).param("id", id).query(GiftCodeRepository::admin).optional();
	}

	private static AdminGiftCode admin(ResultSet rs, int n) throws SQLException {
		return new AdminGiftCode(code(rs, n), new GiftStats(rs.getInt("reserved"), rs.getInt("unlocked"),
				rs.getInt("expired"), rs.getInt("paid_after")));
	}

	/** Codes picked by {@code tail} (where / order / offset), each with its counts. */
	private static String adminSql(String tail) {
		return """
				select c.*, s.reserved, s.unlocked, s.expired, s.paid_after
				from (%s %s) c
				left join lateral (
				  select count(*) filter (where r.status = 'RESERVED') as reserved,
				         count(*) filter (where r.status = 'UNLOCKED') as unlocked,
				         count(*) filter (where r.status = 'EXPIRED') as expired,
				         count(*) filter (where r.status = 'UNLOCKED' and exists (
				           select 1 from entitlement e
				           where e.user_id = r.user_id and e.source = 'PAYMENT' and e.order_id is not null
				             and e.created_at > r.unlocked_at)) as paid_after
				  from pro_gift_redemption r where r.code_id = c.id
				) s on true
				order by c.id desc
				""".formatted(CODE_SELECT, tail);
	}

	public long count() {
		return jdbc.sql("select count(*) from pro_gift_code").query(Long.class).single();
	}

	// --- redemptions ------------------------------------------------------------------------------------------

	/** @return the new redemption's id, or empty when the member already has one for this code */
	public Optional<Long> insertRedemption(long codeId, long userId, Instant redeemedAt, Instant holdUntil,
			Set<String> baseline) {
		return jdbc.sql("""
				insert into pro_gift_redemption (code_id, user_id, status, redeemed_at, hold_until, baseline_cards)
				values (:code, :user, 'RESERVED', :at, :hold, :baseline)
				on conflict (code_id, user_id) do nothing returning id
				""")
			.param("code", codeId)
			.param("user", userId)
			.param("at", Rows.ts(redeemedAt))
			.param("hold", Rows.ts(holdUntil))
			.param("baseline", json.writeValueAsString(baseline))
			.query(Long.class)
			.optional();
	}

	public Optional<GiftRedemption> findRedemption(long codeId, long userId) {
		return jdbc.sql(REDEMPTION_SELECT + " where r.code_id = :code and r.user_id = :user")
			.param("code", codeId)
			.param("user", userId)
			.query(this::redemption)
			.optional();
	}

	/** The member's newest redemption (any code), if any. */
	public Optional<GiftRedemption> latestFor(long userId) {
		return jdbc.sql(REDEMPTION_SELECT + " where r.user_id = :user order by r.id desc limit 1")
			.param("user", userId)
			.query(this::redemption)
			.optional();
	}

	/** The redemption, row-locked until commit (one settle at a time). */
	public Optional<GiftRedemption> lockRedemption(long id) {
		return jdbc.sql(REDEMPTION_SELECT + " where r.id = :id for update of r")
			.param("id", id)
			.query(this::redemption)
			.optional();
	}

	/** Ids of reserved redemptions after {@code afterId}, oldest first (keyset). */
	public List<Long> reservedAfter(long afterId, int limit) {
		return jdbc.sql("select id from pro_gift_redemption where status = 'RESERVED' and id > :after order by id limit :limit")
			.param("after", afterId)
			.param("limit", limit)
			.query(Long.class)
			.list();
	}

	public void markUnlocked(long id, Instant at, Instant proUntil) {
		jdbc.sql("update pro_gift_redemption set status = 'UNLOCKED', unlocked_at = :at, pro_until = :until where id = :id")
			.param("id", id)
			.param("at", Rows.ts(at))
			.param("until", Rows.ts(proUntil))
			.update();
	}

	public void markExpired(long id, Instant at) {
		jdbc.sql("update pro_gift_redemption set status = 'EXPIRED', expired_at = :at where id = :id")
			.param("id", id)
			.param("at", Rows.ts(at))
			.update();
	}

	/** The member ever had a Pro entitlement (live, expired or revoked). */
	public boolean everHadPro(long userId) {
		return jdbc.sql("select exists (select 1 from entitlement where user_id = :u)")
			.param("u", userId)
			.query(Boolean.class)
			.single();
	}

	private static GiftCode code(ResultSet rs, int n) throws SQLException {
		return new GiftCode(rs.getLong("id"), rs.getString("code"), rs.getInt("days"), rs.getInt("max_redemptions"),
				Rows.instant(rs, "valid_from"), Rows.instant(rs, "valid_until"), rs.getInt("unlock_after_cards"),
				rs.getBoolean("new_members_only"), rs.getString("campaign"), rs.getString("note"),
				rs.getBoolean("active"), rs.getInt("slots_taken"), Rows.instant(rs, "created_at"),
				rs.getObject("u_id") == null ? null : Rows.user(rs));
	}

	private GiftRedemption redemption(ResultSet rs, int n) throws SQLException {
		return new GiftRedemption(rs.getLong("id"), rs.getLong("code_id"), rs.getString("code"),
				rs.getString("campaign"), rs.getInt("days"), rs.getInt("unlock_after_cards"), rs.getLong("user_id"),
				GiftRedemption.Status.valueOf(rs.getString("status")), Rows.instant(rs, "redeemed_at"),
				Rows.instant(rs, "hold_until"), keys(rs.getString("baseline_cards")), Rows.instant(rs, "unlocked_at"),
				Rows.instant(rs, "pro_until"), Rows.instant(rs, "expired_at"));
	}

	private Set<String> keys(String array) {
		Set<String> keys = new LinkedHashSet<>();
		try {
			for (JsonNode key : json.readTree(array)) {
				keys.add(key.asString());
			}
		}
		catch (JacksonException ex) {
			// A malformed snapshot counts as empty: the member is never blocked by our bug.
		}
		return keys;
	}

}
