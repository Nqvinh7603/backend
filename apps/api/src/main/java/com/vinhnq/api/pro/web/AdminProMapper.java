package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.domain.AdminMember;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.AdminRequest;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.domain.Promo;
import com.vinhnq.api.pro.domain.QuestionView;
import com.vinhnq.api.pro.domain.UserRef;
import com.vinhnq.api.pro.web.AdminProController.AdminOrderBody;
import com.vinhnq.api.pro.web.AdminProController.AdminRequestBody;
import com.vinhnq.api.pro.web.AdminProController.AlertBody;
import com.vinhnq.api.pro.web.AdminProController.MemberBody;
import com.vinhnq.api.pro.web.AdminProController.PlanBody;
import com.vinhnq.api.pro.web.AdminProController.PromoBody;
import com.vinhnq.api.pro.web.AdminProController.ViewBody;
import com.vinhnq.api.pro.web.Views.UserBody;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/**
 * Domain → response bodies of the Pro admin screens (generated at compile time; an unmapped body field fails the
 * build). Enums go out as their {@code name()}, as before.
 */
@Mapper
interface AdminProMapper {

	UserBody user(UserRef user);

	@Mapping(target = "id", source = "request.id")
	@Mapping(target = "status", source = "request.status")
	@Mapping(target = "goal", source = "request.goal")
	@Mapping(target = "profileUrl", source = "request.profileUrl")
	@Mapping(target = "createdAt", source = "request.createdAt")
	@Mapping(target = "decidedAt", source = "request.decidedAt")
	@Mapping(target = "decisionNote", source = "request.decisionNote")
	AdminRequestBody request(AdminRequest request);

	@Mapping(target = "id", source = "entitlement.id")
	@Mapping(target = "source", source = "entitlement.source")
	@Mapping(target = "startsAt", source = "entitlement.startsAt")
	@Mapping(target = "expiresAt", source = "entitlement.expiresAt")
	@Mapping(target = "note", source = "entitlement.note")
	@Mapping(target = "createdAt", source = "entitlement.createdAt")
	@Mapping(target = "plan", source = "entitlement.plan")
	MemberBody member(AdminMember member);

	ViewBody view(QuestionView view);

	AlertBody alert(ProAlert alert);

	@Mapping(target = "id", source = "order.id")
	@Mapping(target = "code", source = "order.code")
	@Mapping(target = "plan", source = "order.planCode")
	@Mapping(target = "amountVnd", source = "order.amountVnd")
	@Mapping(target = "regularPriceVnd", source = "order.regularVnd")
	@Mapping(target = "promo", source = "order.promo")
	@Mapping(target = "months", source = "order.months")
	@Mapping(target = "days", source = "order.days")
	@Mapping(target = "status", source = "order.status")
	@Mapping(target = "createdAt", source = "order.createdAt")
	@Mapping(target = "expiresAt", source = "order.expiresAt")
	@Mapping(target = "claimedAt", source = "order.claimedAt")
	@Mapping(target = "confirmedAt", source = "order.confirmedAt")
	@Mapping(target = "cancelledAt", source = "order.cancelledAt")
	@Mapping(target = "cancelReason", source = "order.cancelReason")
	@Mapping(target = "voucherCode", source = "order.voucherCode")
	@Mapping(target = "providerRef", source = "order.providerRef")
	@Mapping(target = "bonusMonths", source = "order.bonusMonths")
	@Mapping(target = "tier", expression = "java(order.order().kind())")
	@Mapping(target = "lifetimeDiscount", source = "order.lifetimeDiscount")
	@Mapping(target = "notebook", source = "order.notebook")
	@Mapping(target = "creditVnd", source = "order.creditVnd")
	@Mapping(target = "creditDays", source = "order.creditDays")
	AdminOrderBody order(AdminOrder order);

	/** After confirm / cancel the screen already shows the member, so the body carries no user. */
	@Mapping(target = "user", ignore = true)
	@Mapping(target = "nudgedAt", ignore = true)
	@Mapping(target = "intentStage", ignore = true)
	@Mapping(target = "plan", source = "planCode")
	@Mapping(target = "regularPriceVnd", source = "regularVnd")
	@Mapping(target = "tier", expression = "java(order.kind())")
	AdminOrderBody order(PaymentOrder order);

	@Mapping(target = "tier", expression = "java(plan.kind())")
	PlanBody plan(Plan plan);

	@Mapping(target = "endsAt", source = "endsOn")
	@Mapping(target = "remaining", expression = "java(promo.remaining())")
	PromoBody promo(Promo promo);

}
