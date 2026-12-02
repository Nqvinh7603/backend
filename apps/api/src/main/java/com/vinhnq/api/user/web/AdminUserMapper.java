package com.vinhnq.api.user.web;

import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.web.AdminUserController.AdminUserResponse;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Member → row of the admin user list ({@code role} stays the role key; id, name and rank sit alongside). */
@Mapper
interface AdminUserMapper {

	@Mapping(target = "role", source = "role.key")
	@Mapping(target = "roleId", source = "role.id")
	@Mapping(target = "roleName", source = "role.name")
	@Mapping(target = "roleRank", source = "role.rank")
	AdminUserResponse response(AppUser user);

}
