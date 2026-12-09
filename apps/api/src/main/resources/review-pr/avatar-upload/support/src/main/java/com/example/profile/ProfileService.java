package com.example.profile;

public interface ProfileService {

    ProfileResponse get(long userId);

    ProfileResponse update(long userId, UpdateProfileRequest request);
}
