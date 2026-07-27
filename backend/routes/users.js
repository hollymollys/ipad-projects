StreamNest
4
routes/users.js — User Profile
5
====================================================
6
-
GET /api/users/me      — Get current user profile
7
-
PUT /api/users/me      — Update profile
6
+
GET  /api/users/me            — Get current user
7
+
PUT  /api/users/me            — Update profile info
8
+
POST /api/users/me/photo      — Upload profile photo to S3
8
====================================================
9
*/
10
 
11
'use strict';
12
 
13
-
const express     = require('express');
14
-
const pool        = require('../config/db');
15
-
const verifyToken = require('../middleware/auth');
14
+
const express          = require('express');
15
+
const multer           = require('multer');
16
+
const pool             = require('../config/db');
17
+
const { uploadToS3 }   = require('../config/s3');
18
+
const verifyToken      = require('../middleware/auth');
16
 
17
const router = express.Router();
21
+
 
22
+
/*
23
+
====================================================
24
+
Multer — memory storage for profile photo
25
+
====================================================
26
+
*/
27
+
 
28
+
const upload = multer({
29
+
    storage: multer.memoryStorage(),
30
+
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
31
+
    fileFilter: (req, file, cb) => {
32
+
        const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
33
+
        if (allowed.includes(file.mimetype)) {
34
+
            cb(null, true);
35
+
        } else {
36
+
            cb(new Error('Only image files are allowed for profile photos.'));
37
+
        }
38
+
    }
39
+
});
18
 
19
/*
20
====================================================
⋯
35
        );
36
 
37
        if (users.length === 0) {
38
-
            return res.status(404).json({
39
-
                message: 'User not found.'
40
-
            });
60
+
            return res.status(404).json({ message: 'User not found.' });
41
        }
42
 
43
        return res.status(200).json({ user: users[0] });
44
 
45
    } catch (error) {
46
        console.error('Get user error:', error);
47
-
        return res.status(500).json({
48
-
            message: 'Failed to load profile.'
49
-
        });
67
+
        return res.status(500).json({ message: 'Failed to load profile.' });
50
    }
51
});
52
 
53
/*
54
====================================================
55
-
PUT /api/users/me
73
+
PUT /api/users/me — Update profile info
56
====================================================
57
*/
58
 
⋯
85
             SET fullname = ?, username = ?,
86
                 bio = ?, phone = ?, country = ?
87
             WHERE id = ?`,
88
-
            [fullname, username, bio || '', phone || '', country || '', req.user.id]
106
+
            [
107
+
                fullname,
108
+
                username,
109
+
                bio     || '',
110
+
                phone   || '',
111
+
                country || '',
112
+
                req.user.id
113
+
            ]
89
        );
90
 
91
-
        // Return updated user
92
        const [users] = await pool.execute(
93
            `SELECT id, fullname, username, email,
94
-
                    bio, phone, country, account_type
118
+
                    bio, phone, country, profile_photo, account_type
95
             FROM users WHERE id = ?`,
96
            [req.user.id]
97
        );
⋯
103
 
104
    } catch (error) {
105
        console.error('Update user error:', error);
130
+
        return res.status(500).json({ message: 'Failed to update profile.' });
131
+
    }
132
+
});
133
+
 
134
+
/*
135
+
====================================================
136
+
POST /api/users/me/photo — Upload profile picture
137
+
====================================================
138
+
1. Receive image file
139
+
2. Upload to S3 under "avatars/" folder
140
+
3. Save S3 URL to users table
141
+
4. Return new photo URL
142
+
====================================================
143
+
*/
144
+
 
145
+
router.post('/me/photo', verifyToken, upload.single('profilePhoto'), async (req, res) => {
146
+
 
147
+
    try {
148
+
 
149
+
        if (!req.file) {
150
+
            return res.status(400).json({ message: 'No image file provided.' });
151
+
        }
152
+
 
153
+
        // Upload to S3 in avatars folder
154
+
        const s3Result = await uploadToS3(req.file, 'avatars');
155
+
 
156
+
        // Save URL to database
157
+
        await pool.execute(
158
+
            'UPDATE users SET profile_photo = ? WHERE id = ?',
159
+
            [s3Result.url, req.user.id]
160
+
        );
161
+
 
162
+
        // Log activity
163
+
        await pool.execute(
164
+
            `INSERT INTO activity_log (user_id, action, description, created_at)
165
+
             VALUES (?, 'profile_update', 'Updated profile photo', NOW())`,
166
+
            [req.user.id]
167
+
        );
168
+
 
169
+
        return res.status(200).json({
170
+
            message: 'Profile photo updated successfully.',
171
+
            photo_url: s3Result.url
172
+
        });
173
+
 
174
+
    } catch (error) {
175
+
        console.error('Photo upload error:', error);
106
        return res.status(500).json({
107
-
            message: 'Failed to update profile.'
177
+
            message: error.message || 'Failed to upload photo.'
108
        });
109
    }
110
});
