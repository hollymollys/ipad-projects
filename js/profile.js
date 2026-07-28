/*
====================================================
StreamNest Profile
profile.js
====================================================
*/

'use strict';

document.addEventListener('DOMContentLoaded', initializeProfile);

/*
====================================================
Initialize
====================================================
*/

async function initializeProfile() {

    redirectIfNotLoggedIn();

    await loadProfileFromAPI();

    setupProfileForm();

    setupPhotoUpload();

    setupLogout();

}

/*
====================================================
Load Profile From API
====================================================
*/

async function loadProfileFromAPI() {

    try {

        const data = await apiRequest('/users/me', 'GET');

        const user = data.user;

        // Save updated user locally
        saveCurrentUser(user);

        // Sidebar
        const sidebarName  = document.getElementById('sidebarProfileName');
        const sidebarType  = document.getElementById('sidebarAccountType');
        const sidebarImg   = document.getElementById('sidebarProfileImage');

        if (sidebarName) sidebarName.textContent = user.fullname;
        if (sidebarType) sidebarType.textContent  = user.account_type || 'Creator';
        if (sidebarImg && user.profile_photo) {
            sidebarImg.src = user.profile_photo;
        }

        // Profile picture
        const profileImg = document.getElementById('profileImage');
        if (profileImg && user.profile_photo) {
            profileImg.src = user.profile_photo;
        }

        // Form fields
        setField('fullname',    user.fullname);
        setField('username',    user.username);
        setField('email',       user.email);
        setField('phone',       user.phone);
        setField('bio',         user.bio);
        setField('country',     user.country);
        setField('accountType', user.account_type || 'Creator');
        setField('memberSince', user.created_at
            ? new Date(user.created_at).toLocaleDateString('en-US', {
                year: 'numeric', month: 'long', day: 'numeric'
              })
            : '');

    } catch (error) {
        console.error('Load profile error:', error.message);
    }
}

/*
====================================================
Helper — Set Field Value Safely
====================================================
*/

function setField(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
}

/*
====================================================
Profile Form — Save Changes
====================================================
*/

function setupProfileForm() {

    const profileForm = document.getElementById('profileForm');
    if (!profileForm) return;

    profileForm.addEventListener('submit', async (event) => {

        event.preventDefault();

        const saveButton = document.getElementById('saveProfileButton');

        try {

            setButtonLoading(
                saveButton,
                '<i class="fa-solid fa-spinner fa-spin"></i> Saving...'
            );

            const fullname = document.getElementById('fullname').value.trim();
            const username = document.getElementById('username').value.trim();
            const bio      = document.getElementById('bio')     ? document.getElementById('bio').value.trim()     : '';
            const phone    = document.getElementById('phone')   ? document.getElementById('phone').value.trim()   : '';
            const country  = document.getElementById('country') ? document.getElementById('country').value.trim() : '';

            const data = await apiRequest('/users/me', 'PUT', {
                fullname,
                username,
                bio,
                phone,
                country
            });

            saveCurrentUser(data.user);

            showMessage('profileMessage', 'Profile updated successfully.');

        } catch (error) {

            showMessage('profileMessage', error.message, 'error');

        } finally {

            resetButton(saveButton);

        }
    });
}

/*
====================================================
Profile Photo Upload
====================================================
*/

function setupPhotoUpload() {

    const changePhotoButton = document.getElementById('changePhotoButton');
    const profilePhotoInput = document.getElementById('profilePhoto');
    const profileImage      = document.getElementById('profileImage');

    if (!changePhotoButton || !profilePhotoInput) return;

    // Click button → trigger hidden file input
    changePhotoButton.addEventListener('click', () => {
        profilePhotoInput.click();
    });

    // File selected → preview + upload
    profilePhotoInput.addEventListener('change', async (event) => {

        const file = event.target.files[0];
        if (!file) return;

        // Show instant preview before upload
        const reader = new FileReader();
        reader.onload = (e) => {
            if (profileImage) profileImage.src = e.target.result;
            const sidebarImg = document.getElementById('sidebarProfileImage');
            if (sidebarImg) sidebarImg.src = e.target.result;
        };
        reader.readAsDataURL(file);

        // Upload to S3 via backend
        try {

            setButtonLoading(
                changePhotoButton,
                '<i class="fa-solid fa-spinner fa-spin"></i> Uploading...'
            );

            const formData = new FormData();
            formData.append('profilePhoto', file);

            const token = getToken();

            const response = await fetch(
                CONFIG.API_BASE_URL + '/users/me/photo',
                {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: formData
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Upload failed.');
            }

            // Update profile image with S3 URL
            if (profileImage) profileImage.src = data.photo_url;
            const sidebarImg = document.getElementById('sidebarProfileImage');
            if (sidebarImg) sidebarImg.src = data.photo_url;

            // Update local user
            const user = getCurrentUser();
            if (user) {
                user.profile_photo = data.photo_url;
                saveCurrentUser(user);
            }

            showMessage('profileMessage', 'Profile photo updated successfully.');

        } catch (error) {

            showMessage('profileMessage', error.message, 'error');

        } finally {

            resetButton(changePhotoButton);

        }
    });
}

/*
====================================================
Logout
====================================================
*/

function setupLogout() {

    const logoutButton = document.getElementById('logoutButton');

    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            logout();
        });
    }
}
