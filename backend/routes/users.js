/*
====================================================
routes/users.js — User Profile
====================================================

GET  /api/users/me            — Get current user
PUT  /api/users/me            — Update profile info
POST /api/users/me/photo      — Upload profile photo to S3
====================================================
*/

'use strict';

const express = require('express');
const multer = require('multer');
const pool = require('../config/db');
const { uploadToS3 } = require('../config/s3');
const verifyToken = require('../middleware/auth');

const router = express.Router();

/*
====================================================
Multer — memory storage for profile photo
====================================================
*/

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
    fileFilter: (req, file, cb) => {
        const allowed = [
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/gif'
        ];

        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed for profile photos.'));
        }
    }
});

/*
====================================================
GET /api/users/me
====================================================
*/

router.get('/me', verifyToken, async (req, res) => {
    try {
        const [users] = await pool.execute(
            `SELECT id, fullname, username, email,
                    bio, phone, country,
                    profile_photo, account_type
             FROM users
             WHERE id = ?`,
            [req.user.id]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: 'User not found.'
            });
        }

        return res.status(200).json({
            user: users[0]
        });

    } catch (error) {
        console.error('Get user error:', error);

        return res.status(500).json({
            message: 'Failed to load profile.'
        });
    }
});

/*
====================================================
PUT /api/users/me
====================================================
*/

router.put('/me', verifyToken, async (req, res) => {
    try {
        const {
            fullname,
            username,
            bio,
            phone,
            country
        } = req.body;

        await pool.execute(
            `UPDATE users
             SET fullname = ?,
                 username = ?,
                 bio = ?,
                 phone = ?,
                 country = ?
             WHERE id = ?`,
            [
                fullname,
                username,
                bio || '',
                phone || '',
                country || '',
                req.user.id
            ]
        );

        const [users] = await pool.execute(
            `SELECT id,
                    fullname,
                    username,
                    email,
                    bio,
                    phone,
                    country,
                    profile_photo,
                    account_type
             FROM users
             WHERE id = ?`,
            [req.user.id]
        );

        return res.status(200).json({
            message: 'Profile updated successfully.',
            user: users[0]
        });

    } catch (error) {
        console.error('Update user error:', error);

        return res.status(500).json({
            message: 'Failed to update profile.'
        });
    }
});

/*
====================================================
POST /api/users/me/photo
====================================================

1. Receive image file
2. Upload to S3 under "avatars/" folder
3. Save S3 URL to users table
4. Return new photo URL
====================================================
*/

router.post(
    '/me/photo',
    verifyToken,
    upload.single('profilePhoto'),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    message: 'No image file provided.'
                });
            }

            const s3Result = await uploadToS3(
                req.file,
                'avatars'
            );

            await pool.execute(
                'UPDATE users SET profile_photo = ? WHERE id = ?',
                [s3Result.url, req.user.id]
            );

            await pool.execute(
                `INSERT INTO activity_log
                 (user_id, action, description, created_at)
                 VALUES
                 (?, 'profile_update',
                 'Updated profile photo',
                 NOW())`,
                [req.user.id]
            );

            return res.status(200).json({
                message: 'Profile photo updated successfully.',
                photo_url: s3Result.url
            });

        } catch (error) {
            console.error('Photo upload error:', error);

            return res.status(500).json({
                message: error.message || 'Failed to upload photo.'
            });
        }
    }
);

module.exports = router;
